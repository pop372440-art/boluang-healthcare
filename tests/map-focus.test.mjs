import test from 'node:test';import assert from 'node:assert/strict';
import {mountMapFocus} from '../lib/map-focus.mjs';
function fixture(){
 const ids=['mapFocusToggle','mapFocusControls','appTopBar','appSidebar','mapContextControls','mapTopEdge','mapLeftEdge','mapTopMenuBtn','mapSideMenuBtn','exitMapFocusBtn','mapFocusHint'];
 let doc;const make=()=>{const classes=new Set(),handlers={},attrs={};return {hidden:false,inert:false,handlers,attrs,style:{setProperty(){}},classList:{contains:c=>classes.has(c),toggle(c,v){v?classes.add(c):classes.delete(c);}},setAttribute(k,v){attrs[k]=v;},getAttribute:k=>attrs[k],addEventListener(k,f){(handlers[k]??=[]).push(f);},emit(k,e={}){for(const f of handlers[k]||[])f(e);},contains(el){return el===this||el?.parent===this;},querySelectorAll:()=>[],getBoundingClientRect:()=>({height:80}),focus(){doc.activeElement=this;}};};
 const nodes=Object.fromEntries(ids.map(id=>[id,make()]));doc={...make(),body:make(),activeElement:null,getElementById:id=>nodes[id],querySelectorAll:()=>[]};
 let time=0,next=0;const timers=new Map(),frames=[];const win={...make(),setTimeout(f,delay){const id=++next;timers.set(id,{f,at:time+delay});return id;},clearTimeout:id=>timers.delete(id),requestAnimationFrame:f=>frames.push(f)};
 const calls=[],center={lat:18.1,lng:98.3};const map={getCenter:()=>center,getZoom:()=>13,invalidateSize:o=>calls.push(['size',o]),setView:(c,z,o)=>calls.push(['view',c,z,o])};
 const ui=mountMapFocus({doc,win,map});return {nodes,doc,win,calls,ui,flush(){while(frames.length)frames.shift()();},advance(ms){time+=ms;for(const [id,t]of [...timers])if(t.at<=time){timers.delete(id);t.f();}}};
}
test('focus mode is opt-in, expands without changing map center or zoom, and restores menus',()=>{
 const f=fixture();assert.equal(f.ui.enabled,false);f.ui.enter();f.flush();assert.equal(f.doc.body.classList.contains('map-focus'),true);assert.equal(f.nodes.mapFocusControls.hidden,false);assert.equal(f.nodes.appSidebar.inert,true);assert.equal(f.nodes.appTopBar.inert,true);assert.deepEqual(f.calls[1],['view',{lat:18.1,lng:98.3},13,{animate:false}]);
 f.ui.exit();f.flush();assert.equal(f.nodes.mapFocusControls.hidden,true);for(const id of ['appTopBar','appSidebar','mapContextControls'])assert.equal(f.nodes[id].inert,false);assert.equal(f.doc.activeElement,f.nodes.mapFocusToggle);
});
test('mouse edge reveal auto-hides after leaving but permits crossing into the panel',()=>{
 const f=fixture();f.ui.enter();f.nodes.mapLeftEdge.emit('pointerenter',{pointerType:'mouse'});assert.equal(f.nodes.appSidebar.inert,false);f.nodes.mapLeftEdge.emit('pointerleave');f.advance(200);f.nodes.appSidebar.emit('pointerenter');f.advance(500);assert.equal(f.nodes.appSidebar.inert,false);f.nodes.appSidebar.emit('pointerleave');f.advance(500);assert.equal(f.nodes.appSidebar.inert,true);
});
test('typing and keyboard focus keep a panel open; blur permits automatic closing',()=>{
 const f=fixture();f.ui.enter();f.ui.open('top');f.doc.activeElement={parent:f.nodes.mapContextControls};f.nodes.mapContextControls.emit('pointerleave');f.advance(500);assert.equal(f.nodes.appTopBar.inert,false);f.doc.activeElement=f.nodes.exitMapFocusBtn;f.nodes.mapContextControls.emit('focusout');f.advance(500);assert.equal(f.nodes.appTopBar.inert,true);
});
test('touch uses explicit menu buttons instead of hover, with matching expanded states',()=>{
 const f=fixture();f.ui.enter();f.nodes.mapTopEdge.emit('pointerenter',{pointerType:'touch'});assert.equal(f.nodes.appTopBar.inert,true);f.nodes.mapTopMenuBtn.emit('click');assert.equal(f.nodes.appTopBar.inert,false);assert.equal(f.nodes.mapTopMenuBtn.attrs['aria-expanded'],'true');f.nodes.mapTopMenuBtn.emit('click');assert.equal(f.nodes.mapTopMenuBtn.attrs['aria-expanded'],'false');
});
test('Escape and navigation leave focus mode; Escape is reserved for an open dialog or select',()=>{
 const f=fixture();f.ui.enter();f.doc.emit('keydown',{key:'Escape',target:{tagName:'SELECT'}});assert.equal(f.ui.enabled,true);f.doc.querySelectorAll=()=>[{hidden:false,classList:{contains:()=>false}}];f.doc.emit('keydown',{key:'Escape'});assert.equal(f.ui.enabled,true);f.doc.querySelectorAll=()=>[];let prevented=false;f.doc.emit('keydown',{key:'Escape',preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(f.ui.enabled,false);
 f.ui.enter();f.doc.emit('click',{target:{closest:()=>({getAttribute:()=> 'summary'})}});assert.equal(f.ui.enabled,false);
});
test('rapid mode changes ignore stale layout callbacks and clear pending drawer timers',()=>{
 const f=fixture();f.ui.enter();f.nodes.mapLeftEdge.emit('pointerenter',{pointerType:'mouse'});f.nodes.mapLeftEdge.emit('pointerleave');f.ui.exit();f.flush();f.advance(8000);assert.equal(f.calls.filter(c=>c[0]==='view').length,1);assert.equal(f.doc.body.classList.contains('map-side-open'),false);assert.equal(f.nodes.appSidebar.inert,false);
});
