import {inBoundary} from './health-model.mjs';

const colors = ['#3457df','#f57c27','#288846','#8e35b3','#d51f50','#00a7ba','#e6b400','#6445d6','#ca39a1','#9a571b','#89ae06','#086a76','#ee5771'];
const text = value => typeof value === 'string' ? value.trim() : '';
const normalize = value => text(value).replace(/[๐-๙]/g, d => String('๐๑๒๓๔๕๖๗๘๙'.indexOf(d))).replace(/\s*\/\s*/g, '/');

function edges(ring) {
  return ring.map((pt, i) => [pt, ring[(i + 1) % ring.length]]);
}

function area(ring) {
  const [x,y] = ring[0];
  return Math.abs(edges(ring).reduce((sum, [[a,b],[c,d]]) => sum + (a-x)*(d-y) - (c-x)*(b-y), 0))/2;
}

const polygonArea = ([outer,...holes]) => area(outer) - holes.reduce((total, ring) => total + area(ring), 0);
const validPoint = point => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]) &&
  Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;

function interiorPoint(geometry) {
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates] :
    geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  if (!Array.isArray(polygons)) return null;
  const ranked = polygons
    .filter(poly => Array.isArray(poly) && poly.length && poly.every(ring =>
      Array.isArray(ring) && ring.length >= 4 && ring.every(validPoint)))
    .map(poly => ({poly, area:polygonArea(poly)}))
    .sort((a,b) => b.area-a.area);
  for (const {poly,area:surface} of ranked) {
    if (surface <= 0) continue;
    const segments = poly.flatMap(edges);
    const heights = [...new Set(poly.flat().map(([,y]) => y))].sort((a,b) => a-b);
    const center = (heights[0]+heights.at(-1))/2;
    // Avoid vertex heights and use even-odd crossings so holes remain excluded.
    const rows = heights.slice(1).map((high,i) => (high+heights[i])/2)
      .sort((a,b) => Math.abs(a-center)-Math.abs(b-center));
    for (const y of rows) {
      const crossings = segments.filter(([[,b],[,d]]) => (b>y)!==(d>y))
        .map(([[a,b],[c,d]]) => a+(y-b)*(c-a)/(d-b)).sort((a,b) => a-b);
      if (crossings.length % 2) continue;
      let widest = 0, lon;
      for (let i=0;i<crossings.length;i+=2) {
        const width = crossings[i+1]-crossings[i];
        if (width<=widest) continue;
        widest=width;
        lon=(crossings[i]+crossings[i+1])/2;
      }
      if (widest>0) return {lat:y,lon};
    }
  }
  return null;
}

export function parcelPoints(data) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('ไฟล์ต้องเป็น GeoJSON แบบ FeatureCollection');
  }
  const points=[];
  for (const {properties:p,geometry} of data.features.filter(f => f?.type === 'Feature')) {
    const house=normalize(p?.own_Hse_no);
    const mooText=normalize(p?.own_moo).replace(/^บ้าน12$/, '12');
    if (text(p?.own_tambol)!=='บ่อหลวง' || !/^[0-9]+(?:\/[0-9]+)?$/.test(house) ||
        !/^(?:[1-9]|1[0-3])$/.test(mooText)) continue;
    const point=interiorPoint(geometry);
    if (point) points.push({house,moo:Number(mooText),...point});
  }
  return points;
}

export function villageParcelRows(rows,boundary){
  if(!boundary)return [];
  return rows.filter(([, ,lat,lon])=>
    inBoundary({latitude:lat/1e6,longitude:lon/1e6},boundary)===true
  ).map(row=>[...row,'parcel']);
}

export function filterParcelRows(rows,house,moo) {
  const query=normalize(house);
  const village=Number(moo)||null;
  if(!query&&!village)return rows;
  return rows.filter(([number,area])=>(!village||village===area)&&(!query||query===number));
}

export function rowsByLocationSource(rows, source) {
  if (source === 'survey') return rows.filter(row => row[4] !== 'parcel');
  if (source === 'parcel') return rows.filter(row => row[4] === 'parcel');
  return rows;
}

