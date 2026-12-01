export function householdRounds(csv) {
 const fields=['village_moo','village_name','household_count','as_of_date','source'];
 const parse=line=>{const cells=[];const re=/(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/gy;let i=0;do{re.lastIndex=i;const m=re.exec(line);if(!m)throw Error('รูปแบบ CSV ไม่ถูกต้อง');cells.push((m[1]?.replace(/""/g,'"')??m[2]).trim());i=re.lastIndex;if(!m[3])break;}while(i<=line.length);return cells;};
 const lines=csv.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(parse(lines.shift()).join(',')!==fields.join(','))throw Error('หัวตารางไม่ตรงกับแม่แบบ household_totals');
 const rounds=new Map();
 for(const line of lines.filter(line=>line.trim())){
  const cells=parse(line),[moo,name,count,date,source]=cells;
  if(cells.length!==5||!/^([1-9]|1[0-3])$/.test(moo)||!name||!/^\d+$/.test(count)||!Number.isSafeInteger(Number(count))||!source||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)throw Error('ตรวจเลขหมู่ จำนวนครัวเรือน วันที่ ค.ศ. และแหล่งข้อมูล');
  if(!rounds.has(date))rounds.set(date,new Map());
  if(rounds.get(date).has(Number(moo)))throw Error('เลขหมู่ซ้ำในรอบ '+date);
  rounds.get(date).set(Number(moo),{name,count:Number(count),source});
 }
 return rounds;
}

export function parseHouseholds(values){
 const clean=v=>String(v??'').replace(/\s+/g,'');
 const headings=['หมู่ที่','หมู่บ้าน','จำนวนครัวเรือน(หลัง)','ชาย(คน)','หญิง(คน)'];
 if(!Array.isArray(values)||values.length>200||!headings.every((v,i)=>clean(values[0]?.[i])===v))throw Error('Invalid headers');
 const result=new Map();
 const whole=v=>{const t=clean(v);const n=Number(t.replace(/,/g,''));if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(t)||!Number.isSafeInteger(n))throw Error('Invalid count');return n;};
 for(const [id,name,count,men,women] of values.slice(1)){
  const key=clean(id);if(!/^([1-9]|1[0-3])$/.test(key))continue;
  const moo=Number(key);if(result.has(moo)||!name?.trim())throw Error('Invalid village');
  result.set(moo,{moo,name:name.trim(),count:whole(count),men:whole(men),women:whole(women),source:'Google Sheets · household_totals'});
 }
 return [...result.values()];
}
