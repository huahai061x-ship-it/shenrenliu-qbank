const fs=require('fs'),assert=require('assert/strict'),vm=require('vm'),C=require('../study-plan-core'),S=require('../cloud-sync-core');
const at=d=>Date.parse(d+'T09:00:00+08:00');let p=C.create({id:'plan_test00001',title:'测试',keys:['hos_2026:4','culture:1'],start:'2026-10-28',end:'2026-11-27',now:at('2026-10-28')});assert.equal(C.today(Date.parse('2026-10-28T16:00:00Z')),'2026-10-29');assert.throws(()=>C.ordinal('2026-02-30'));assert.throws(()=>C.create({...p,end:'2026-10-27'}));
const record=(x,id,rating,day='2026-10-28')=>C.record(x,{id,key:'hos_2026:4',rating,at:at(day)});let a=record(p,'attempt00001','again');assert(C.tasks(a,'2026-10-28').some(x=>x.key==='hos_2026:4'));a=record(a,'attempt00002','again');assert(!C.tasks(a,'2026-10-28').some(x=>x.key==='hos_2026:4'));assert(C.tasks(a,'2026-10-29').some(x=>x.key==='hos_2026:4'));assert.deepEqual(record(a,'attempt00002','again'),a);
let b=record(p,'attempt00003','remembered');assert.equal(C.states(b,'2026-10-28')['hos_2026:4'].due,'2026-10-29');b=record(b,'attempt00004','remembered','2026-10-29');assert.equal(C.states(b,'2026-10-29')['hos_2026:4'].due,'2026-10-31');b=record(b,'attempt00005','remembered','2026-10-29');assert.equal(C.states(b,'2026-10-29')['hos_2026:4'].stage,2);let merged=C.merge(a,b);assert.equal(Object.keys(merged.events).length,5);assert.deepEqual(C.merge(a,b),C.merge(b,a));assert.deepEqual(C.merge(merged,a),merged);assert(C.calendar(p,p.start).at(-1).items.length===2);assert(C.tasks(p,'2026-11-01').some(x=>x.key==='hos_2026:4'));
const rows=Object.values(S.values({learningPlans:{[merged.id]:merged}},[])).map(x=>({...x,rev:1}));assert.equal(rows.length,1);rows.forEach(S.validateRecord);assert.deepEqual(S.project({},[],rows).learningPlans[merged.id],merged);assert.equal(Object.keys(S.project({learningPlans:{[merged.id]:merged}},[],[{...rows[0],value:null,rev:2}]).learningPlans).length,0);
let storage={};const ctx={window:{STUDY_PLAN_CORE:C},TextEncoder,localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},Math};vm.createContext(ctx);vm.runInContext(fs.readFileSync('backup-core.js','utf8'),ctx);let envelope={format:'shenrenliu-workspace',version:1,includedBankIds:['hos_2026','culture'],data:{learningPlans:{[p.id]:merged}}};const B=ctx.window.BACKUP_CORE;assert.deepEqual(JSON.parse(JSON.stringify(B.decode(B.encode(envelope)).payload)),envelope);assert.throws(()=>B.validate({...envelope,includedBankIds:['hos_2026']}));let other=structuredClone(envelope);other.data.learningPlans[p.id]=a;assert.equal(Object.keys(B.merge(envelope,other).data.learningPlans[p.id].events).length,5);
const fortuneCode=fs.readFileSync('lulu-fortunes.js','utf8');
vm.runInContext(fortuneCode,ctx);
const F=ctx.window.LULU_FORTUNES;
assert.equal(F.count,192);
const first=Array.from({length:F.count},()=>F.draw());
assert.equal(new Set(first).size,F.count);
vm.runInContext(fortuneCode,ctx);
assert.notEqual(ctx.window.LULU_FORTUNES.draw(),first.at(-1));
const fortuneKey='shenrenliu_lulu_fortune_bag_v2';
storage[fortuneKey]=JSON.stringify({size:160,bag:[11,12],last:10});
vm.runInContext(fortuneCode,ctx);
const upgraded=new Set();
for(let i=0;i<34;i++){
  ctx.window.LULU_FORTUNES.draw();
  upgraded.add(JSON.parse(storage[fortuneKey]).last);
}
assert.deepEqual([...upgraded].sort((a,b)=>a-b),[11,12,...Array.from({length:32},(_,i)=>160+i)]);
console.log('PASS 北京日期、计划与备份校验、192签整轮不重复、旧签续抽及跨轮去重');

