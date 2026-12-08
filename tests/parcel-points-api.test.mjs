import test from 'node:test';
import assert from 'node:assert/strict';
import {brotliCompressSync} from 'node:zlib';
import parcelPoints from '../api/parcel-points.js';

const pack=rows=>brotliCompressSync(Buffer.from(JSON.stringify(rows))).toString('base64');
const request=(cookie,method='GET')=>({method,headers:{cookie}});
function response(){
  return {headers:{},setHeader(key,value){this.headers[key]=value;},
    status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
}

test('parcel endpoint keeps coordinates private and serializes only approved fields',async t=>{
  process.env.SUPABASE_URL='https://synthetic.supabase.co';
  process.env.SUPABASE_ANON_KEY='synthetic';
  const rows=[['11/2',3,18200000,98400000]];
  process.env.PARCEL_POINTS_BR_BASE64=pack(rows);
  let role='viewer';
  const lookup=t.mock.method(globalThis,'fetch',async()=>({
    ok:true,json:async()=>({app_metadata:{healthcare_role:role,healthcare_villages:[3]}})
  }));
  const anon=response();
  await parcelPoints(request(),anon);
  assert.equal(anon.code,401);
  assert.equal(lookup.mock.callCount(),0);
  const cookie='__Host-bl_access=synthetic';
  for(const denied of ['viewer','clinician']){
    role=denied;
    const res=response();
    await parcelPoints(request(cookie),res);
    assert.equal(res.code,403);
    assert.equal(res.body.rows,undefined);
    assert.match(res.headers['Cache-Control'],/private, no-store/);
  }
  role='admin';
  const allowed=response();
  await parcelPoints(request(cookie),allowed);
  assert.equal(allowed.code,200);
  assert.deepEqual(allowed.body,{rows});
  assert.match(allowed.headers['Cache-Control'],/private, no-store/);
  const method=response();
  await parcelPoints(request(cookie,'POST'),method);
  assert.equal(method.code,405);
  delete process.env.PARCEL_POINTS_BR_BASE64;
  const missing=response();
  await parcelPoints(request(cookie),missing);
  assert.equal(missing.code,503);
  process.env.PARCEL_POINTS_BR_BASE64=pack([['11/2',3,18200000,98400000,'owner']]);
  const invalid=response();
  await parcelPoints(request(cookie),invalid);
  assert.equal(invalid.code,500);
  assert.equal(invalid.body.rows,undefined);
});
