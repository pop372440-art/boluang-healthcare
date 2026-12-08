import test from 'node:test';
import assert from 'node:assert/strict';
import {houseNumber,directoryRows,directoryStats,pageRecord,renderHouseDirectory,renderParcelDirectory,searchLocationRows} from '../lib/house-directory.mjs';
import {filterParcelRows} from '../lib/parcel-layer.mjs';
const rows=[{id:'a',name:'PRIVATE_NAME',address:'บ้านเลขที่ ๑๒ / ๑ หมู่ 1',moo:1,lat:18.1,lng:98.3,group:'ผู้ป่วยติดเตียง',careUnit:'unit',photoUrl:'https://example.invalid/private.jpg'},{id:'b',address:'112/1 หมู่ 1',moo:1,lat:null,lng:null},{id:'c',address:'หมู่ 12 บ้านบ่อหลวง',moo:12}];
test('exact house search supports Thai digits and slash without matching a neighbouring number',()=>{assert.equal(houseNumber(rows[0]),'12/1');assert.deepEqual(directoryRows(rows,'๑๒ / ๑').map(p=>p.id),['a']);assert.equal(directoryRows(rows,'12').length,0);assert.equal(houseNumber(rows[2]),'');assert.equal(houseNumber({address:'ถนน 12 หมู่ 1'}),'');assert.equal(houseNumber({houseNumber:'13/2',address:'unknown'}),'13/2');});
test('village summary counts records, valid coordinates and unknown house numbers independently',()=>{const stats=directoryStats(rows);assert.equal(stats.length,13);assert.deepEqual(stats[0],{village:1,records:2,located:1,missingHouse:0});assert.equal(stats[11].missingHouse,1);});
test('pagination clamps after filters or reload shrink a result set',()=>{assert.equal(pageRecord(rows,999).record.id,'c');assert.equal(pageRecord(rows,-2).record.id,'a');assert.equal(pageRecord([],5).record,null);});
function documentStub(){
 const elements=[];
 function el(tag){const n={tag,textContent:'',children:[],className:'',listeners:{},append(child){this.children.push(child);},replaceChildren(){this.children=[];},addEventListener(event,fn){this.listeners[event]=fn;},remove(){this.removed=true;}};elements.push(n);return n;}
 const root=el('root');return {root,elements,createElement:el,getElementById(){return root;}};
}
function descendants(node){return [node,...node.children.flatMap(descendants)];}
function render(options={}){const doc=documentStub();const selected=renderHouseDirectory({doc,scope:{role:'admin'},rows,masked:false,onPage(){},...options});return {selected,nodes:descendants(doc.root),doc};}
test('public and failed-load states never render any patient or navigation',()=>{for(const options of [{scope:null},{phase:'error'},{phase:'loading'},{scope:{role:'unknown'}}]){const {nodes,selected}=render(options);assert.equal(selected,null);assert.ok(nodes.every(n=>!['a','img'].includes(n.tag)));assert.ok(nodes.every(n=>!n.textContent.includes('PRIVATE_NAME')));}});
test('masked viewer sees village totals even when given a house query',()=>{
 const {nodes,selected}=render({scope:{role:'viewer'},masked:true,query:'12/1',locationRows:rows,locationVillage:'1',selectedId:'a',index:1});
 assert.equal(selected,null);
 assert.ok(nodes.every(n=>!['a','img','button'].includes(n.tag)));
 assert.ok(nodes.every(n=>!/PRIVATE_NAME|๑๒|12\/1|18\.1|98\.3/.test(n.textContent)));
 for(const line of ['3 รายการผู้รับบริการ','หมู่ที่ 1 · 2 รายการ','หมู่ที่ 12 · 1 รายการ'])assert.ok(nodes.some(n=>n.textContent===line));
});
test('masked admin can request one house in one village and sees location only',()=>{
 const locationRows=[...rows,{...rows[0],id:'another-resident'},{...rows[0],moo:2,lat:18.9}];
 const options={masked:true,query:'๑๒ / ๑',locationRows,locationVillage:'1'};
 const {nodes,selected}=render({...options,rows:[]});
 assert.equal(selected,null);
 assert.ok(nodes.some(n=>n.textContent==='บ้านเลขที่ 12/1 · หมู่ที่ 1'));
 assert.equal(nodes.filter(n=>n.tag==='a').length,3);
 assert.ok(nodes.some(n=>n.href?.includes('viewpoint=18.1%2C98.3')));
 assert.ok(nodes.every(n=>!['img','iframe','button'].includes(n.tag)&&!/PRIVATE_NAME|18\.9|ผู้ป่วยติดเตียง|ประวัติผลตรวจ/.test(n.textContent)));
 const ambiguous=render({...options,locationRows:[...locationRows,{...rows[0],lat:18.2}]});
 assert.ok(ambiguous.nodes.some(n=>n.textContent.includes('หลายพิกัด')));
 assert.ok(ambiguous.nodes.every(n=>n.tag!=='a'));
 assert.ok(render({...options,locationVillage:'ALL'}).nodes.every(n=>n.tag!=='a'));
});
test('Admin navigation uses actual valid coordinates; other roles gain no new exact-location access',()=>{const admin=render();assert.equal(admin.nodes.filter(n=>n.tag==='a').length,3);assert.ok(admin.nodes.some(n=>n.href?.includes('destination=18.1%2C98.3')));const viewer=render({scope:{role:'viewer'}});assert.equal(viewer.nodes.filter(n=>n.tag==='a').length,0);const invalid=render({rows:[rows[1]]});assert.equal(invalid.nodes.filter(n=>n.tag==='a').length,0);});
test('directory omits names, photos, full addresses and clinical details even with masking off',()=>{
 const {nodes}=render();
 assert.ok(nodes.every(n=>n.tag!=='img'&&!/PRIVATE_NAME|ผู้ป่วยติดเตียง|๑๒|ประวัติผลตรวจ/.test(n.textContent)));
 assert.equal(nodes.filter(n=>n.textContent.includes('บ้านเลขที่ 12/1')).length,1);
 assert.ok(nodes.some(n=>n.textContent==='เปิด Street View'));
});
test('selection survives refresh and paging follows the displayed record',()=>{let page;const result=render({selectedId:'b',onPage:i=>page=i});assert.equal(result.selected,'b');result.nodes.find(n=>n.textContent==='ถัดไป').listeners.click();assert.equal(page,2);});
test('image preview prioritizes Street View and only falls back to the sheet photo with masking off',async t=>{
 const photo='https://example.invalid/sheet.jpg';
 const row={...rows[0],source:'google_sheets',photoUrl:photo};
 const flush=()=>new Promise(resolve=>setImmediate(resolve));
 let streetResponse={ok:true,status:200,blob:async()=>new Blob(['preview'],{type:'image/jpeg'})};
 const request=t.mock.method(globalThis,'fetch',async()=>streetResponse);
 const preview=options=>render({rows:[row],imageSignal:new AbortController().signal,...options}).doc;
 let doc=preview();
 await flush();
 let images=doc.elements.filter(n=>n.tag==='img');
 assert.equal(images.length,1);assert.match(images[0].src,/^blob:/);
 assert.equal(request.mock.calls[0].arguments[0],'/api/street-view');
 images[0].listeners.load();
 streetResponse=new Response(null,{status:404});
 doc=preview();await flush();
 images=doc.elements.filter(n=>n.tag==='img');assert.deepEqual(images.map(n=>n.src),[photo]);
 doc=preview({masked:true,query:'12/1',locationVillage:'1',locationRows:[row]});
 await flush();
 assert.equal(doc.elements.filter(n=>n.tag==='img').length,0);
});

