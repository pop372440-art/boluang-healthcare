import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../field-capture-existing/Code.gs',import.meta.url),'utf8');
const auth=source.slice(source.indexOf('function requireCollector_'),source.indexOf('function collectorSignIn'));
function authorize(user){const context=vm.createContext({collectorAuthRequest_:()=>user});vm.runInContext(auth,context);return JSON.parse(JSON.stringify(context.requireCollector_('synthetic')));}
test('existing capture grants verified trusted admin all thirteen villages',()=>{
 const result=authorize({id:'synthetic',email_confirmed_at:'2026-10-23',app_metadata:{healthcare_role:'admin',field_villages:[2]}});
 assert.deepEqual(result.villages,Array.from({length:13},(_,i)=>i+1));
});
test('existing capture retains staff village scope and rejects forged or unconfirmed admin',()=>{
 assert.deepEqual(authorize({id:'synthetic',email_confirmed_at:'2026-10-23',app_metadata:{field_collector:true,field_villages:[3,4]}}).villages,[3,4]);
 assert.throws(()=>authorize({id:'synthetic',email_confirmed_at:'2026-10-23',user_metadata:{healthcare_role:'admin'}}));
 assert.throws(()=>authorize({id:'synthetic',app_metadata:{healthcare_role:'admin'}}));
 assert.throws(()=>authorize({id:'synthetic',email_confirmed_at:'2026-10-23',app_metadata:{field_collector:true,field_villages:[]}}));
});

test('person capture validates and writes the selected group to an appended or existing column',()=>{
 const person='ผู้มีสุขภาวะพึ่งพิง';
 const fields=['วันเวลา','ชื่อ-สกุล','ที่อยู่','ละติจูด','ลองจิจูด','ลิงก์รูปภาพ'];
 for(const [category,group,existingHeader,errorExpected] of [
  [person,'กลุ่มทั่วไป',false,false],[person,'รอตรวจสอบ',true,false],
  [person,'=bad',false,true],['ไฟกิ่ง',undefined,false,false]
 ]){
  const headers=[...fields,...(existingHeader?['กลุ่มเป้าหมาย']:[])], original=[new Date(),'เดิม','หมู่ 2',18,98,'ภาพเดิม'], rows=[original.slice()];
  const sheet={getLastRow:()=>rows.length+1,getLastColumn:()=>headers.length,getRange:(r,c)=>({
   getValues:()=>[headers.slice()],setValue:v=>{headers[c-1]=v;}
  }),getDataRange:()=>({getValues:()=>[headers.slice(),...rows]}),appendRow:row=>rows.push(Array.from(row))};
  const context=vm.createContext({
   LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
   SpreadsheetApp:{getActiveSpreadsheet:()=>({getSheetByName:()=>sheet})},
   PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'folder'})},
   DriveApp:{Access:{PRIVATE:'private'},getFolderById:()=>({getSharingAccess:()=> 'private',createFile:()=>({getUrl:()=> 'photo'})})},
   Utilities:{base64Decode:()=>[255,216,255],newBlob:()=>({})}
  });
  vm.runInContext(source,context);
  context.requireCollector_=()=>({id:'synthetic',villages:[1]});
  const result=context.processForm({sheetName:category,mode:'FORCE_NEW',field1:'ชื่อทดสอบ',field2:'หมู่ 1',lat:18,lng:98,requestId:'11111111-1111-1111-1111-111111111111',photo:'data:image/jpeg;base64,AAAA',targetGroup:group},'synthetic');
  assert.equal(result.status,errorExpected?'ERROR':'SUCCESS',result.message);
  assert.deepEqual(rows[0],original);
  assert.equal(rows.length,errorExpected?1:2);
  if(!errorExpected&&category===person){
   assert.equal(headers.filter(h=>h==='กลุ่มเป้าหมาย').length,1);
   assert.equal(rows[1][headers.indexOf('กลุ่มเป้าหมาย')],group);
  }else assert.ok(!headers.includes('กลุ่มเป้าหมาย'));
 }
});
