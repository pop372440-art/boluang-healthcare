import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {redactFieldPhoto} from '../lib/photo-redaction.mjs';
import housePhoto from '../api/house-photo.js';

test('blur changes the detected region while preserving detail outside it, and suppresses images with no face',async()=>{
 const width=96,height=96,channels=3;
 const raw={width,height,channels};
 const data=Buffer.from(Array.from({length:width*height*channels},(_,i)=>{
  const x=Math.floor(i/channels)%width,y=Math.floor(i/(width*channels));
  return (x+y)%2?230:25;
 }));
 const source=await sharp(data,{raw}).png().toBuffer();
 const output=await redactFieldPhoto(source,async()=>[{x:32,y:32,width:32,height:32}]);
 const pixels=await sharp(output).raw().toBuffer();
 const value=(x,y)=>pixels[(y*width+x)*channels];
 assert.ok(Math.abs(value(8,8)-value(9,8))>160);
 assert.ok(Math.abs(value(47,48)-value(48,48))<25);
 assert.equal(await redactFieldPhoto(source,async()=>[]),null);
});

test('house photo rejects non-admin and blocks redirects outside Google image hosts',async t=>{
 process.env.SUPABASE_URL='https://test.supabase.co';
 process.env.SUPABASE_ANON_KEY='test-key';
 let role='viewer';
 const request={method:'POST',headers:{origin:'https://health.example',host:'health.example',cookie:'__Host-bl_access=test'},body:{fileId:'SyntheticDriveFileId'}};
 const calls=[];
 t.mock.method(globalThis,'fetch',async url=>{
  const host=new URL(url).hostname;calls.push(host);
  if(host==='test.supabase.co')return Response.json({app_metadata:{healthcare_role:role,healthcare_villages:[1]}});
  return Response.redirect('https://unexpected.example/photo.jpg');
 });
 const response=()=>({status(code){this.code=code;return this;},setHeader(){},end(){}});
 let res=response();await housePhoto(request,res);
 assert.equal(res.code,403);assert.deepEqual(calls,['test.supabase.co']);
 role='admin';res=response();await housePhoto(request,res);
 assert.equal(res.code,404);assert.deepEqual(calls,['test.supabase.co','test.supabase.co','drive.google.com']);
});
