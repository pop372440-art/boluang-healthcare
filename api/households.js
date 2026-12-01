import {requireUser,safeHeaders,fail} from '../lib/server.mjs';
import {DEFAULT_SPREADSHEET,serviceToken} from '../lib/google-sheets.mjs';
import {parseHouseholds} from '../lib/household-totals.mjs';

export default async function handler(req,res){
 safeHeaders(res);
 if(req.method!=='GET')return res.status(405).json({error:'ไม่รองรับคำขอนี้'});
 try {
  await requireUser(req);
  const token=await serviceToken();
  const range=encodeURIComponent('household_totals!A1:E200');
  const response=await fetch('https://sheets.googleapis.com/v4/spreadsheets/'+DEFAULT_SPREADSHEET+'/values/'+range+'?valueRenderOption=FORMATTED_VALUE',{
   headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)
  });
  if(!response.ok)return res.status(502).json({error:'อ่านข้อมูลครัวเรือนไม่สำเร็จ กรุณาตรวจการเปิด Sheets API และสิทธิ์อ่านของบัญชีบริการ'});
  const data=await response.json();
  return res.status(200).json({villages:parseHouseholds(data.values),loaded_at:new Date().toISOString()});
 } catch(e){if(e.status)return fail(res,e);return res.status(503).json({error:'โหลดข้อมูลครัวเรือนไม่ได้'});}
}
