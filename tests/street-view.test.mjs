import test from 'node:test';
import assert from 'node:assert/strict';
import streetView from '../api/street-view.js';

process.env.SUPABASE_URL='https://example.supabase.co';
process.env.SUPABASE_ANON_KEY='test-anon';
const request=(headers={},body={latitude:18.2,longitude:98.3})=>({method:'POST',body,headers:{
 host:'health.example',origin:'https://health.example',cookie:'__Host-bl_access=test',...headers
}});
const response=()=>({headers:{},setHeader(k,v){this.headers[k]=v;},status(code){this.code=code;return this;},end(){},send(body){this.body=body;},json(body){this.body=body;}});

test('preview requires admin and same origin; credentials are not returned; missing coverage is explicit',async t=>{
 let role='viewer',imageStatus=200;
 const fetched=[];
 t.mock.method(globalThis,'fetch',async url=>{
  const u=new URL(url);fetched.push(u);
  if(u.hostname==='example.supabase.co')return Response.json({app_metadata:{healthcare_role:role,healthcare_villages:[1]}});
  return imageStatus===404?new Response(null,{status:404}):new Response(Buffer.from([255,216,255]),{headers:{'Content-Type':'image/jpeg'}});
 });
 delete process.env.GOOGLE_STREET_VIEW_API_KEY;
 let res=response();await streetView(request({origin:'https://different.example'}),res);
 assert.equal(res.code,403);assert.equal(fetched.length,0);
 res=response();await streetView(request(),res);
 assert.equal(res.code,403);assert.equal(fetched.length,1);
 role='admin';
 res=response();await streetView(request(),res);
 assert.equal(res.code,503);assert.equal(fetched.length,2);
 process.env.GOOGLE_STREET_VIEW_API_KEY='test-street-key';
 try{
  res=response();await streetView(request(),res);
  assert.equal(res.code,200);assert.match(res.headers['Cache-Control'],/private, no-store/);
  assert.deepEqual(res.body,Buffer.from([255,216,255]));
  assert.equal(fetched.at(-1).hostname,'maps.googleapis.com');
  assert.equal(fetched.at(-1).searchParams.get('return_error_code'),'true');
  assert.equal(fetched.at(-1).searchParams.get('location'),'18.2,98.3');
  imageStatus=404;
  res=response();await streetView(request(),res);assert.equal(res.code,404);
 }finally{delete process.env.GOOGLE_STREET_VIEW_API_KEY;}
});
