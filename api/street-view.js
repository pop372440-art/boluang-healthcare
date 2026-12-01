import {validCoordinates} from '../lib/health-model.mjs';
import {requireUser,sameOrigin,safeHeaders,fail} from '../lib/server.mjs';

export default async function handler(req,res) {
 safeHeaders(res);
 if(req.method!=='POST'){
  res.setHeader('Allow','POST');
  return res.status(405).end();
 }
 try {
  sameOrigin(req);
  const {role}=await requireUser(req);
  if(role!=='admin')return res.status(403).end();
  const {latitude,longitude}=req.body??{};
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||!validCoordinates({latitude,longitude}))return res.status(400).end();
  const key=process.env.GOOGLE_STREET_VIEW_API_KEY?.trim();
  if(!key)return res.status(503).end();
  const url=new URL('https://maps.googleapis.com/maps/api/streetview');
  url.search=new URLSearchParams({size:'640x400',location:`${latitude},${longitude}`,radius:'50',source:'outdoor',return_error_code:'true',key});
  const upstream=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(6500)});
  if(upstream.status===404)return res.status(404).end();
  const type=upstream.headers.get('content-type')?.split(';')[0];
  if(!upstream.ok||!['image/jpeg','image/png'].includes(type))return res.status(502).end();
  const image=Buffer.from(await upstream.arrayBuffer());
  if(!image.length||image.length>2_000_000)return res.status(502).end();
  res.setHeader('Content-Type',type);
  return res.status(200).send(image);
 }catch(error){return fail(res,error);}
}
