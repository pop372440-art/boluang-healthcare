import test from 'node:test';import assert from 'node:assert/strict';
import {toLegacyPatient,toRawPatient,escapeHtml,formatNumber,csvCell,safePhotoUrl} from '../lib/legacy-adapter.mjs';
test('legacy renderer consumes real data without invented measurements, age or positions',()=>{const p=toLegacyPatient({id:'x',full_name:'synthetic',latitude:18,longitude:98,visited_at:'2026-01-01T01:00:00Z'});assert.equal(p.temp,null);assert.equal(p.age,'—');assert.equal(p.bmi,null);assert.equal(p.risk,'UNKNOWN');assert.equal(p.svgX,null);assert.equal(p.sensorLogs.length,0);assert.equal(p.lastTime,'08:00:00');assert.equal(toRawPatient(p).bp_sys,null);});
test('legacy display quotes markup and spreadsheet formulas',()=>{assert.equal(escapeHtml('<script>'), '&lt;script&gt;');assert.equal(formatNumber(null,1),'—');assert.equal(formatNumber(36.5,1),'36.5');assert.equal(csvCell('=HYPERLINK("bad")'),'"\'=HYPERLINK(""bad"")"');assert.equal(safePhotoUrl('javascript:alert(1)'),'');});
test('sensor records map real timestamps and shared screening rules',()=>{const p=toLegacyPatient({id:'x',bp_sys:154,bp_dia:90,sensor_logs:[{bp_sys:154,visited_at:'2026-01-01T01:00:00Z'}]});assert.equal(p.risk,'RISK');assert.equal(p.sensorLogs[0].sys,154);assert.equal(p.sensorLogs[0].time,'08:00:00');assert.equal(p.sensorLogs[0].temp,'');});

test('capture groups match dashboard filters without classifying missing records as general',()=>{
 for(const [source,expected] of [['กลุ่มทั่วไป','ปกติ'],['ทั่วไป','ปกติ'],['ผู้ป่วยติดเตียง','ผู้ป่วยติดเตียง'],['ผู้พิการ','ผู้พิการ'],['กลุ่มเปราะบาง','กลุ่มเปราะบาง'],['รอตรวจสอบ','รอตรวจสอบ'],['','ไม่ระบุ']]){
  assert.equal(toLegacyPatient({id:'synthetic',target_group:source}).group,expected);
 }
});