const newKeys=Array.from({length:400},(_,i)=>'demo_plan:'+(i+1));
const paced=C.create({id:'plan_paced0001',title:'两周',keys:newKeys,start:'2026-11-04',end:'2026-11-17',dailyNew:20,now:at('2026-11-04')});
assert.equal(C.suggestedNew(400,paced.start,paced.end),37);
assert.equal(C.calendar(paced,paced.start).length,14);
assert.equal(C.tasks(paced,'2026-11-08',at('2026-11-08')).length,20,'漏做不会一次堆积五天新题');
assert(C.calendar(paced,paced.start).every(row=>row.items.filter(item=>!item.introduced).length<=20));
let now=at('2026-11-06'),current=C.record(paced,{id:'wrong_today_01',key:newKeys[0],rating:'again',at:now});
const due=(time)=>C.tasks(current,C.today(time),time).map(q=>q.key);
assert.equal(due(now).length,19);assert(!due(now+599999).includes(newKeys[0]));assert.equal(due(now+600000)[0],newKeys[0]);
const tooSoon=C.record(current,{id:'early_after_forget',key:newKeys[0],rating:'remembered',at:now+100});assert.equal(C.states(tooSoon,'2026-11-06')[newKeys[0]].retryAt,now+600000);
current=C.record(current,{id:'wrong_today_02',key:newKeys[0],rating:'again',at:now+600000});assert(!due(now+1200000).includes(newKeys[0]));
assert.equal(due(now+C.DAY)[0],newKeys[0]);assert.equal(due(now+C.DAY).length,21);
current=C.record(current,{id:'prompted_day2',key:newKeys[0],rating:'assisted',at:now+C.DAY});assert.equal(C.states(current,'2026-11-07')[newKeys[0]].due,'2026-11-08');
const nearMidnight=Date.parse('2026-11-14T23:56:00+08:00');
current=C.record(paced,{id:'midnight_wrong',key:newKeys[1],rating:'again',at:nearMidnight});assert(!due(nearMidnight+5*60000).includes(newKeys[1]));assert.equal(due(nearMidnight+10*60000)[0],newKeys[1]);
let remembered=paced;
for(const [i,d] of ['2026-11-04','2026-11-05','2026-11-07','2026-11-11'].entries())remembered=C.record(remembered,{id:'recall_event_'+i,key:newKeys[3],rating:'remembered',at:at(d)});
assert.equal(C.states(remembered,'2026-11-11')[newKeys[3]].due,'2026-11-18','巩固日期可越过目标日，无强制全库期末堆叠');
remembered=C.record(remembered,{id:'early_event_04',key:newKeys[3],rating:'remembered',at:at('2026-11-12')});assert.equal(C.states(remembered,'2026-11-12')[newKeys[3]].due,'2026-11-18','提前回忆不推迟原复习日');
assert.equal(C.merge(paced,{...paced,dailyNew:10}),null);
assert.equal(B.decode(B.encode({...envelope,includedBankIds:['demo_plan'],data:{learningPlans:{[paced.id]:paced}}})).payload.data.learningPlans[paced.id].dailyNew,20);
const v4rows=Object.values(S.values({learningPlans:{[current.id]:current}},[])).map(x=>({...x,rev:1}));v4rows.forEach(S.validateRecord);assert.equal(S.project({},[],v4rows).learningPlans[current.id].dailyNew,20);
const mixed=C.orderedKeys([{bankId:'a',id:1,type:'single'},{bankId:'a',id:2,type:'single'},{bankId:'a',id:3,type:'judge'},{bankId:'b',id:1,type:'single'},{bankId:'b',id:2,type:'single'}]);assert.equal(new Set(mixed).size,5);assert.deepEqual(mixed.slice(0,2),['a:1','b:1']);
console.log('PASS 14天整库均衡题序、每日新题限额、漏学不堆积、忘后10分钟/跨零点再测、旧题优先、提示次日重测、跨目标日巩固、提前回忆不推迟、备份与云同步。');

