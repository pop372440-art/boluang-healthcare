// Presentation only: no changes to authorization, data, map layers or active filters.
export function mountMapFocus({doc=document,win=window,map}) {
  const ids=['mapFocusToggle','mapFocusControls','appTopBar','appSidebar','mapContextControls',
    'mapTopEdge','mapLeftEdge','mapTopMenuBtn','mapSideMenuBtn','exitMapFocusBtn','mapFocusHint'];
  const nodes=Object.fromEntries(ids.map(id=>[id,doc.getElementById(id)]));
  if(!map||ids.some(id=>!nodes[id]))return null;
  const body=doc.body,topPanels=[nodes.appTopBar,nodes.mapContextControls];
  let enabled=false,revision=0,hintTimer;
  const opened={top:false,side:false},over={top:false,side:false},timers={};
  const panels=side=>side==='top'?topPanels:[nodes.appSidebar];
  const handle=side=>nodes[side==='top'?'mapTopMenuBtn':'mapSideMenuBtn'];
  const focused=side=>panels(side).some(panel=>panel.contains(doc.activeElement));
  const cancel=side=>{if(timers[side])win.clearTimeout(timers[side]);delete timers[side];};
  function setOpen(side,value,{focus=false}={}) {
    cancel(side);opened[side]=enabled&&value;
    body.classList.toggle(side==='top'?'map-top-open':'map-side-open',opened[side]);
    handle(side).setAttribute('aria-expanded',String(opened[side]));
    for(const panel of panels(side))panel.inert=enabled&&!opened[side];
    if(focus&&opened[side])win.requestAnimationFrame(()=>win.requestAnimationFrame(()=>{
      if(!enabled||!opened[side])return;
      const first=panels(side).flatMap(panel=>Array.from(panel.querySelectorAll('a[href],button,input,select,textarea,[tabindex="0"]')))
        .find(el=>!el.disabled&&!el.closest('[hidden],.hidden')&&el.getClientRects().length);
      first?.focus({preventScroll:true});
    }));
  }
  function closeLater(side) {
    cancel(side);
    timers[side]=win.setTimeout(()=>{if(enabled&&!over[side]&&!focused(side))setOpen(side,false);},450);
  }
  const measureTop=()=>body.style.setProperty('--map-top-height',`${nodes.appTopBar.getBoundingClientRect().height}px`);
  function setEnabled(value,{restoreFocus=true}={}) {
    if(enabled===value)return;
    const center=map.getCenter(),zoom=map.getZoom(),current=++revision;
    enabled=value;body.classList.toggle('map-focus',enabled);
    nodes.mapFocusControls.hidden=!enabled;
    nodes.mapFocusToggle.setAttribute('aria-pressed',String(enabled));
    for(const side of ['top','side']){over[side]=false;setOpen(side,false);}
    if(enabled){measureTop();nodes.mapFocusHint.hidden=false;nodes.exitMapFocusBtn.focus({preventScroll:true});
      win.clearTimeout(hintTimer);hintTimer=win.setTimeout(()=>{nodes.mapFocusHint.hidden=true;},6000);
    }else{win.clearTimeout(hintTimer);for(const p of [...topPanels,nodes.appSidebar])p.inert=false;if(restoreFocus)nodes.mapFocusToggle.focus({preventScroll:true});}
    // Preserve the map view rather than fitting bounds or moving to a default location.
    win.requestAnimationFrame(()=>{if(current!==revision)return;map.invalidateSize({pan:false,debounceMoveend:true});map.setView(center,zoom,{animate:false});});
  }
  nodes.mapFocusToggle.addEventListener('click',()=>setEnabled(!enabled));
  nodes.exitMapFocusBtn.addEventListener('click',()=>setEnabled(false));
  for(const side of ['top','side']) {
    const edge=nodes[side==='top'?'mapTopEdge':'mapLeftEdge'];
    edge.addEventListener('pointerenter',event=>{if(enabled&&event.pointerType!=='touch'){over[side]=true;setOpen(side,true);}});
    edge.addEventListener('pointerleave',()=>{over[side]=false;closeLater(side);});
    handle(side).addEventListener('click',()=>setOpen(side,!opened[side],{focus:true}));
    handle(side).addEventListener('pointerenter',()=>{over[side]=true;cancel(side);});
    handle(side).addEventListener('pointerleave',()=>{over[side]=false;closeLater(side);});
    for(const panel of panels(side)) {
      panel.addEventListener('pointerenter',()=>{over[side]=true;cancel(side);});
      panel.addEventListener('pointerleave',()=>{over[side]=false;closeLater(side);});
      panel.addEventListener('focusin',()=>{if(enabled)setOpen(side,true);});
      panel.addEventListener('focusout',()=>closeLater(side));
    }
  }
  doc.addEventListener('keydown',event=>{
    if(!enabled||event.key!=='Escape'||event.target?.tagName==='SELECT')return;
    const modal=Array.from(doc.querySelectorAll('[role="dialog"]')).some(el=>!el.hidden&&!el.classList.contains('hidden'));
    if(modal)return;event.preventDefault();setEnabled(false);
  });
  doc.addEventListener('click',event=>{const nav=event.target.closest?.('[data-nav]');if(enabled&&nav&&nav.getAttribute('data-nav')!=='map')setEnabled(false,{restoreFocus:false});},true);
  win.addEventListener('resize',()=>{if(enabled){measureTop();map.invalidateSize({pan:false,debounceMoveend:true});}});
  // Header wraps when screen width or authenticated controls change.
  if(win.ResizeObserver){const observer=new win.ResizeObserver(()=>{if(enabled)measureTop();});observer.observe(nodes.appTopBar);}
  return {enter:()=>setEnabled(true),exit:()=>setEnabled(false),get enabled(){return enabled;},open:side=>setOpen(side,true),close:side=>setOpen(side,false)};
}
