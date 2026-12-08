import {patientMapLinks} from './admin-view.mjs';
import {interfaceAccess,emptyState} from './interface.mjs';
import {validCoordinates} from './health-model.mjs';
import {locationSourceCounts} from './parcel-layer.mjs';
const digits=value=>String(value??'').replace(/[๐-๙]/g,c=>String(c.charCodeAt(0)-3664));
export function normalizeHouseNumber(value){return digits(value).trim().replace(/\s*\/\s*/g,'/');}
// Only accept an explicit house-number field or the leading house number in an address.
// Never infer a number from a village, road, postcode or patient name.
export function houseNumber(patient){
 const explicit=normalizeHouseNumber(patient.houseNumber);
 if(explicit)return /^\d+(?:\/\d+)*$/.test(explicit)?explicit:'';
 const address=digits(patient.address).trim();
 return address.match(/^(?:บ้านเลขที่\s*|เลขที่\s*)?(\d+(?:\s*\/\s*\d+)*)(?=\s|หมู่|ม\.|$)/)?.[1].replace(/\s/g,'')||'';
}
export function directoryRows(rows,query=''){
 const number=normalizeHouseNumber(query);
 return number?rows.filter(row=>houseNumber(row)===number):rows;
}
// A parcel can share an address with several records. Only show a specific
// Google Sheets photo when the address identifies one distinct image.
export function parcelSheetPhoto(rows,house,village){
 const number=normalizeHouseNumber(house);
 const villageNumber=Number(village);
 if(!number||!Number.isInteger(villageNumber)||villageNumber<1||villageNumber>13)return '';
 const photos=new Set();
 for(const row of rows){
  if(row.source!=='google_sheets'||Number(row.moo)!==villageNumber||houseNumber(row)!==number||!row.photoUrl)continue;
  photos.add(row.photoUrl);
  if(photos.size>1)return '';
 }
 return photos.values().next().value??'';
}

// Use the coordinates recorded during field collection, including when the
// same address also appears as an owner address in the parcel register.
export function surveyedHomeRows(sheetRows){
 const points=new Map();
 for(const row of sheetRows){
  if(row.source!=='google_sheets')continue;
  const house=houseNumber(row),moo=Number(row.moo);
  if(!house||!Number.isInteger(moo)||moo<1||moo>13||!validCoordinates({latitude:row.lat,longitude:row.lng}))continue;
  const lat=Math.round(row.lat*1e6),lon=Math.round(row.lng*1e6);
  points.set(JSON.stringify([house,moo,lat,lon]),[house,moo,lat,lon]);
 }
 return [...points.values()];
}

