// Deterministic controller test. No browser account, network or real timers.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const C=require('../cloud-sync-core.js'),source=fs.readFileSync(require.resolve('../cloud-sync.js'),'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function device(){
  let now=1700000000000,seq=0,reads=0,inFlight=0,maxConcurrent=0;
  const events={},queue=new Map(),requests=[],hooks={},records=new Map(),storage=new Map();
  const store={favorites:[],mastery:{},seen:{},wrong:{},history:[],recentSessions:[]};
  const questions=Array.from({length:12},(_,i)=>({id:i+1,bankId:'hos_2026',sourceQuestionId:i+1}));
  const prefix='shenrenliu_cloud_v1_local_',head='a'.repeat(32);
  storage.set(prefix+'owner','one');
  storage.set(prefix+'one',JSON.stringify({version:1,scopeVersion:2,approved:true,policy:'manual',records:{},pending:{},conflicts:{},baseline:C.values(store,questions)}));
  const transport={
    currentUser:async()=>({uid:'one'}),signOut:async()=>{},
    async request(data){
      requests.push({at:now,...structuredClone(data)});
      maxConcurrent=Math.max(maxConcurrent,++inFlight);
      try{
        await hooks[data.action]?.();
        if(data.action==='pull')return {records:[],syncHead:head,delta:data.since===head};
        assert.equal(data.action,'push');
        const results=data.operations.map(op=>{
          const key=C.recordId(op.key,op.field),result=C.applyOperation(records.get(key),op);
          if(result.changed)records.set(key,result.record);
          return result;
        });
        return {results,syncBase:head,syncHead:head};
      }finally{inFlight--;}
    }
  };
  const timer=(fn,ms,period=0)=>{queue.set(++seq,{fn,at:now+ms,period});return seq;};
  const advance=async ms=>{
    const until=now+ms;
    await tick();
    for(;;){
      const [id,t]=[...queue].sort((a,b)=>a[1].at-b[1].at)[0]||[];
      if(!t||t.at>until)break;
      now=t.at;
      if(t.period)t.at+=t.period;else queue.delete(id);
      t.fn();await tick();
    }
    now=until;
  };
  const addEventListener=(key,fn)=>{events[key]=fn;},button={setAttribute(){}};
  const document={hidden:false,addEventListener,querySelector:q=>q==='#cloudAccountButton'?button:null};
  const window={addEventListener,CLOUD_SYNC_CORE:C,QBANK_CLOUD_CONFIG:{enabled:true,envId:'local'},createQbankCloudbase:async()=>transport};
  const navigator={onLine:true};
  vm.runInNewContext(source,{window,document,navigator,crypto:require('node:crypto').webcrypto,
    localStorage:{getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)},
    setTimeout:timer,clearTimeout:id=>queue.delete(id),setInterval:(fn,ms)=>timer(fn,ms,ms),Date:class extends Date{static now(){return now;}}
  });
  const sync=window.CLOUD_SYNC;
  await sync.attach({getStore(){reads++;return store;},questions:()=>questions,apply(next){Object.assign(store,next);return true;}});
  assert.deepEqual(requests.map(r=>r.action),['pull']);
  requests.length=0;
  const edit=index=>{store.seen[index+1]=now;sync.changed({paperId:'test',index});};
  return {events,document,navigator,sync,requests,hooks,store,edit,advance,reads:()=>reads,maxConcurrent:()=>maxConcurrent,
    pending:()=>Object.values(JSON.parse(storage.get(prefix+'one')).pending)};
}

