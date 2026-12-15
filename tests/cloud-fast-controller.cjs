const assert=require('node:assert/strict'),C=require('../cloud-sync-core.js'),{boot}=require('./cloud-sync-controller.cjs');
const original={id:'timing-one',kind:'exam',scopeKey:'hos_2026',time:1,snapshot:{paperId:'timing-one',ids:[1],current:0,answers:['A'],timeMs:[10],totalActiveMs:10}},later=structuredClone(original);later.time=2;later.snapshot.timeMs[0]=50;later.snapshot.totalActiveMs=50;const timing=C.mergeActivityTiming(original,later);assert.equal(timing.snapshot.timeMs[0],50);assert.equal(timing.snapshot.answers[0],'A');const differentAnswer=structuredClone(later);differentAnswer.snapshot.answers[0]='B';assert.equal(C.mergeActivityTiming(original,differentAnswer),null);const differentPosition=structuredClone(later);differentPosition.snapshot.current=1;assert.equal(C.mergeActivityTiming(original,differentPosition),null);
(async()=>{
 const device=await boot();
 const realNow=Date.now;
 let time=realNow();
 try{
   Date.now=()=>time;
   const poll=device.intervals[0],tick=()=>new Promise(resolve=>setImmediate(resolve));
   assert.equal(poll.intervalMs,3000);
   device.requests.length=0;
   time+=3000;poll();await tick();
   assert.equal(device.requests.filter(r=>r.action==='pull').length,1);
   time+=18000;poll();await tick();
   device.requests.length=0;
   for(let i=0;i<3;i++){time+=3000;poll();await tick();}
   assert.equal(device.requests.length,0,'首页空闲期间不反复读取');
   time+=3000;poll();await tick();
   assert.equal(device.requests.filter(r=>r.action==='pull').length,1);
 }finally{Date.now=realNow;}
 const a=await boot();a.requests.length=0;const applied=a.applied();for(let id=2;id<=161;id++){a.questions.push({id,bankId:'hos_2026',sourceQuestionId:id});a.store.mastery[id]='mastered';}await a.sync.sync();assert.equal(Object.keys(a.state().pending).length,0);assert.equal(a.requests.filter(x=>x.action==='push').length,4);assert.equal(a.requests.filter(x=>x.action==='pull').length,1);assert.equal(a.applied(),applied);assert(a.intervals[0].intervalMs<=15000);a.events.focus();assert([...a.timers.values()].some(t=>t.ms===0));console.log('PASS 160项变化连续4批上传只拉取1次，无变化不重复落地；首页短时快速检查后按空闲时间退避，回前台立即检查');
 const b=await boot({policy:'account'}),remote={key:'hos_2026:1',field:'mastery',value:'mastered',rev:1};b.rows.set(C.recordId(remote.key,remote.field),remote);b.store.mastery[1]='fuzzy';b.hooks.recovery=()=>{throw Error('恢复副本写入失败')};await b.sync.sync();assert.equal(b.store.mastery[1],'fuzzy');assert(b.sync.status().includes('写入失败'));assert(Object.keys(b.state().pending).length>0);delete b.hooks.recovery;await b.sync.sync();assert.equal(b.store.mastery[1],'mastered');assert.equal(Object.keys(b.state().conflicts).length,0);assert.equal(Object.keys(b.state().pending).length,0);assert.equal(b.checkpoints.get('shenrenliu_cloud_v1_unit-env_reader-a:account-merge').store.mastery[1],'fuzzy');console.log('PASS 自动模式保留差异副本后收敛账号版本；副本失败不覆盖、不丢待传记录，恢复后可重试');
})().catch(e=>{console.error(e);process.exitCode=1});
