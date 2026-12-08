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

export function mountParcelLayer({doc,L,map,villages,canView,onVisibilityChange}) {
  const byId=id=>doc.getElementById(id);
  const input=byId('parcelFile'), village=byId('parcelVillage'), toggle=byId('parcelToggle');
  const house=byId('parcelHouse'), reset=byId('parcelClear'), status=byId('parcelStatus');
  const pane=map.createPane('parcelPoints');
  pane.style.zIndex='460';
  const layer=L.layerGroup().addTo(map), renderer=L.canvas({pane:'parcelPoints',padding:.5});
  let points=[], revision=0, active=false;
  function setVisible(visible) {
    if(active===visible)return;
    active=visible;
    onVisibilityChange(active);
  }
  function element(tag,value) {
    const node=doc.createElement(tag);
    node.textContent=value;
    return node;
  }
  function popup(point) {
    const coords=point.lat.toFixed(6)+', '+point.lon.toFixed(6);
    const content=element('div','');
    content.className='parcel-point-details';
    const link=element('a','เปิดใน Google Maps');
    link.href='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(coords);
    link.target='_blank'; link.rel='noopener noreferrer';
    content.append(element('strong','บ้านเลขที่ '+point.house),
      element('p','หมู่ '+point.moo+' '+villages[point.moo-1].name+' ตำบลบ่อหลวง'),
      element('p','เทศบาลตำบลบ่อหลวง'),element('p','📍 '+coords),link);
    return content;
  }
  function render(fit=false) {
    layer.clearLayers();
    if (!canView() || !toggle.checked || !points.length) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const query=normalize(house.value);
    const visible=points.filter(p => (!village.value || Number(village.value)===p.moo) && (!query || query===p.house));
    for (const p of visible) {
      L.circleMarker([p.lat,p.lon],{renderer,radius:markerRadius(map.getZoom()),color:'#fff',weight:2.4,
        fillColor:colors[p.moo-1],fillOpacity:1})
        .bindPopup(() => popup(p),{className:'parcel-point-popup',minWidth:195,maxWidth:255}).addTo(layer);
    }
    status.textContent='แสดง '+visible.length.toLocaleString('th-TH')+' จาก '+points.length.toLocaleString('th-TH')+' จุดอ้างอิงแปลง';
    if (fit && visible.length) {
      map.invalidateSize({pan:false});
      map.fitBounds(visible.map(p => [p.lat,p.lon]),{padding:[40,40],maxZoom:17});
    }
  }
  function markerRadius(zoom) {
    return zoom>=16?9:zoom>=14?7:5.5;
  }
  map.on('zoomend',() => layer.eachLayer(marker => marker.setRadius(markerRadius(map.getZoom()))));
  function hide() {
    toggle.checked=false;
    status.textContent='';
    layer.clearLayers();
    setVisible(false);
  }
  function clear() {
    revision++;
    points=[];
    input.value=village.value=house.value='';
    hide();
  }
  for (const v of villages) {
    const option=element('option','หมู่ '+v.moo+' '+v.name);
    option.value=String(v.moo);
    village.append(option);
    const key=element('span','หมู่ '+v.moo);
    key.title=v.name;
    const swatch=element('span','');
    swatch.className='parcel-swatch';
    swatch.style.backgroundColor=colors[v.moo-1];
    key.prepend(swatch);
    byId('parcelLegend').append(key);
  }
  input.addEventListener('change',async () => {
    const file=input.files?.[0];
    input.value='';
    if (!file || !canView()) return;
    const attempt=++revision;
    try {
      if (file.size>20*1024*1024) throw new Error('ไฟล์ต้องมีขนาดไม่เกิน 20 MB');
      const data=JSON.parse(await file.text());
      if (attempt!==revision || !canView()) return;
      const parsed=parcelPoints(data);
      if (!parsed.length) throw new Error('ไม่พบแปลงที่มีบ้านเลขที่และเลขหมู่ของตำบลบ่อหลวง');
      points=parsed;
      house.value=village.value='';
      toggle.checked=true;
      byId('parcelControls').open=false;
      render(true);
    } catch (error) {
      if (attempt!==revision || !canView()) return;
      status.textContent=error instanceof SyntaxError ? 'อ่าน JSON ไม่สำเร็จ กรุณาเลือกไฟล์ parcel.json' : error.message;
    }
  });
  toggle.addEventListener('change',() => {
    if (!toggle.checked) status.textContent='';
    render();
  });
  village.addEventListener('change',() => render(true));
  byId('parcelSearch').addEventListener('submit',event => {event.preventDefault();render(true);});
  reset.addEventListener('click',clear);
  return {clear,hide,isVisible:()=>active};
}
