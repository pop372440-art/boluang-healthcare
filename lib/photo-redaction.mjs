import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import sharp from 'sharp';

const require=createRequire(import.meta.url);
let detectorPromise;
async function detector(){
 if(!detectorPromise)detectorPromise=(async()=>{
  const faceApi=require('@vladmandic/face-api/dist/face-api.node-wasm.js');
  const tf=require('@tensorflow/tfjs');
  await tf.setBackend('cpu');
  await tf.ready();
  const modelPath=join(dirname(require.resolve('@vladmandic/face-api/package.json')),'model');
  await faceApi.nets.tinyFaceDetector.loadFromDisk(modelPath);
  return {faceApi,tf};
 })().catch(error=>{detectorPromise=null;throw error;});
 return detectorPromise;
}

async function findFaces(rgb,width,height){
 const {faceApi,tf}=await detector();
 const input=tf.tensor3d(new Uint8Array(rgb),[height,width,3],'int32');
 try{
  const options=new faceApi.TinyFaceDetectorOptions({inputSize:512,scoreThreshold:0.28});
  return (await faceApi.detectAllFaces(input,options)).map(face=>face.box);
 }finally{input.dispose();}
}

function faceRegion(box,w,h){
 if(!box||![box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<=0||box.height<=0)return null;
 const left=Math.max(0,Math.floor(box.x-box.width*.25));
 const top=Math.max(0,Math.floor(box.y-box.height*.25));
 const right=Math.min(w,Math.ceil(box.x+box.width*1.25));
 const bottom=Math.min(h,Math.ceil(box.y+box.height*1.25));
 return right>left&&bottom>top?{left,top,width:right-left,height:bottom-top}:null;
}

export async function redactFieldPhoto(source,detect=findFaces){
 const {data,info:{width,height}}=await sharp(source,{limitInputPixels:16_000_000})
  .rotate().resize({width:900,height:900,fit:'inside',withoutEnlargement:true})
  .toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true});
 const boxes=await detect(data,width,height);
 if(!Array.isArray(boxes)||!boxes.length||boxes.length>32)return null;
 const regions=boxes.map(box=>faceRegion(box,width,height));
 if(regions.some(region=>!region))return null;
 const raw={width,height,channels:3};
 const overlays=await Promise.all(regions.map(async({left,top,width:w,height:h})=>{
  const tiny=await sharp(data,{raw}).extract({left,top,width:w,height:h}).resize(3,3,{fit:'fill'}).png().toBuffer();
  const mask=Buffer.from(`<svg width="${w}" height="${h}"><ellipse cx="${w/2}" cy="${h/2}" rx="${w/2}" ry="${h/2}" fill="white"/></svg>`);
  const blurred=await sharp(tiny).resize(w,h,{fit:'fill',kernel:'cubic'}).ensureAlpha().png().toBuffer();
  const input=await sharp(blurred).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
  return {input,left,top};
 }));
 return sharp(data,{raw}).composite(overlays).jpeg({quality:84}).toBuffer();
}
