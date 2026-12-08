import test from 'node:test';
import assert from 'node:assert/strict';
import {parcelPoints,villageParcelRows} from '../lib/parcel-layer.mjs';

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

test('existing satellite controls can filter points and retain their popup and zoom behavior',async()=>{
  const {filterParcelRows,mountParcelLayer,parcelVillageCounts,rowsByLocationSource,locationSourceCounts}=await import('../lib/parcel-layer.mjs');
  const events={}, markers=[];
  const element=()=>({style:{},children:[],addEventListener(event,listener){this[event]=listener;},
    append(...children){this.children.push(...children);}});
  const doc={createElement:element};
  let zoom=13, fitted=false, focused, opened, directoryIndex;
  const map={createPane:element,getZoom:()=>zoom,on(name,listener){events[name]=listener;},
    invalidateSize(){},fitBounds(){fitted=true;},setView(point){focused=point;}};
  const layer={addTo(){return this;},clearLayers(){markers.length=0;},eachLayer(fn){markers.forEach(fn);}};
  const L={canvas:options=>options,layerGroup:()=>layer,circleMarker:(coords,style)=>({
    style,bindPopup(popup,options){Object.assign(this,{popup,options});return this;},
    setRadius(radius){this.style.radius=radius;},openPopup(){opened=this.popup();},addTo(){markers.push(this);return this;}
  })};
  const control=mountParcelLayer({doc,L,map,
    villages:Array.from({length:13},(_,i)=>({moo:i+1,name:'บ้านทดสอบ'})),
    onOpenDirectory:index=>{directoryIndex=index;}});
  const rows=[['48/2',12,18500000,98500000],['48/21',12,18501000,98501000],['48/2',1,18502000,98502000],['48/2',12,18503000,98503000,'parcel']];
  control.setRows(rows);
  assert.equal(control.show('','ALL'),4);
  assert.equal(control.show('๔๘ / ๒','12',{fit:true}),filterParcelRows(rows,'๔๘ / ๒','12').length);
  assert.ok(fitted);
  const [reference,marker]=markers;
  assert.equal(reference.style.dashArray,'3 2');
  assert.equal(reference.style.fillColor,'#fff');
  assert.deepEqual(locationSourceCounts(filterParcelRows(rows,'48/2','12')),{survey:1,parcel:1});
  assert.deepEqual([marker.style.color,marker.style.weight,marker.style.radius],['#fff',2.4,5.5]);
  assert.equal(marker.style.renderer.pane,'parcelPoints');
  zoom=17;events.zoomend();
  assert.equal(marker.style.radius,9);
  assert.equal(marker.options.className,'parcel-point-popup');
  assert.deepEqual(marker.popup().children.map(node=>node.textContent),[
    'บ้านเลขที่ 48/2','หมู่ 12 บ้านทดสอบ ตำบลบ่อหลวง','เทศบาลตำบลบ่อหลวง','📍 18.500000, 98.500000','เปิดใน Google Maps','ดูรายการนี้'
  ]);
  assert.equal(control.open(1),true);
  assert.deepEqual(focused,[18.503,98.503]);
  opened.children.at(-1).click();
  assert.equal(directoryIndex,1);
  assert.equal(control.open(99),false);
  assert.equal(parcelVillageCounts(rows)[11],3);
  assert.equal(parcelVillageCounts(rows)[0],1);
  control.hide();
  assert.equal(markers.length,0);
  assert.equal(control.show('','ALL'),4);
  control.setRows(rowsByLocationSource(rows,'survey'));
  assert.equal(control.show('48/2','12'),1);
  assert.equal(control.open(0),true);
  assert.deepEqual(focused,[18.5,98.5]);
  control.setRows(rowsByLocationSource(rows,'parcel'));
  assert.equal(control.show('48/2','12'),1);
  assert.equal(control.open(0),true);
  assert.deepEqual(focused,[18.503,98.503]);
  control.setRows([]);
  assert.equal(control.show('','ALL'),0);
});

test('keeps points inside village boundaries irrespective of owner village and omits outside points and holes',()=>{
  const village=collection([feature({own_moo:'7'},{type:'Polygon',coordinates:[
    square(98,18,1),square(98.25,18.25,.5)
  ]}),feature({own_moo:'8'},{type:'Polygon',coordinates:[square(100,18,1)]})]);
  const edge=['12',2,18100000,98000000];
  const inside=['15',7,18200000,100100000];
  const rows=[edge,inside,['16',7,18500000,98500000],['17',7,18100000,99600000]];
  assert.deepEqual(villageParcelRows(rows,village),[[...edge,'parcel'],[...inside,'parcel']]);
  assert.deepEqual(villageParcelRows(rows,null),[]);
  assert.deepEqual(villageParcelRows(rows,collection([])),[]);
});
