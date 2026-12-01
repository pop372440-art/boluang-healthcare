export const transitions={assigned:['visited'],visited:['referred','follow_up'],referred:['follow_up'],follow_up:['visited','closed'],closed:[]};
export function transition(current,next,event){
 if(!transitions[current]?.includes(next))throw new Error('ลำดับงานไม่ถูกต้อง');
 if(!event?.actor||!event?.at||!Number.isFinite(Date.parse(event.at)))throw new Error('ต้องมีผู้ดำเนินการและเวลาจริง');
 if(!event.note?.trim())throw new Error('ต้องระบุผลดำเนินการ');
 if(next==='referred'&&!event.referralUnit?.trim())throw new Error('ต้องระบุหน่วยรับส่งต่อ');
 if(next==='closed'&&!event.closureReason?.trim())throw new Error('ต้องระบุผลติดตามและเหตุผลปิดงาน');
 return {...event,from:current,to:next};
}
export function careMetrics(cases){
 const completed=cases.filter(c=>c.status==='closed');
 const durations=completed.map(c=>(Date.parse(c.closed_at)-Date.parse(c.created_at))/3600000).filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);
 const n=durations.length;
 return {cases:cases.length,closed:completed.length,medianHours:n?(durations[Math.floor((n-1)/2)]+durations[Math.ceil((n-1)/2)])/2:null,
 reportedTravelSavings:cases.filter(c=>Number.isFinite(c.travel_savings)&&c.travel_savings>=0&&c.savings_method).reduce((sum,c)=>sum+c.travel_savings,0),
 savingsSamples:cases.filter(c=>Number.isFinite(c.travel_savings)&&c.travel_savings>=0&&c.savings_method).length};
}
