import {requireUser,upstream,sameOrigin,safeHeaders,fail} from '../lib/server.mjs';
import {readGoogleSheet} from '../lib/google-sheets.mjs';
export default async function handler(req,res){safeHeaders(res);try{
 const {token,role,user,villages}=await requireUser(req);
 if(!['GET','POST'].includes(req.method))return res.status(405).json({error:'ไม่รองรับคำขอนี้'});
 let payload={action:'list'};
 if(req.method==='POST'){
 sameOrigin(req);if(!['admin','clinician'].includes(role))return res.status(403).json({error:'บัญชีนี้ดูงานได้อย่างเดียว'});
 payload={...req.body};if(!['create','transition'].includes(payload.action))return res.status(400).json({error:'คำสั่งไม่ถูกต้อง'});
 if(payload.action==='create'){
 let rows;if((process.env.HEALTHCARE_SOURCE||'google_sheets')==='google_sheets')rows=(await readGoogleSheet()).data;
 else rows=await upstream('/rest/v1/patients_visits?'+new URLSearchParams({select:'id,village_moo',id:'eq.'+payload.patient_ref}),{token});
 const matches=rows.filter(p=>String(p.id)===payload.patient_ref);const p=matches[0];
 if(matches.length!==1||!Number.isInteger(p.village_moo)||(role!=='admin'&&!villages.includes(p.village_moo)))return res.status(403).json({error:'ไม่พบทะเบียนในขอบเขตสิทธิ์'});
 payload.village_moo=p.village_moo;payload.assigned_to=payload.assigned_to||user.id;
 }
 }
 const data=await upstream('/rest/v1/rpc/manage_care',{token,method:'POST',body:{payload}});
 if(Array.isArray(data)&&data.length>1000)return res.status(503).json({error:'งานเกินขอบเขตแสดงผล 1,000 รายการ กรุณาติดต่อผู้ดูแล'});
 return res.status(200).json({data});
 }catch(e){fail(res,e);}}
