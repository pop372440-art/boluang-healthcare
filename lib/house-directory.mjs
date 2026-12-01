import {patientMapLinks} from './admin-view.mjs';
import {interfaceAccess,emptyState} from './interface.mjs';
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
function renderMaskedLocation(node, rows, query, village) {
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
 const grid = node('div'); grid.className = 'house-result-grid';
 const card = node('article',undefined,grid); card.className = 'house-panel space-y-3';
 const street = node('aside',undefined,grid); street.className = 'house-panel space-y-3';
 node('h3',`บ้านเลขที่ ${house} · หมู่ที่ ${village}`,card);
 node('p','ตำบลบ่อหลวง อำเภอฮอด จังหวัดเชียงใหม่',card);
 node('p','เขตเทศบาลตำบลบ่อหลวง',card);
 node('h3','ภาพถนนจาก Street View',street);
 if (!links) {
  node('p',locations.size > 1 ? 'บ้านเลขที่นี้มีหลายพิกัด โปรดตรวจสอบข้อมูลต้นทางก่อนนำทาง' : 'ยังไม่มีพิกัดที่ใช้ได้ในทะเบียน',card);
  node('p','ยังเปิดภาพถนนไม่ได้จนกว่าจะยืนยันพิกัด',street);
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
 for (const [key,label] of [['map','เปิดใน Google Maps'],['directions','นำทาง'],['streetView','เปิด Street View']]) {
  const a = node('a',label,key==='streetView'?street:actions);
  a.href=links[key]; a.target='_blank'; a.rel='noopener noreferrer';
  a.className='inline-flex items-center min-h-11 rounded-lg border border-emerald-700 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-50';
 }
 node('p','เปิดภาพบน Google Maps เมื่อกดปุ่ม พื้นที่บางแห่งอาจไม่มีภาพหรือภาพอาจไม่ตรงหน้าบ้าน',street);
}
export function renderHouseDirectory({doc,scope,rows,query='',locationRows=[],locationVillage='',selectedId=null,index=0,masked=true,phase='ready',onPage,onDetails}){
 const root=doc.getElementById('houseDirectoryResults');
 root.replaceChildren();
 const node=(tag,text,parent=root)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el;};
 if(!interfaceAccess(scope).staff){node('p','เข้าสู่ระบบเจ้าหน้าที่เพื่อสืบค้นบ้านผู้รับบริการ');return null;}
 if(['loading','unauthorized','forbidden','error'].includes(phase)){node('p',emptyState(phase));return null;}
 if(phase==='stale')node('p','ข้อมูลเดิม: โหลดล่าสุดไม่สำเร็จ โปรดตรวจสอบก่อนเดินทาง');
 if(masked){
  if(interfaceAccess(scope).admin && query.trim()){
   renderMaskedLocation(node,locationRows,query,locationVillage);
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
 const pager=node('div');pager.className='flex flex-wrap items-center gap-3 my-3';
 for(const [label,offset,disabled] of [['ก่อนหน้า',-1,page.position===0],['ถัดไป',1,page.position===page.total-1]]){
  const b=node('button',label,pager);b.type='button';b.disabled=disabled;b.className='px-3 py-2 border rounded-lg disabled:opacity-40';b.addEventListener('click',()=>onPage(page.position+offset));
 }
 node('span',`${page.position+1} / ${page.total}`,pager);
 const grid=node('div');grid.className='house-result-grid';
 const card=node('article',undefined,grid);card.className='house-panel space-y-3';
 const visual=node('aside',undefined,grid);visual.className='house-panel space-y-3';
 node('h3','ภาพและมุมมองถนน',visual);
 node('h2',p.name,card).className='text-lg font-semibold';
 node('p',`หมู่ที่ ${p.moo??'ยังไม่ระบุ'} · ${p.group} · ${p.careUnit}`,card);
 node('p',p.address||'ยังไม่มีที่อยู่',card);
 node('p',houseNumber(p)?`บ้านเลขที่ ${houseNumber(p)}`:'ยังแยกบ้านเลขที่จากที่อยู่ไม่ได้ กรุณาตรวจข้อมูลต้นทาง',card);
 if(p.photoUrl){const img=node('img',undefined,visual);img.alt='ภาพประกอบที่บันทึกสำหรับผู้รับบริการ';img.referrerPolicy='no-referrer';img.loading='lazy';img.className='max-h-64 max-w-full rounded-lg';img.src=p.photoUrl;img.addEventListener('error',()=>{img.remove();node('p','เปิดภาพไม่ได้ โปรดตรวจสิทธิ์ไฟล์กับเจ้าหน้าที่',visual);},{once:true});}
 if(!p.photoUrl)node('p','ยังไม่มีภาพประกอบในทะเบียน',visual);
 // Keep the existing Admin-only exact-location policy. Other roles use existing clinical detail access.
 if(scope.role==='admin'){
  const links=patientMapLinks(p);
  node('p',links?`พิกัด ${links.coordinates}`:'ยังไม่มีพิกัดที่ใช้ได้ ห้ามใช้ตำแหน่งสมมติในการนำทาง',card);
  if(links){const actions=node('div',undefined,card);actions.className='flex flex-wrap gap-4';
   for(const [key,label] of [['map','ดูบน Google Maps'],['directions','นำทางถึงบ้าน'],['streetView','ดู Street View']]){const a=node('a',label,key==='streetView'?visual:actions);a.href=links[key];a.target='_blank';a.rel='noopener noreferrer';a.className='underline text-emerald-700';}
   node('p','Street View เป็นภาพถนนที่ Google มี อาจไม่ตรงประตูบ้านหรือไม่มีภาพในพื้นที่ ไม่ใช่ภาพถ่ายภาคสนามล่าสุด',card);
  }
 }
 const details=node('button','ดูรายละเอียดและประวัติผลตรวจ',card);details.type='button';details.className='underline text-emerald-700';details.addEventListener('click',()=>onDetails(p.id));
 const disclosure=node('details'),summary=node('summary','ความครบถ้วนรายหมู่บ้านตามตัวกรอง',disclosure);
 summary.className='cursor-pointer py-3 font-semibold';
 const table=node('table',undefined,disclosure);table.className='w-full text-sm text-left';
 const head=node('tr',undefined,node('thead',undefined,table));for(const title of ['หมู่','ผู้รับบริการ','มีพิกัด','บ้านเลขที่ไม่ชัด'])node('th',title,head);
 const body=node('tbody',undefined,table);for(const stat of directoryStats(filtered)){const tr=node('tr',undefined,body);for(const value of [stat.village,stat.records,stat.located,stat.missingHouse])node('td',String(value),tr);}
 node('p','ยอดนี้เป็นทะเบียนที่บัญชีมีสิทธิ์และผ่านตัวกรอง ไม่ใช่จำนวนผู้ได้รับบริการสำเร็จหรือประชากรทั้งหมด',disclosure);
 return p.id;
}