export function directoryStats(rows){
 return Array.from({length:13},(_,i)=>{
  const village=i+1,items=rows.filter(p=>Number(p.moo)===village);
  return {village,records:items.length,located:items.filter(p=>patientMapLinks(p)).length,missingHouse:items.filter(p=>!houseNumber(p)).length};
 });
}
export function pageRecord(rows,index=0){
 const position=Math.max(0,Math.min(Number.isFinite(index)?Math.trunc(index):0,rows.length-1));
 return {position,total:rows.length,record:rows[position]??null};
}
function renderMaskedLocation(node, rows, query, village, imageSignal) {
 const house = normalizeHouseNumber(query);
 if (!/^\d+(?:\/\d+)*$/.test(house) || !/^([1-9]|1[0-3])$/.test(String(village))) {
  node('p','ระบุบ้านเลขที่แบบตรงตัวและเลือกหมู่บ้านก่อนค้นตำแหน่ง');
  return;
 }
 const matches = rows.filter(row => String(row.moo) === String(village) && houseNumber(row) === house);
 if (!matches.length) {
  node('p','ไม่พบบ้านเลขที่นี้ในทะเบียนของหมู่บ้านที่เลือก');
  return;
 }
 const locations = new Map();
 for (const row of matches) {
  const links = patientMapLinks(row);
  if (links) locations.set(links.coordinates, links);
 }
 const links = locations.size === 1 ? locations.values().next().value : null;
 renderLocationCard(node, {house,village,links,conflicting:locations.size>1,canNavigate:true,imageSignal});
}
async function showLocationPhoto(node, panel, links, sheetPhoto, signal) {
 const status=node('p',links?'กำลังตรวจภาพ Street View…':'กำลังโหลดรูปจาก Google Sheets…',panel);
 status.className='text-sm text-slate-600';
 let objectUrl='';
 const release=()=>{if(objectUrl){URL.revokeObjectURL(objectUrl);objectUrl='';}};
 let image;
 signal.addEventListener('abort',()=>{release();image?.remove();},{once:true});
 const display=(src,caption,onError)=>{
  if(signal.aborted)return;
  image?.remove();
  image=node('img',undefined,panel);
  image.alt=caption;
  image.referrerPolicy='no-referrer';
  image.className='max-h-96 rounded-lg';
  image.addEventListener('load',()=>{release();status.textContent=caption;},{once:true});
  image.addEventListener('error',()=>{release();image.remove();if(!signal.aborted)onError();},{once:true});
  image.src=src;
 };
 const fallback=()=>{
  if(signal.aborted)return;
  if(!sheetPhoto){status.textContent='ไม่มีภาพตัวอย่างที่แสดงได้';return;}
  status.textContent='กำลังโหลดรูปจาก Google Sheets…';
  display(sheetPhoto,'ภาพจาก Google Sheets',()=>{status.textContent='เปิดรูปจาก Google Sheets ไม่ได้ โปรดตรวจสิทธิ์ไฟล์';});
 };
 if(!links){fallback();return;}
 try{
  const [latitude,longitude]=links.coordinates.split(',').map(Number);
  const res=await fetch('/api/street-view',{
   method:'POST',credentials:'same-origin',cache:'no-store',signal,
   headers:{'Content-Type':'application/json'},body:JSON.stringify({latitude,longitude})
  });
  if(signal.aborted)return;
  if(res.status===401||res.status===403){status.textContent='บัญชีนี้ไม่สามารถเปิดภาพได้';return;}
  if(!res.ok){fallback();return;}
  const blob=await res.blob();
  if(signal.aborted)return;
  objectUrl=URL.createObjectURL(blob);
  display(objectUrl,'ภาพถนนใกล้พิกัดจาก Google Street View',fallback);
 }catch{fallback();}
}
function renderLocationCard(node, {house,village,links,conflicting=false,canNavigate,sheetPhoto='',imageSignal,onOpenMap,source}) {
 const moo = /^([1-9]|1[0-3])$/.test(String(village)) ? village : null;
 const grid = node('div'); grid.className = 'house-result-grid';
 const card = node('article',undefined,grid); card.className = 'house-panel space-y-3';
 const street = node('aside',undefined,grid); street.className = 'house-panel space-y-3';
 node('h3', [house ? `${source==='parcel'?'บ้านเลขที่ตามที่อยู่เจ้าของแปลง':'บ้านเลขที่'} ${house}` : 'ยังไม่ทราบบ้านเลขที่', moo ? `หมู่ที่ ${moo}` : 'ยังไม่ทราบหมู่บ้าน'].join(' · '),card);
 node('p','ตำบลบ่อหลวง อำเภอฮอด จังหวัดเชียงใหม่',card);
 node('h3','ภาพประกอบตำแหน่ง',street);
 if (!canNavigate) {
  node('p','พิกัดและการนำทางเปิดให้ผู้ดูแลระบบเท่านั้น',street);
  return;
 }
 if (!links) {
  node('p',conflicting ? 'บ้านเลขที่นี้มีหลายพิกัด โปรดตรวจสอบข้อมูลต้นทางก่อนนำทาง' : 'ยังไม่มีพิกัดที่ใช้ได้ในทะเบียน',street);
  if(!conflicting&&sheetPhoto&&imageSignal)void showLocationPhoto(node,street,null,sheetPhoto,imageSignal);
  return;
 }
 const [latitude, longitude] = links.coordinates.split(',');
 const fields = node('dl',undefined,card); fields.className = 'grid grid-cols-2 gap-3';
 for (const [label,value] of [['ละติจูด',latitude],['ลองจิจูด',longitude]]) {
  const field = node('div',undefined,fields);
  node('dt',label,field).className = 'text-sm text-slate-600';
  node('dd',value,field).className = 'font-semibold tabular-nums';
 }
 const actions = node('div',undefined,card); actions.className = 'flex flex-wrap gap-2';
 if(onOpenMap){
  const button=node('button','ดูจุดบนแผนที่ดาวเทียม',actions);
  button.type='button';
  button.className='parcel-primary-action';
  button.addEventListener('click',onOpenMap);
 }
 for (const [key,label] of [['map','เปิดใน Google Maps'],['directions','นำทาง'],['streetView','เปิด Street View']]) {
  const a = node('a',label,key==='streetView'?street:actions);
  a.href=links[key]; a.target='_blank'; a.rel='noopener noreferrer';
  a.className='inline-flex items-center min-h-11 rounded-lg border border-emerald-700 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50';
 }
 if(imageSignal)void showLocationPhoto(node,street,links,sheetPhoto,imageSignal);
 node('p','ภาพถนนอาจไม่ตรงหน้าบ้าน สามารถเปิดมุมมองเต็มใน Google Maps ได้',street);
}
function renderPager(node,page,onPage,{jump=false}={}){
 const pager=node('div');pager.className='flex flex-wrap items-center gap-3 my-3';
 for(const [label,offset,disabled] of [['ก่อนหน้า',-1,page.position===0],['ถัดไป',1,page.position===page.total-1]]){
  const b=node('button',label,pager);b.type='button';b.disabled=disabled;b.className='px-3 py-2 border rounded-lg disabled:opacity-40';b.addEventListener('click',()=>onPage(page.position+offset));
 }
 node('span',`${page.position+1} / ${page.total}`,pager);
 if(jump&&page.total>1){
  const form=node('form',undefined,pager);
  form.className='parcel-jump';
  const label=node('label','ไปยังรายการ ',form);
  const input=node('input',undefined,label);
  input.type='number';input.min='1';input.max=String(page.total);input.step='1';
  input.required=true;input.value=String(page.position+1);
  const button=node('button','ไป',form);button.type='submit';
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const position=Number(input.value)-1;
   if(Number.isInteger(position)&&position>=0&&position<page.total)onPage(position);
  });
 }
}