const timeKeys=Array.from({length:460},(_,i)=>'forging:'+(i+1));
assert.deepEqual(C.estimateTime([null,{timedAttempts:4,totalMs:40000}]),{personal:false,secondsPerTask:45,attempts:4});
assert.deepEqual(C.estimateTime([{timedAttempts:3,totalMs:90000},{timedAttempts:2,totalMs:100000}]),{personal:true,secondsPerTask:53,attempts:5});
const timed=C.create({...paced,keys:timeKeys,dailyMinutes:15,secondsPerTask:45,dailyNew:20});
const forecast=C.schedule(timed,timed.start,true);
assert.equal(forecast.rows.length,14);
assert(forecast.firstPass>timed.end);
assert.equal(forecast.coveredAtEnd,forecast.rows.reduce((sum,r)=>sum+r.items.filter(s=>!s.introduced).length,0));
assert.equal(C.schedule({...timed,end:forecast.firstPass},timed.start).coveredAtEnd,460);
assert(forecast.rows.every(r=>r.items.length<=20));
const oneSlot={...timed,keys:timeKeys.slice(0,12),dailyNew:1,secondsPerTask:900};
const slow=C.schedule(oneSlot,oneSlot.start,true);
assert(slow.rows.some(r=>r.items.some(item=>item.introduced)));
assert(slow.firstPass>oneSlot.end);
let active=timed;
for(const row of forecast.rows){
  const left=()=>C.tasks(active,row.day,at(row.day));
  assert.deepEqual(left().map(s=>s.key),row.items.map(s=>s.key));
  for(const [i,item] of row.items.entries()){
    active=C.record(active,{id:'test_'+row.day+'_'+i,key:item.key,rating:'remembered',at:at(row.day)});
  }
  assert.equal(left().length,0);
}
assert.throws(()=>C.validate({...timed,secondsPerTask:0}));
assert.equal(C.merge(timed,{...timed,dailyMinutes:30,secondsPerTask:90}),null);
const storedTimed=B.decode(B.encode({...envelope,includedBankIds:['forging'],data:{learningPlans:{[active.id]:active}}})).payload.data.learningPlans[active.id];
assert.deepEqual(C.tasks(storedTimed,active.end),C.tasks(active,active.end));
console.log('PASS 每日时间预算覆盖全部所选原题、新学复习共用限额、测算日期、实际完成后扣减预算、个人速度及备用速度、备份保留时间安排。');

const excludeKeys=['demo_plan:1','demo_plan:2','demo_plan:3','demo_plan:4'];
const exclusionPlan=C.create({id:'plan_exclude001',title:'已掌握过滤',keys:excludeKeys,start:'2026-11-10',end:'2026-11-20',dailyNew:2,now:at('2026-11-10')});
const excludedKeys=excludeKeys.slice(0,2),exclusionBefore=JSON.stringify(exclusionPlan);
assert.deepEqual(C.tasks(exclusionPlan,'2026-11-13',at('2026-11-13'),excludedKeys).map(s=>s.key),excludeKeys.slice(2),'先排除已掌握，再分配可用新题额度');
assert.deepEqual(C.tasks(exclusionPlan,'2026-11-13',at('2026-11-13'),excludeKeys),[]);
assert.deepEqual(C.tasks(exclusionPlan,'2026-11-13',at('2026-11-13')).map(s=>s.key),excludedKeys,'取消排除即可重新纳入');
const excludedSchedule=C.schedule(exclusionPlan,'2026-11-13',true,excludedKeys);
assert(excludedSchedule.rows.every(r=>r.items.every(s=>!excludedKeys.includes(s.key))));
assert.equal(excludedSchedule.coveredAtEnd,2);assert(excludedSchedule.firstPass);
assert.equal(JSON.stringify(exclusionPlan),exclusionBefore,'过滤不改写计划或旧记录');
const excludedReview=C.record(exclusionPlan,{id:'exclude_review01',key:excludeKeys[0],rating:'again',at:at('2026-11-13')});
assert(!C.tasks(excludedReview,'2026-11-13',at('2026-11-13')+600000,excludedKeys).some(s=>s.key===excludeKeys[0]));
assert.equal(C.tasks(excludedReview,'2026-11-13',at('2026-11-13')+600000,excludedKeys).length,1,'已做的新题后来标掌握，仍计入今日新题用量');
assert(C.tasks(excludedReview,'2026-11-13',at('2026-11-13')+600000).some(s=>s.key===excludeKeys[0]));
console.log('PASS 已掌握排除、候选额度、取消排除恢复、日程一致、计划与回忆记录无损');
