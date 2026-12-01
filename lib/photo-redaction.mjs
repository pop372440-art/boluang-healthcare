function canvasOf(doc,width,height) {
 const canvas=doc.createElement('canvas');
 canvas.width=width;
 canvas.height=height;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Canvas not available');
 return {canvas,ctx};
}

async function detect(source) {
 if(typeof globalThis.FaceDetector!=='function')return [];
 let timer;
 try {
  const detector=new globalThis.FaceDetector({fastMode:false,maxDetectedFaces:64});
  return await Promise.race([
   detector.detect(source),
   new Promise(resolve=>{timer=setTimeout(()=>resolve([]),1000);})
  ]);
 }catch{return [];}finally{clearTimeout(timer);}
}

export async function redactFieldPhoto(doc,source) {
 const {naturalWidth:w,naturalHeight:h}=source;
 if(!w||!h)throw Error('Image could not be decoded');
 const scale=Math.min(1,640/w,384/h);
 const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
 const {canvas,ctx}=canvasOf(doc,width,height);
 const faces=await detect(source);
 const boxes=Array.isArray(faces)?faces.map(face=>face.boundingBox):[];
 if(boxes.length&&boxes.length<64&&boxes.every(box=>box&&
  [box.x,box.y,box.width,box.height].every(Number.isFinite)&&
  box.width>0&&box.height>0&&box.x<w&&box.y<h&&box.x+box.width>0&&box.y+box.height>0)){
  ctx.drawImage(source,0,0,width,height);
  ctx.fillStyle='#283837';
  for(const box of boxes){
   // Cover beyond the detected box so edges and identifying features are hidden.
   const left=Math.max(0,Math.floor((box.x-box.width*.35)*width/w));
   const top=Math.max(0,Math.floor((box.y-box.height*.35)*height/h));
   const right=Math.min(width,Math.ceil((box.x+box.width*1.35)*width/w));
   const bottom=Math.min(height,Math.ceil((box.y+box.height*1.35)*height/h));
   ctx.fillRect(left,top,right-left,bottom-top);
  }
  return {canvas,facesMasked:true};
 }
 // Downsample before enlargement; the displayed canvas has no original-detail layer.
 const ratio=10/Math.max(width,height);
 const small=canvasOf(doc,Math.max(1,Math.round(width*ratio)),Math.max(1,Math.round(height*ratio)));
 small.ctx.drawImage(source,0,0,small.canvas.width,small.canvas.height);
 ctx.imageSmoothingEnabled=true;
 ctx.drawImage(small.canvas,0,0,width,height);
 return {canvas,facesMasked:false};
}
