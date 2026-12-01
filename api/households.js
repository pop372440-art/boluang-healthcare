import {requireUser,safeHeaders,fail} from '../lib/server.mjs';
import {parseHouseholds} from '../lib/household-totals.mjs';
export default async function handler(req,res){
 safeHeaders(res);
 if(req.method!=='GET')return res.status(405).json({error:'ไม่รองรับคำขอนี้'});
 try{
  await requireUser(req);
  const url=new URL(process.env.GOOGLE_SHEETS_BRIDGE_URL||'https://invalid.invalid');
  const token=process.env.GOOGLE_SHEETS_BRIDGE_TOKEN,spreadsheet_id='1sMbr_fqnYrvr-8qZFTbBcAJsu_EGLEtFAvUTc4Tx6fw',sheet_name='household_totals';
  if(!token||url.origin!=='https://script.google.com'||!/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)||url.search||url.hash)throw Error();
  const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,spreadsheet_id,sheet_name,action:sheet_name}),signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(!response.ok||data.schema_version!==1||data.spreadsheet_id!==spreadsheet_id||data.sheet_name!==sheet_name)throw Error();
  return res.status(200).json({villages:parseHouseholds(data.values),loaded_at:new Date().toISOString()});
 }catch(e){if(e.status)return fail(res,e);return res.status(503).json({error:'โหลดข้อมูลครัวเรือนไม่ได้ กรุณาตรวจการเผยแพร่ Apps Script bridge'});}
}