test('parcel directory pager counts the same filtered points as the satellite layer',()=>{
 const parcels=[['48/2',12,18500000,98500000],['48/21',12,18501000,98501000],
  ['48/2',1,18502000,98502000],['48/2',12,18503000,98503000]];
 const doc=documentStub();
 const filtered=filterParcelRows(parcels,'๔๘ / ๒','12');
 let page;
 renderParcelDirectory({doc,rows:filtered,ready:true,onPage:i=>{page=i;}});
 const nodes=descendants(doc.root);
 assert.ok(nodes.some(n=>n.textContent==='พบ 2 จุดอ้างอิงแปลงตามตัวกรอง'));
 assert.ok(nodes.some(n=>n.textContent==='1 / 2'));
 assert.ok(nodes.some(n=>n.textContent==='บ้านเลขที่ 48/2 · หมู่ที่ 12'));
 assert.ok(nodes.some(n=>n.href?.includes('destination=18.5%2C98.5')));
 assert.ok(nodes.every(n=>n.tag!=='img'));
 nodes.find(n=>n.textContent==='ถัดไป').listeners.click();
 assert.equal(page,1);
 renderParcelDirectory({doc,rows:filterParcelRows(parcels,'123','ALL'),ready:true});
 assert.ok(descendants(doc.root).some(n=>n.textContent.includes('พบ 0 จุด')));
});

