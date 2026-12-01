import test from 'node:test';
import assert from 'node:assert/strict';
import {redactFieldPhoto} from '../lib/photo-redaction.mjs';

const source={naturalWidth:1000,naturalHeight:500};
const documentStub=()=>({createElement(){return {ops:[],getContext(){return {
 drawImage:(...args)=>this.ops.push(['draw',...args]),
 fillRect:(...args)=>this.ops.push(['mask',...args]),
};}};}});

test('preview covers detected faces with a margin and falls back when detection fails or returns no faces',async()=>{
 const previous=globalThis.FaceDetector;
 try{
  globalThis.FaceDetector=class{async detect(){return [{boundingBox:{x:200,y:100,width:100,height:100}}];}};
  let result=await redactFieldPhoto(documentStub(),source);
  assert.equal(result.facesMasked,true);
  assert.deepEqual(result.canvas.ops[1],['mask',105,41,110,110]);
  for(const detect of [undefined,async()=>[],async()=>{throw Error('cross-origin');}]){
   globalThis.FaceDetector=detect?class{detect=detect;}:undefined;
   result=await redactFieldPhoto(documentStub(),source);
   assert.equal(result.facesMasked,false);
   const thumbnail=result.canvas.ops[0][1];
   assert.notEqual(thumbnail,source);assert.equal(thumbnail.width,10);
   assert.equal(thumbnail.ops[0][1],source);
  }
 }finally{if(previous===undefined)delete globalThis.FaceDetector;else globalThis.FaceDetector=previous;}
});
