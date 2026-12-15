// Exercise the browser transport against the shipped handler and an in-memory DB.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const C=require('../cloud-sync-core.js'),P=require('../cloud-sync-payload.js');
const {createService,cloudbaseRepository}=require('../cloud/build/sync/index.js');
const copy=value=>JSON.parse(JSON.stringify(value));
const tables=new Map(),calls=[];
let reads=0,writes=0,legacy=false,legacyBatches=false,alterReply,service;
function reset(){reads=writes=calls.length=0;}
const db={
  runTransaction:run=>run(db),
  collection(name){
    if(!tables.has(name))tables.set(name,new Map());
    const rows=tables.get(name);
    return {
      doc(key){return {
        get(){reads++;return {data:rows.has(key)?[copy(rows.get(key))]:[]};},
        set(value){writes++;rows.set(key,copy(value));}
      };},
      where({owner}){return {orderBy:()=>({limit:n=>({get:()=>({data:[...rows.values()].filter(row=>row.owner===owner).slice(0,n).map(copy)})})})};}
    };
  }
};
function restart(){service=createService(cloudbaseRepository({database:()=>db},'test'));}
const identity={uid:'sim-a',isAnonymous:false};
const app={
  auth:()=>({getSession:async()=>({data:{session:{user:identity}}})}),
  async callFunction({data}){
    assert(Buffer.byteLength(JSON.stringify(data))<=262144);
    const entry={data:copy(data)};calls.push(entry);
    if(legacyBatches&&(data.indices||data.chunks||[]).length>4)
      return {result:{ok:false,error:'每批最多传输4块'}};
    if(legacy&&(data.compact||data.blobUpdates))return {result:{ok:false,error:'同步请求无效'}};
    const result={ok:true,...await service(copy(data),identity)};
    if(legacy)delete result.inlinePush;
    if(legacy||legacyBatches&&data.action!=='pull')delete result.blockBatch;
    if(alterReply)alterReply(result);
    entry.result=copy(result);
    return {result};
  }
};
async function client(){
  const window={CLOUD_SYNC_CORE:C,CLOUD_SYNC_PAYLOAD:P,cloudbase:{init:()=>app}};
  vm.runInNewContext(fs.readFileSync('cloud-sync-cloudbase.js','utf8'),{window,document:{},setTimeout,clearTimeout});
  const adapter=await window.createQbankCloudbase({enabled:true,envId:'sim',functionName:'test-sync'});
  return (data,options)=>adapter.request(data,{...options,expectedUid:identity.uid});
}
const id='sim-460',key=C.entityKey('activity',id);
function progress(n){
  const items=Array.from({length:460},(_,i)=>({questionId:i+1,renderType:'single',optionOrder:['A','B','C','D'],
    visited:i<=n,answer:i<n?'A':null,checked:i<n,timeMs:i<n?5000:0,assisted:false,revealed:false,confidence:'',correct:i<n?true:null}));
  return {id,kind:'practice',scopeKey:'sim',time:n+1,snapshot:{version:1,time:n+1,current:n,session:{paperId:id,items}}};
}
function save(n,baseRev=n){
  return {action:'push',operations:[{key,field:'activity',value:progress(n),baseRev,id:'operation-'+n}]};
}
(async()=>{
  restart();
  const request=await client();
  const first=await request(save(0));
  const ref=P.encode(progress(0)).value;
  assert.equal(ref.parts,31);
  assert.equal(calls[0].data.action,'prepareBlob');
  assert.equal(calls.filter(c=>c.data.action==='putBlobs').length,2);
  assert.deepEqual(copy(first.results[0].record.value),progress(0));
  reset();
  const update=await request(save(1));
  assert.equal(calls.length,1);
  assert.equal(calls[0].data.blobUpdates[0].chunks.length,2);
  assert.equal(calls[0].result.results[0].acceptedRev,2);
  assert.equal(calls[0].result.results[0].record,undefined);
  assert.deepEqual(copy(update.results[0].record.value),progress(1));
  assert(reads<=6&&writes<=5);
  console.log('PASS 460 题热实例翻一题，2 个新分块，1 次云调用，'+reads+' 次模拟读取，'+writes+' 次模拟写入');
  const wire=copy(calls[0].data);
  const repeated=await request(save(1));
  assert.equal(repeated.results[0].record.rev,2);
  assert.equal(repeated.results[0].changed,false);
  const conflict=await request(save(2,0));
  assert.equal(conflict.results[0].status,'conflict');
  assert.deepEqual(copy(conflict.results[0].record.value),progress(1));
  wire.blobUpdates[0].chunks[0].content+='!';
  await assert.rejects(()=>service(wire,identity),/分块与清单不匹配/);
  alterReply=result=>{result.results[0].id='unrelated_update';};
  await assert.rejects(()=>request(save(1)),/确认无效/);
  alterReply=null;
  console.log('PASS 同一请求重发不重复计版，冲突回传完整原值，拒绝分块篡改和错配的简短确认');

  // Another account cannot reuse any private content or assume a prior handshake.
  const empty=await service({action:'prepareBlob',manifest:ref},{uid:'sim-b',isAnonymous:false});
  assert.equal(empty.missing.length,ref.parts);
  identity.uid='sim-b';reset();await request(save(0));
  assert.equal(calls[0].data.action,'prepareBlob');
  assert.equal(calls[0].result.missing.length,ref.parts);
  console.log('PASS 跨账户切换后内容和协商状态均隔离');

  restart();reset();
  await request(save(1));
  assert.equal(calls.length,1);assert(reads>=ref.parts&&reads<=ref.parts+5);
  console.log('PASS 冷启动时不信任本地提示，1 次云调用，'+reads+' 次模拟读取，'+writes+' 次模拟写入');
  const blocks=tables.get('qbank_sync_payload_v2'),digest=ref.chunkHashes[5];
  const blockId=[...blocks].find(([,v])=>v.owner===identity.uid&&v.digest===digest)[0];
  blocks.delete(blockId);
  restart();reset();
  const repaired=await request(save(2));
  assert.equal(calls[0].result.retryBlobs,true);
  assert.deepEqual(calls.map(c=>c.data.action),['push','prepareBlob','putBlobs','push']);
  assert(blocks.has(blockId));
  assert.equal(repaired.results[0].record.rev,3);
  assert.deepEqual(copy((await (await client())({action:'pull'})).records[0].value),progress(2));
  console.log('PASS 缺块时回退补齐后提交，另一个客户端完整恢复进度');

  legacy=true;reset();
  const rollback=await request(save(3));
  assert.equal(calls[0].data.compact,1);
  assert.equal(calls.at(-1).data.compact,undefined);
  assert.equal(rollback.results[0].record.rev,4);
  reset();await request(save(4));assert.equal(calls[0].data.action,'prepareBlob');
  legacy=false;const oldClient=await service({action:'pull'},identity);
  assert.equal(oldClient.records[0].rev,5);assert(P.manifest(oldClient.records[0].value));
  console.log('PASS 旧后端或版本回退自动采用原协议，旧客户端仍能读取新记录');
  reset();
  const reloaded=await client();
  const delta=await reloaded({action:'pull'},{localValue:()=>progress(3)});
  assert.deepEqual(copy(delta.records[0].value),progress(4));
  assert.equal(calls.length,2);
  assert.equal(calls[1].data.indices.length,2);
  legacyBatches=true;reset();
  const restored=await (await client())({action:'pull'});
  assert.deepEqual(copy(restored.records[0].value),progress(4));
  assert(calls[1].data.indices.length>4&&calls[2].data.indices.length===4);
  console.log('PASS 本机重载后只下载两个变更块，切换到旧服务时自动恢复四块批次');

  legacyBatches=false;
  const large=progress(5);
  for(const item of large.snapshot.session.items)item.stem='测试长题干'.repeat(60)+item.questionId;
  reset();
  await request({action:'push',operations:[{...save(5).operations[0],value:large}]});
  assert(calls.some(c=>c.data.chunks?.length>4));
  reset();
  const other=await (await client())({action:'pull'});
  assert(calls.some(c=>c.result.partial));
  assert(calls.every(c=>Buffer.byteLength(JSON.stringify(c.result))<=262144));
  assert.deepEqual(copy(other.records[0].value),large);
  console.log('PASS 较长中文答卷按实际字节缩小批次，分段接收并校验完整内容');
})().catch(e=>{console.error(e);process.exitCode=1;});