test('parcel uses Street View first and falls back only to a uniquely matched Sheets photo',async t=>{
 const matched='https://lh3.googleusercontent.com/matched';
 const samples=[
  {...rows[0],source:'google_sheets',photoUrl:matched},
  {...rows[0],id:'same-photo',source:'google_sheets',photoUrl:matched},
  {...rows[0],id:'other-village',moo:2,source:'google_sheets',photoUrl:'https://lh3.googleusercontent.com/other-village'},
  {...rows[0],id:'other-house',houseNumber:'112/1',source:'google_sheets',photoUrl:'https://lh3.googleusercontent.com/other-house'},
  {...rows[0],id:'other-source',source:'supabase',photoUrl:'https://lh3.googleusercontent.com/other-source'}
 ];
 const point=['12/1',1,18100000,98300000];
 const controller=new AbortController();
 let response={ok:true,status:200,blob:async()=>new Blob(['street image'],{type:'image/jpeg'})};
 const fetch=t.mock.method(globalThis,'fetch',async()=>response);
 const show=(sheetRows=samples,imageSignal=controller.signal)=>{
  const doc=documentStub();
  renderParcelDirectory({doc,rows:[point],ready:true,onPage(){},sheetRows,imageSignal});
  return doc;
 };
 const images=doc=>descendants(doc.root).filter(n=>n.tag==='img'&&!n.removed);
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 let doc=show();
 await settle();
 assert.match(images(doc)[0].src,/^blob:/);
 assert.equal(fetch.mock.calls[0].arguments[0],'/api/street-view');
 images(doc)[0].listeners.error();
 assert.deepEqual(images(doc).map(n=>n.src),[matched]);

 response=new Response(null,{status:404});
 doc=show();await settle();
 assert.deepEqual(images(doc).map(n=>n.src),[matched]);

 doc=show([...samples,{...samples[0],photoUrl:'https://lh3.googleusercontent.com/conflict'}]);
 await settle();
 assert.equal(images(doc).length,0);

 response=new Response(null,{status:403});
 doc=show();await settle();
 assert.equal(images(doc).length,0);

 const calls=fetch.mock.callCount();
 doc=show(samples,null);
 assert.equal(fetch.mock.callCount(),calls);
 assert.equal(images(doc).length,0);
 controller.abort();
});

test('Sheet-only address 319 moo 7 is searchable and uses its field coordinates and image fallback',async t=>{
 const photo='https://lh3.googleusercontent.com/synthetic-photo';
 const record={address:'๓๑๙ หมู่ 7 บ้านพุย',moo:7,lat:18.0416137,lng:98.30265622,source:'google_sheets',photoUrl:photo};
 const parcels=[['319',6,18100000,98300000],['21',7,18110000,98300000]];
 const positions=searchLocationRows(parcels,[record,record,
   {...record,address:'21 หมู่ 7 บ้านพุย'},{...record,address:'3190 หมู่ 7 บ้านพุย',lat:null}]);
 assert.equal(positions.length,3);
 const matches=filterParcelRows(positions,'319','7');
 assert.deepEqual(matches,[['319',7,18041614,98302656,'google_sheets']]);
 assert.deepEqual(filterParcelRows(positions,'319','6'),[parcels[0]]);
 const doc=documentStub(),request=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:404}));
 renderParcelDirectory({doc,rows:matches,ready:true,onPage(){},includesSheet:true,sheetRows:[record],
  imageSignal:new AbortController().signal});
 await new Promise(resolve=>setImmediate(resolve));
 const nodes=descendants(doc.root);
 assert.ok(nodes.some(n=>n.textContent==='พบ 1 จุดตามตัวกรอง'));
 assert.ok(nodes.some(n=>n.textContent.includes('บันทึกภาคสนาม')));
 assert.ok(nodes.some(n=>n.tag==='img'&&n.src===photo));
 assert.deepEqual(JSON.parse(request.mock.calls[0].arguments[1].body),{latitude:18.041614,longitude:98.302656});
});
