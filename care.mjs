import {careMetrics,transitions} from './lib/care-workflow.mjs';
const $=id=>document.getElementById(id),labels={assigned:'มอบหมายแล้ว',visited:'เยี่ยมบ้านแล้ว',referred:'ส่งต่อแล้ว',follow_up:'ติดตาม',closed:'ปิดงาน'};
let scope,registry=new Map();
async function api(path,body){const r=await fetch(path,{credentials:'same-origin',cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const result=await r.json();if(!r.ok)throw Error(result.error||'ระบบไม่พร้อม กรุณาโหลดใหม่');return result;}
function el(tag,text,parent){const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;}
async function save(payload,button){button.disabled=true;try{await api('/api/care',payload);await load();$('status').textContent='บันทึกสำเร็จ';}catch(e){$('status').textContent=e.message+' · หากข้อมูลเปลี่ยนพร้อมกัน ให้โหลดใหม่ก่อนบันทึก';}finally{button.disabled=false;}}
async function load(){
 $('status').textContent='กำลังโหลดงาน…';const {data}=await api('/api/care');
 const normalized=data.map(c=>({...c,travel_savings:c.travel_savings===null?null:Number(c.travel_savings)})),m=careMetrics(normalized);
 $('metrics').textContent=`งาน ${m.cases} · ปิดแล้ว ${m.closed} · เวลามัธยฐานรับถึงปิดงาน ${m.medianHours===null?'ยังไม่มีข้อมูล':m.medianHours.toFixed(1)+' ชั่วโมง'} · ค่าเดินทางประหยัดที่รายงาน ${m.reportedTravelSavings} บาท (${m.savingsSamples} งาน)`;
 $('cases').replaceChildren();if(!data.length)el('p','ยังไม่มีงานดูแลที่บันทึกในขอบเขตสิทธิ์นี้',$('cases'));
 for(const c of data){
 const card=el('article','',$('cases'));const p=registry.get(c.patient_ref);
 el('h2',`${labels[c.status]} · หมู่ ${c.village_moo}`,card);
 // The work board uses an opaque reference, not names/photos copied into a second store.
 el('p',`รหัสทะเบียน ${p?.patient_code||c.patient_ref} · รหัสงาน ${c.id}`,card);
 el('p',`ผู้รับผิดชอบ ${c.assigned_to} · กำหนด ${new Date(c.due_at).toLocaleString('th-TH')} · รุ่น ${c.version}`,card);
 el('p',c.note,card);if(c.referral_unit)el('p','หน่วยรับส่งต่อ: '+c.referral_unit,card);if(c.closure_reason)el('p','ผลปิดงาน: '+c.closure_reason,card);
 if(scope.role==='viewer'||c.status==='closed')continue;
 const form=el('form','',card),select=el('select','',el('label','ดำเนินการต่อ ',form));
 for(const state of transitions[c.status]){const o=el('option',labels[state],select);o.value=state;}
 const field=(label,type='text')=>{const input=el(type==='textarea'?'textarea':'input','',el('label',label,form));if(type!=='textarea')input.type=type;input.maxLength=4000;return input;};
 const note=field('ผลดำเนินการ','textarea');note.required=true;
 const referral=field('หน่วยรับส่งต่อ (ต้องระบุเมื่อส่งต่อ)'),reason=field('ผลติดตาม/เหตุผลปิดงาน (ต้องระบุเมื่อปิดงาน)');
 const savings=field('ค่าเดินทางที่ประหยัด (บาท หากประเมินแล้ว)','number');savings.min='0';savings.step='0.01';
 const method=field('วิธีประเมินค่าเดินทาง/แหล่งหลักฐาน');
 const button=el('button','บันทึกผล',form);
 form.addEventListener('submit',async e=>{e.preventDefault();if(savings.value&&!method.value.trim())return $('status').textContent='กรุณาระบุวิธีประเมินค่าเดินทาง';await save({action:'transition',id:c.id,version:c.version,status:select.value,note:note.value,referral_unit:referral.value,closure_reason:reason.value,travel_savings:savings.value===''?null:Number(savings.value),savings_method:method.value},button);});
 }
 $('status').textContent='โหลดงานล่าสุดแล้ว';
}
$('reload').addEventListener('click',()=>load().catch(e=>$('status').textContent=e.message));
$('create').addEventListener('submit',async e=>{e.preventDefault();await save({action:'create',patient_ref:$('patient').value,assigned_to:$('assignee').value||undefined,due_at:new Date($('due').value).toISOString(),note:$('note').value},e.submitter);});
try{scope=await api('/api/session');$('identity').textContent=`${scope.email} · ${scope.role} · ${scope.role==='admin'?'ทุกหมู่บ้าน':'หมู่ '+scope.villages.join(', ')}`;
 const {data}=await api('/api/patients');registry=new Map(data.map(p=>[String(p.id),p]));
 for(const p of data){const option=el('option',`รหัส ${p.patient_code||p.id} · หมู่ ${p.village_moo??'ไม่ระบุ'} · ${p.target_group||'ไม่ระบุ'}`,$('patient'));option.value=p.id;option.disabled=!Number.isInteger(p.village_moo);}
 $('createSection').hidden=!['admin','clinician'].includes(scope.role);await load();
}catch(e){$('status').textContent=e.message;const a=el('a','เข้าสู่ระบบเจ้าหน้าที่',$('status'));a.href='/login';}