(async()=>{
  const a=await device();a.sync.onView(false);
  const baseline=a.reads();
  for(let i=0;i<15;i++){a.edit(0);await a.advance(999);}
  assert.equal(a.requests.length,0);
  assert.equal(a.reads(),baseline,'连续保存不重复遍历题库');
  assert.equal(a.sync.status(),'有待同步变更');
  await a.advance(15);
  assert.equal(a.requests.length,1);
  assert.equal(a.requests[0].operations[0].value,a.store.seen[1]);
  for(let i=1;i<=4;i++){a.edit(i);await a.advance(100);}
  assert.equal(a.requests.length,1);
  a.edit(5);await a.advance(0);
  assert.equal(a.requests[1].operations.length,5);
  a.edit(6);a.store.favorites.push(7);a.sync.changed();await a.advance(250);
  assert.deepEqual(a.requests[2].operations.map(x=>x.field).sort(),['favorite','seen']);
  assert(a.requests.every(r=>r.action==='push'));
  console.log('PASS 作答按首次变化后 15 秒或 5 个不同题位合并，收藏提前发送，答题中不拉取');

  const b=await device();b.sync.onView(false);b.edit(0);
  b.document.hidden=true;b.events.visibilitychange();b.edit(1);b.events.pagehide();await b.advance(30000);
  assert.equal(b.requests.length,1);
  assert.equal(b.requests[0].operations.length,2);
  b.document.hidden=false;b.events.visibilitychange();b.events.focus();await b.advance(0);
  b.edit(2);for(let i=0;i<5;i++)b.sync.onView(true);
  await b.advance(0);
  assert.deepEqual(b.requests.map(r=>r.action),['push','push'],'版本一致无需额外空查');
  await b.advance(3000);
  assert.deepEqual(b.requests.map(r=>r.action),['push','push','pull']);
  assert(b.requests.at(-1).since);
  assert.equal(b.maxConcurrent(),1);
  console.log('PASS 切后台合并当题最后一次保存，回首页立即补传，重复渲染不重复拉取');

  const c=await device();c.sync.onView(false);
  c.navigator.onLine=false;c.edit(0);c.sync.onView(true);await c.advance(60000);
  assert.equal(c.requests.length,0);
  assert.equal(c.pending().length,1);
  assert.equal(c.sync.status(),'有待同步变更');
  c.navigator.onLine=true;c.events.online({type:'online'});c.events.focus();await c.advance(0);
  assert.deepEqual(c.requests.map(r=>r.action),['push']);
  assert.equal(c.pending().length,0);
  console.log('PASS 离线回首页保留待传状态，恢复联网后立即补传');

  const d=await device();d.sync.onView(false);
  d.hooks.push=()=>{throw Error('network timeout');};
  d.edit(0);await d.advance(15000);
  const id=d.pending()[0].id;
  await d.advance(5999);assert.equal(d.requests.length,1);
  await d.advance(12000);assert.equal(d.requests.length,2);
  delete d.hooks.push;
  await d.advance(1);assert.equal(d.requests.length,3);
  assert(d.requests.every(r=>r.operations[0].id===id));
  assert.equal(d.pending().length,0);
  console.log('PASS 作答中传输超时保留同一操作编号，失败按 6、12 秒递增重试');

  const retry=await device();retry.sync.onView(false);retry.edit(0);
  retry.hooks.push=()=>{
    retry.store.mastery[1]='mastered';retry.sync.changed();
    throw Error('network timeout');
  };
  await retry.advance(15500);
  assert.equal(retry.requests.length,1,'在途掌握状态的 250ms 定时器不能绕开退避');
  retry.document.hidden=true;retry.events.visibilitychange();retry.events.pagehide();
  await retry.advance(500);
  assert.equal(retry.requests.length,1);
  assert.equal(retry.pending().length,2,'后台期间仍将最新改动写入待传队列');
  retry.document.hidden=false;retry.events.visibilitychange();retry.events.focus();
  await retry.advance(4999);assert.equal(retry.requests.length,1);
  delete retry.hooks.push;
  await retry.advance(1);assert.equal(retry.requests.length,2);
  assert.equal(retry.pending().length,0);
  console.log('PASS 在途保存、后台和切回前台都遵守网络退避，不丢待传修改');

  for(const action of ['online','manual']){
    const reconnect=await device();
    reconnect.sync.onView(false);reconnect.edit(0);
    reconnect.hooks.push=()=>{throw Error('network timeout');};
    await reconnect.advance(15000);
    delete reconnect.hooks.push;
    if(action==='online')reconnect.events.online();else await reconnect.sync.sync();
    await reconnect.advance(0);
    assert.equal(reconnect.requests.length,2);
    assert.equal(reconnect.pending().length,0);
    await reconnect.advance(10000);assert.equal(reconnect.requests.length,2);
  }
  const signedOut=await device();signedOut.sync.onView(false);signedOut.edit(0);
  await signedOut.sync.logout();await signedOut.advance(20000);
  assert.equal(signedOut.requests.length,0);
  assert.equal(signedOut.pending().length,1);
  console.log('PASS 重联网和手动同步可立即重试，退出时保留队列并停止发送');

  const fast=await device();
  fast.store.mastery[1]='fuzzy';fast.sync.changed();
  fast.hooks.push=()=>{delete fast.hooks.push;fast.store.mastery[1]='mastered';fast.sync.changed();};
  await fast.advance(1000);
  assert.deepEqual(fast.requests.map(r=>r.action),['push','push']);
  assert.equal(fast.requests[1].operations[0].value,'mastered');
  assert.equal(fast.requests[1].operations[0].baseRev,1);
  assert.equal(fast.pending().length,0);
  console.log('PASS 在途优先变更紧随上一版本发出，避免重复空拉取');

  const e=await device(),before=e.reads();await e.advance(3600000);
  assert(e.requests.length>30&&e.requests.length<45);
  assert(e.requests.every(r=>r.action==='pull'&&r.since));
  assert.equal(e.reads(),before,'无变更空闲轮询跳过整库比较');
  console.log('PASS 首页连续空闲 1 小时共 '+e.requests.length+' 次检查，无重复全量读取');
  let release;
  e.hooks.pull=()=>new Promise(resolve=>{release=resolve;});
  e.events.focus();e.events.pageshow();await e.advance(0);
  const count=e.requests.length;
  assert(e.requests.at(-1).since);
  const manual=e.sync.sync();delete e.hooks.pull;release();await manual;
  assert.equal(e.requests.length,count+1);
  assert.equal(e.requests.at(-1).since,undefined);
  assert.equal(e.maxConcurrent(),1);
  console.log('PASS 前台事件合并，手动同步等待已有请求后强制全量核对');
})().catch(error=>{console.error(error);process.exitCode=1;});
