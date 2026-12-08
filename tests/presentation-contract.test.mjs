import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
test('audited interface has unique ids, scoped staff controls and no credential editor',()=>{
 const ids=[...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 assert.match(html,/id="staffLoginLink"/);assert.match(html,/id="openAddCheckupBtn" data-access="write" hidden/);
 assert.doesNotMatch(html,/id="cfgSupabaseKeyInput"|id="cfgAppsScriptUrlInput"/);
});
test('restored controls remain bound to existing baseline element ids',()=>{
 const ids=new Set([...html.matchAll(/id="([^"]+)"/g)].map(m=>m[1]));
 const used=[...app.matchAll(/getElementById\('([^']+)'\)/g)].map(m=>m[1]);
 const dynamicIds=['adminLogoutBtn','adminPatientLocation','telehealthSyncStatus','kpiEvidenceNote'];
 for(const id of dynamicIds)assert.ok(app.includes(".id='"+id+"'"),`Dynamic control not created: ${id}`);
 for(const id of used)assert.ok(ids.has(id)||dynamicIds.includes(id)||id==='quickPushSupabaseBtn',`Missing original control: ${id}`);
});
test('original four visual dependencies and styles remain in place',()=>{for(const name of ['tailwindcss.com/3.4.17','leaflet@1.9.4','chart.js@4.4.1','<style>'])assert.ok(html.includes(name));assert.ok(!html.includes('/style.css'));});

test('the app only adds parcel points through its village-boundary filter',()=>{
 const app=readFileSync(new URL('../app.mjs',import.meta.url),'utf8');
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(app,/villageParcelRows\(parcelInventory,villageBoundaryData\)/);
 assert.doesNotMatch(app,/readLocalParcelRows/);
 assert.doesNotMatch(html,/satelliteParcelFile|satelliteLocalFile/);
 assert.match(app,/surveyedHomeRows\(patientsData\)/);
 assert.match(app,/homeOverlay\?\.setRows\(locationRows\)/);
});
