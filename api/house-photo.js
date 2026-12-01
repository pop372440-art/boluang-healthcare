import {requireUser,sameOrigin,safeHeaders,fail} from '../lib/server.mjs';
import {redactFieldPhoto} from '../lib/photo-redaction.mjs';

async function fetchThumbnail(fileId){
 let url=new URL('https://drive.google.com/thumbnail');
 url.search=new URLSearchParams({id:fileId,sz:'w900'});
 const signal=AbortSignal.timeout(5000);
 const maxBytes=3_000_000;
 for(let hop=0;hop<3;hop++){
  const response=await fetch(url,{redirect:'manual',signal});
  if([301,302,303,307,308].includes(response.status)){
   const target=response.headers.get('location');
   await response.body?.cancel();
   if(!target)return null;
   url=new URL(target,url);
   if(url.protocol!=='https:'||url.port||url.username||url.password||!url.hostname.endsWith('.googleusercontent.com'))return null;
   continue;
  }
  if(!response.ok||!/^image\/(jpeg|png|webp)(;|$)/i.test(response.headers.get('content-type')??'')
   ||Number(response.headers.get('content-length'))>maxBytes){await response.body?.cancel();return null;}
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
   size+=chunk.length;
   if(size>maxBytes)return null;
   chunks.push(chunk);
  }
  return size?Buffer.concat(chunks,size):null;
 }
 return null;
}

export default async function handler(req,res){
 safeHeaders(res);
 if(req.method!=='POST'){
  res.setHeader('Allow','POST');
  return res.status(405).end();
 }
 try{
  sameOrigin(req);
  const {role}=await requireUser(req);
  if(role!=='admin')return res.status(403).end();
  const id=req.body?.fileId;
  if(typeof id!=='string'||!/^[-_A-Za-z0-9]{10,120}$/.test(id))return res.status(400).end();
  const source=await fetchThumbnail(id);
  if(!source)return res.status(404).end();
  const result=await redactFieldPhoto(source);
  if(!result)return res.status(422).end();
  res.setHeader('Content-Type','image/jpeg');
  return res.status(200).send(result);
 }catch(error){return fail(res,error);}
}