export function renderSurveyedHomeDirectory({doc,rows,index=0,ready,loading,error,onPage,onOpenMap,imageSignal,sheetRows=[]}){
 const root=doc.getElementById('houseDirectoryResults');
 root.replaceChildren();
 const node=(tag,text,parent=root)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 if(error)node('p',error);
 if(!ready){
  if(!error)node('p',loading?'กำลังโหลดพิกัด…':'ยังไม่มีข้อมูลพิกัด');
  return;
 }
 const page=pageRecord(rows,index);
 node('p','พบ '+page.total.toLocaleString('th-TH')+' จุดตามตัวกรอง');
 const {survey,parcel}=locationSourceCounts(rows);
 if(page.total)node('p',`พิกัดภาคสนาม ${survey.toLocaleString('th-TH')} จุด · จุดอ้างอิงแปลง ${parcel.toLocaleString('th-TH')} จุด`);
 if(!page.record){node('p','ไม่พบพิกัดตามตัวกรองที่เลือก');return;}
 renderPager(node,page,onPage,{jump:true});
 const [house,village,lat,lon,source]=page.record;
 renderLocationCard(node,{house,village,source,links:patientMapLinks({lat:lat/1e6,lng:lon/1e6}),canNavigate:true,
  onOpenMap:onOpenMap?()=>onOpenMap(page.position):undefined,
  imageSignal,sheetPhoto:imageSignal?parcelSheetPhoto(sheetRows,house,village):''});
 node('p',source==='parcel'?'พิกัดคำนวณจากรูปแปลง · ตำแหน่งตัวบ้านอาจอยู่คนละจุด · บ้านเลขที่และหมู่มาจากที่อยู่เจ้าของแปลง':'แหล่งพิกัด: Google Sheets (บันทึกภาคสนาม)');
}

