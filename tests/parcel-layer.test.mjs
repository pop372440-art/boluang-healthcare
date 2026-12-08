import test from 'node:test';
import assert from 'node:assert/strict';
import {parcelPoints} from '../lib/parcel-layer.mjs';

const square=(x,y,width)=>[[x,y],[x+width,y],[x+width,y+width],[x,y+width],[x,y]];
const feature=(properties={},geometry={type:'Polygon',coordinates:[square(98,18,1)]})=>({
  type:'Feature',geometry,properties:{own_tambol:'บ่อหลวง',own_moo:'บ้าน12',own_Hse_no:'๔๘ / ๒',
    own_pers_i:'not-for-display',own_fname:'not-for-display',...properties}
});
const collection=(features)=>({type:'FeatureCollection',features});

test('parcel layer selects only normalized Bo Luang address fields and an interior point',()=>{
  const points=parcelPoints(collection([feature(),feature({own_tambol:'อื่น'}),
    feature({own_moo:'14'}),feature({own_Hse_no:'พื้นที่สวน'}),feature({},null),null]));
  assert.deepEqual(points,[{house:'48/2',moo:12,lat:18.5,lon:98.5}]);
  assert.throws(()=>parcelPoints({features:[]}),/FeatureCollection/);
});

test('parcel points avoid a polygon hole and use the largest valid component',()=>{
  const geom={type:'MultiPolygon',coordinates:[
    [square(98,18,.1)],
    [square(99,19,1),square(99.25,19.25,.5)]
  ]};
  const [point]=parcelPoints(collection([feature({},geom)]));
  assert.ok(point.lon>99&&point.lon<100&&point.lat>19&&point.lat<20);
  assert.ok(!(point.lon>=99.25&&point.lon<=99.75&&point.lat>=19.25&&point.lat<=19.75));
});

test('import activates the parcel presentation and zoom updates white-outlined markers', async()=>{
  const {mountParcelLayer}=await import('../lib/parcel-layer.mjs');
  const nodes=new Map(), events={}, markers=[], modes=[];
  const element=()=>({style:{},children:[],value:'',checked:false,
    append(...children){this.children.push(...children);},
    prepend(child){this.children.unshift(child);}});
  const doc={createElement:element,getElementById(id){
    if(!nodes.has(id))nodes.set(id,{...element(),addEventListener(name,listener){events[id+':'+name]=listener;}});
    return nodes.get(id);
  }};
  let zoom=13, fitted=false, allowed=true;
  const map={createPane:element,getZoom:()=>zoom,on(name,listener){events[name]=listener;},
    invalidateSize(){},fitBounds(){fitted=true;}};
  const layer={addTo(){return this;},clearLayers(){markers.length=0;},eachLayer(fn){markers.forEach(fn);}};
  const L={canvas:options=>options,layerGroup:()=>layer,circleMarker:(coords,style)=>({
    style,bindPopup(popup,options){Object.assign(this,{popup,options});return this;},
    setRadius(radius){this.style.radius=radius;},addTo(){markers.push(this);return this;}
  })};
  const control=mountParcelLayer({doc,L,map,villages:Array.from({length:13},(_,i)=>({moo:i+1,name:'บ้านทดสอบ'})),
    canView:()=>allowed,onVisibilityChange:value=>modes.push(value)});
  nodes.get('parcelFile').files=[{size:100,text:async()=>JSON.stringify(collection([feature()]))}];
  await events['parcelFile:change']();
  assert.ok(fitted);
  assert.deepEqual(modes,[true]);
  assert.equal(control.isVisible(),true);
  const [marker]=markers;
  assert.deepEqual([marker.style.color,marker.style.weight,marker.style.radius],['#fff',2.4,5.5]);
  assert.equal(marker.style.renderer.pane,'parcelPoints');
  zoom=17;events.zoomend();
  assert.equal(marker.style.radius,9);
  assert.equal(marker.options.className,'parcel-point-popup');
  assert.deepEqual(marker.popup().children.map(node=>node.textContent),[
    'บ้านเลขที่ 48/2','หมู่ 12 บ้านทดสอบ ตำบลบ่อหลวง','เทศบาลตำบลบ่อหลวง','📍 18.500000, 98.500000','เปิดใน Google Maps'
  ]);
  allowed=false;
  control.clear();
  assert.deepEqual(modes,[true,false]);
  assert.equal(markers.length,0);
});