export function locationSourceCounts(rows) {
  const parcel = rowsByLocationSource(rows, 'parcel').length;
  return {survey: rows.length - parcel, parcel};
}

export function parcelVillageCounts(rows) {
  const counts=Array(13).fill(0);
  for(const [,moo] of rows)if(Number.isInteger(moo)&&moo>=1&&moo<=13)counts[moo-1]++;
  return counts;
}

export function mountParcelLayer({doc,L,map,villages,onOpenDirectory,sourceLabel}) {
  const pane=map.createPane('parcelPoints');
  pane.style.zIndex='460';
  const layer=L.layerGroup().addTo(map), renderer=L.canvas({pane:'parcelPoints',padding:.5});
  let rows=[], rendered=null;
  function element(tag,value) {
    const node=doc.createElement(tag);
    node.textContent=value;
    return node;
  }
  function popup([house,moo,lat,lon,source],index) {
    const coords=(lat/1e6).toFixed(6)+', '+(lon/1e6).toFixed(6);
    const content=element('div','');
    content.className='parcel-point-details';
    const link=element('a','เปิดใน Google Maps');
    link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coords);
    link.target='_blank'; link.rel='noopener noreferrer';
    content.append(element('strong',(source==='parcel'?'บ้านเลขที่ตามที่อยู่เจ้าของแปลง ':'บ้านเลขที่ ')+house),
      element('p','หมู่ '+moo+' '+villages[moo-1].name+' ตำบลบ่อหลวง'),
      element('p','เทศบาลตำบลบ่อหลวง'),element('p','📍 '+coords),link);
    if(source==='parcel')content.append(element('p','พิกัดคำนวณจากรูปแปลง · ตำแหน่งตัวบ้านอาจอยู่คนละจุด'));
    else if(sourceLabel)content.append(element('p',sourceLabel));
    if(onOpenDirectory){
      const button=element('button','ดูรายการนี้');
      button.type='button';
      button.className='parcel-popup-directory';
      button.addEventListener('click',()=>onOpenDirectory(index));
      content.append(button);
    }
    return content;
  }
  const coordinates=([,,lat,lon])=>[lat/1e6,lon/1e6];
  function show(house,moo,{fit=false}={}) {
    const query=normalize(house);
    const village=Number(moo)||null;
    if (!rendered || rendered.query!==query || rendered.village!==village) {
      layer.clearLayers();
      const visible=filterParcelRows(rows,query,village);
      const markers=visible.map((row,index)=>{
        const parcel=row[4]==='parcel';
        const color=colors[row[1]-1];
        return L.circleMarker(coordinates(row),{
          renderer,radius:markerRadius(),color:parcel?color:'#fff',weight:2.4,
          fillColor:parcel?'#fff':color,fillOpacity:parcel ? 0.85 : 1,dashArray:parcel?'3 2':null
        }).bindPopup(() => popup(row,index),{className:'parcel-point-popup',minWidth:195,maxWidth:270});
      });
      markers.forEach((marker,i)=>{if(visible[i][4]==='parcel')marker.addTo(layer);});
      markers.forEach((marker,i)=>{if(visible[i][4]!=='parcel')marker.addTo(layer);});
      rendered={query,village,visible,markers};
    }
    if (fit && rendered.visible.length) {
      map.invalidateSize({pan:false});
      map.fitBounds(rendered.visible.map(coordinates),{padding:[40,40],maxZoom:17});
    }
    return rendered.visible.length;
  }
  function markerRadius() {
    const zoom=map.getZoom();
    return zoom>=16?9:zoom>=14?7:5.5;
  }
  map.on('zoomend',()=>layer.eachLayer(marker=>marker.setRadius(markerRadius())));
  function hide() {
    if(!rendered)return;
    layer.clearLayers();
    rendered=null;
  }
  function setRows(next) {
    hide();
    rows=next;
  }
  function open(index,{zoom=true}={}){
    const marker=rendered?.markers[index];
    if(!marker)return false;
    if(zoom){
      map.invalidateSize({pan:false});
      map.setView(coordinates(rendered.visible[index]),17,{animate:false});
    }
    marker.openPopup();
    return true;
  }
  return {setRows,show,hide,open};
}