export function renderHouseDirectory({doc,scope,rows,query='',locationRows=[],locationVillage='',selectedId=null,index=0,masked=true,phase='ready',onPage,imageSignal}){
 const root=doc.getElementById('houseDirectoryResults');
 root.replaceChildren();
 const node=(tag,text,parent=root)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 if(!interfaceAccess(scope).staff){node('p','เข้าสู่ระบบเจ้าหน้าที่เพื่อสืบค้นบ้านผู้รับบริการ');return null;}
 if(['loading','unauthorized','forbidden','error'].includes(phase)){node('p',emptyState(phase));return null;}
 if(phase==='stale')node('p','ข้อมูลเดิม: โหลดล่าสุดไม่สำเร็จ โปรดตรวจสอบก่อนเดินทาง');
 if(masked){
  if(interfaceAccess(scope).admin && query.trim()){
   renderMaskedLocation(node,locationRows,query,locationVillage,imageSignal);
   return null;
  }
  const byVillage=new Map();
  for(const {moo} of rows){
   const number=Number(moo);
   const key=Number.isInteger(number)&&number>=1&&number<=13?number:0;
   byVillage.set(key,(byVillage.get(key)??0)+1);
  }
  const grid=node('div');grid.className='house-result-grid';
  const overview=node('article',undefined,grid);overview.className='house-panel space-y-3';
  node('h3','ภาพรวมทะเบียนตามตัวกรอง',overview);
  node('p',`${rows.length.toLocaleString('th-TH')} รายการผู้รับบริการ`,overview).className='text-2xl font-semibold';
  node('p','นับรายการในทะเบียน ไม่ใช่จำนวนครัวเรือน',overview);
  const area=node('article',undefined,grid);area.className='house-panel space-y-3';
  node('h3','แยกตามหมู่บ้าน',area);
  if(byVillage.size){
   const list=node('ul',undefined,area);list.className='grid grid-cols-1 sm:grid-cols-2 gap-2';
   for(const [moo,count] of [...byVillage].sort(([a],[b])=>(a||14)-(b||14))){
    node('li',`${moo?`หมู่ที่ ${moo}`:'ยังไม่ระบุหมู่บ้าน'} · ${count.toLocaleString('th-TH')} รายการ`,list);
   }
  }else node('p','ไม่พบรายการตามตัวกรองที่เลือก',area);
  return null;
 }
 const filtered=directoryRows(rows,query);
 const found=selectedId===null?-1:filtered.findIndex(p=>p.id===selectedId);
 const page=pageRecord(filtered,found<0?index:found);
 node('p',`พบ ${page.total} รายการผู้รับบริการตามตัวกรอง · บ้านเดียวกันอาจมีหลายคน ไม่ใช่จำนวนครัวเรือน`);
 if(!page.record){node('p','ไม่พบรายการ ลองตรวจเลขที่บ้าน หมู่บ้าน และตัวกรองกลุ่ม (ค่าเริ่มต้นผู้ป่วยติดเตียง)');return null;}
 const p=page.record;
 renderPager(node,page,onPage);
 const canNavigate=interfaceAccess(scope).admin;
 renderLocationCard(node,{house:houseNumber(p),village:p.moo,links:canNavigate?patientMapLinks(p):null,canNavigate,
  sheetPhoto:p.source==='google_sheets'?p.photoUrl:'',imageSignal});
 const disclosure=node('details'),summary=node('summary','ความครบถ้วนรายหมู่บ้านตามตัวกรอง',disclosure);
 summary.className='cursor-pointer py-3 font-semibold';
 const table=node('table',undefined,disclosure);table.className='w-full text-sm text-left';
 const head=node('tr',undefined,node('thead',undefined,table));for(const title of ['หมู่','ผู้รับบริการ','มีพิกัด','บ้านเลขที่ไม่ชัด'])node('th',title,head);
 const body=node('tbody',undefined,table);for(const stat of directoryStats(filtered)){const tr=node('tr',undefined,body);for(const value of [stat.village,stat.records,stat.located,stat.missingHouse])node('td',String(value),tr);}
 node('p','ยอดนี้เป็นทะเบียนที่บัญชีมีสิทธิ์และผ่านตัวกรอง ไม่ใช่จำนวนผู้ได้รับบริการสำเร็จหรือประชากรทั้งหมด',disclosure);
 return p.id;
}
