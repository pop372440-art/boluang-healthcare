import test from 'node:test';import assert from 'node:assert/strict';
import {transition,careMetrics} from '../lib/care-workflow.mjs';
const event={actor:'staff',at:'2026-12-01T08:00:00Z',note:'บันทึกจริง'};
test('cannot skip visit and follow-up to close a case',()=>{assert.throws(()=>transition('assigned','closed',event));assert.throws(()=>transition('closed','visited',event));assert.equal(transition('assigned','visited',event).to,'visited');});
test('referral and closure require evidence',()=>{assert.throws(()=>transition('visited','referred',event));assert.throws(()=>transition('follow_up','closed',event));assert.equal(transition('follow_up','closed',{...event,closureReason:'ติดตามแล้ว'}).to,'closed');});
test('no fabricated time or savings when evidence is missing',()=>{assert.equal(careMetrics([]).medianHours,null);assert.equal(careMetrics([{travel_savings:50}]).savingsSamples,0);assert.equal(careMetrics([{travel_savings:50,savings_method:'สัมภาษณ์ผู้ดูแล'}]).reportedTravelSavings,50);});
