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
