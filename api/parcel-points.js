import {brotliDecompressSync} from 'node:zlib';
import {fail,requireUser,safeHeaders} from '../lib/server.mjs';

function validPoint(row) {
  return Array.isArray(row)&&row.length===4&&typeof row[0]==='string'&&/^[0-9]+(?:\/[0-9]+)?$/.test(row[0])
    &&Number.isInteger(row[1])&&row[1]>=1&&row[1]<=13
    &&Number.isInteger(row[2])&&Math.abs(row[2])<=90000000
    &&Number.isInteger(row[3])&&Math.abs(row[3])<=180000000;
}

export default async function handler(req,res) {
  safeHeaders(res);
  if(req.method!=='GET'){
    res.setHeader('Allow','GET');
    return res.status(405).json({error:'ไม่รองรับคำขอนี้'});
  }
  try{
    const {role}=await requireUser(req);
    if(role!=='admin')return res.status(403).json({error:'ข้อมูลจุดแปลงสำหรับผู้ดูแลระบบ'});
    const packed=process.env.PARCEL_POINTS_BR_BASE64;
    if(!packed)return res.status(503).json({error:'ยังไม่ได้ตั้งค่าข้อมูลจุดแปลง'});
    const rows=JSON.parse(brotliDecompressSync(Buffer.from(packed,'base64'),{maxOutputLength:1000000}));
    if(!Array.isArray(rows)||!rows.length||!rows.every(validPoint))throw new Error('Invalid parcel data');
    return res.status(200).json({rows});
  }catch(error){
    return fail(res,error);
  }
}
