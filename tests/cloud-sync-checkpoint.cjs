'use strict';
const assert=require('node:assert/strict');
const C=require('../cloud-sync-core.js');
const {cloudbaseRepository,createService}=require('../cloud/build/sync/index.js');
const {createTestDatabase}=require('./fixtures/cloud-document-db.cjs');
const {boot}=require('./cloud-sync-controller.cjs');
const a={uid:'reader-a',isAnonymous:false},b={uid:'reader-b',isAnonymous:false};
let serial=0;
const op=(key,value=true,baseRev=0,field='favorite')=>({key,value,baseRev,field,id:'operation-'+(++serial)});
const pull=(since,cursor)=>({action:'pull',plans:1,...(since?{since}:{}),...(cursor?{cursor}:{})});
const push=(...operations)=>({action:'push',operations});
function setup(){
  const db=createTestDatabase(),repo=cloudbaseRepository({database:()=>db},'test'),service=createService(repo);
  return {db,repo,send:(data,owner=a)=>service(data,owner)};
}
async function pages(){
  const {db,repo,send}=setup();
  for(let start=0;start<460;start+=50)
    await send(push(...Array.from({length:Math.min(50,460-start)},(_,i)=>op('sim:'+(start+i+1)))));
  db.reset();
  const first=await send(pull());
  let page=first,count=page.records.length;
  while(page.nextCursor){
    page=await send(pull(null,page.nextCursor));
    assert.equal(page.syncHead,undefined);
    count+=page.records.length;
  }
  assert.equal(count,460);
  assert.equal(db.cost.queries,5);
  db.reset();
  assert.deepEqual((await send(pull(first.syncHead))).records,[]);
  assert.deepEqual(db.cost,{reads:1,writes:0,queries:0,returned:0});
  const edit=push(op('sim:1',false,1)),written=await send(edit);
  assert.equal(written.syncBase,first.syncHead);
  const changed=await send(pull(first.syncHead));
  assert.equal(changed.delta,true);
  assert.equal(changed.records.length,1);
  assert.equal(changed.records[0].value,false);
  db.reset();
  assert.equal((await send(edit)).syncHead,changed.syncHead);
  assert.equal(db.cost.writes,0);
  assert.equal((await send(pull(first.syncHead),b)).records.length,0);
  assert.equal((await send(pull('1'.repeat(32)))).records.length,100);
  await assert.rejects(send(pull(first.syncHead,first.nextCursor)),/版本无效/);
  await assert.rejects(send(pull('bad')),/版本无效/);
  console.log('PASS 460 条记录首次 5 页，空查只读 1 条版本，兼容旧端写入、取消收藏、重试及账号隔离');

  const before=await send(pull());
  await send(push(op('aaa:1'))); // inserted behind the current cursor
  page=before;
  while(page.nextCursor)page=await send(pull(null,page.nextCursor));
  assert.equal((await send(pull(before.syncHead))).records[0].key,'aaa:1');
  db.failHead=true;
  const batch=push(op('aaa:2'),op('aaa:3'));
  const last=await send(pull());
  await assert.rejects(send(batch),/rollback/);
  db.failHead=false;
  const rolledBack=await send(pull());
  assert.equal(rolledBack.syncHead,last.syncHead);
  assert(!rolledBack.records.some(row=>row.key==='aaa:2'||row.key==='aaa:3'));
  const concurrent=await Promise.all(['fuzzy','mastered'].map(v=>send(push(op('aaa:1',v,0,'mastery')))));
  assert.deepEqual(concurrent.map(r=>r.results[0].status).sort(),['accepted','conflict']);
  let calls=0;
  const mixed=createService({...repo,async commit(...args){
    if(++calls===2)await send(push(op('aaa:4')));
    return repo.commit(...args);
  }});
  const start=(await send(pull())).syncHead;
  const res=await mixed(push(...Array.from({length:9},(_,i)=>op('bbb:'+(i+1)))),a);
  assert.equal(res.syncBase,undefined);
  assert.equal(res.syncHead,undefined);
  assert.equal((await send(pull(start))).records.length,10);
  const mark=(await send(pull())).syncHead;
  for(let i=0;i<33;i++)await send(push(op('ccc:1',i%2===0,i)));
  assert.equal((await send(pull(mark))).records.length,100);
  const large=(await send(pull())).syncHead;
  await send(push(...Array.from({length:25},(_,i)=>op('ddd:'+(i+1)))));
  assert.equal((await send(pull(large))).records.length,100);
  console.log('PASS 分页期间新增、同版本并发、批间插写、事务回滚、超出历史窗口和过大增量回退');

  const id='exam-draft',grade={paperId:id,ids:[4],score:80,count:1,time:2,mode:'模拟考试'};
  const draft={id,kind:'exam',scopeKey:'hos_2026',time:1,snapshot:{paperId:id,ids:[4],answers:['A'],current:0}};
  const result=await send(push(op(C.entityKey('paper',id),grade,0,'exam'),op(C.entityKey('activity',id),draft,0,'activity')));
  assert.equal(result.results[1].status,'conflict');
  assert.equal(result.results[1].record.value,null);
  console.log('PASS 同批已交卷的试卷不会被旧草稿恢复');
}
async function controller(){
  const {send}=setup(),key='hos_2026:1';
  await send(push(op(key)));
  let rollback=false,tamper=false;
  const device=await boot({request:async data=>{
    if(rollback&&data.since)throw Error('同步请求无效');
    const res=await send(data.action==='pull'?{...data,plans:1}:data);
    if(rollback)delete res.syncHead;
    if(tamper&&data.action==='push')res.results=[];
    return res;
  }});
  const original=Date.now;
  let now=original();
  Date.now=()=>now;
  const auto=async()=>{now+=180000;device.intervals[0]();await new Promise(r=>setImmediate(r));};
  try{
    const first=device.state().checkpoint;
    assert(first.token);
    await auto();
    assert.equal(device.requests.at(-1).since,first.token);
    await send(push(op(key,'fuzzy',0,'mastery')));
    device.hooks.rejectSave=true;
    await auto();
    assert.equal(device.state().checkpoint.token,first.token);
    assert.equal(device.store.mastery[1],undefined);
    device.hooks.rejectSave=false;
    await device.sync.sync();
    assert.equal(device.requests.at(-1).since,undefined);
    assert.equal(device.store.mastery[1],'fuzzy');
    await send(push(op(key,false,1)));
    device.store.mastery[1]='mastered';
    device.sync.changed();
    await auto();
    assert.equal(device.store.favorites.length,0);
    assert.equal(device.store.mastery[1],'mastered');
    await send(push(op('hos_2026:2')));
    await auto();
    assert.equal(device.store.favorites.length,0);
    device.questions.push({id:2,bankId:'hos_2026',sourceQuestionId:2});
    await auto();
    assert.equal(device.requests.at(-1).since,undefined);
    assert(device.store.favorites.includes(2));
    now+=13*3600000;
    await auto();
    assert.equal(device.requests.at(-1).since,undefined);
    rollback=true;
    await auto();
    assert(device.requests.at(-2).since);
    assert.equal(device.requests.at(-1).since,undefined);
    assert.equal(device.state().checkpoint,null);
    rollback=false;tamper=true;
    device.store.favorites=[1];
    await device.sync.sync();
    assert(Object.keys(device.state().pending).length);
    tamper=false;
    await device.sync.sync();
    assert.equal(Object.keys(device.state().pending).length,0);
  }finally{Date.now=original;}
  console.log('PASS 客户端仅在落盘后推进版本，并发不漏收，手动及到期全量核对，服务回退兼容，残缺确认重试');
}
pages().then(controller).catch(error=>{console.error(error);process.exitCode=1;});
