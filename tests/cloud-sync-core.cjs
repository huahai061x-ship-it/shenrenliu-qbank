const assert=require('assert/strict'),C=require('../cloud-sync-core.js');
for(const email of ['123@qq.com','my.name@163.com','a@126.com','a@yeah.net','a@sina.cn','a@sohu.com','a@foxmail.com'])assert.equal(C.email(email),email);
for(const email of ['a@qq.com.evil','a@gmail.com','a@outlook.com','a..b@qq.com','<script>@qq.com'])assert.throws(()=>C.email(email));assert.equal(C.email('  A@QQ.COM  '),'a@qq.com');
const q={id:4,bankId:'hos_2026',sourceQuestionId:4},k=C.key(q),op=(value,baseRev=0,id='operation_01')=>({id,key:k,field:'favorite',value,baseRev});let first=C.applyOperation(null,op(true));assert.equal(first.record.rev,1);assert.equal(C.applyOperation(first.record,op(true)).record.rev,1,'重试不增加版本');let removed=C.applyOperation(first.record,op(false,1,'operation_02')).record;assert.equal(C.applyOperation(removed,op(true)).status,'conflict','旧设备不能恢复已取消收藏');assert.equal(removed.value,false);
let acknowledged=C.acknowledge({[k+'/favorite']:op(false,0,'newer_op_02')},{},{},[{...first,id:'operation_01'}]);assert.equal(acknowledged.pending[k+'/favorite'].id,'newer_op_02');assert.equal(acknowledged.pending[k+'/favorite'].baseRev,1,'先前上传确认后，保留上传期间的新修改并更新其基础版本');
const local=C.values({favorites:[4],mastery:{4:'mastered'},wrong:{4:{count:2,wrongTotal:2}}},[q]);let plan=C.bootstrap(local,[{key:k,field:'favorite',value:false,rev:2}]);assert.equal(plan.conflicts.length,1);assert.equal(plan.upload.length,2);assert.equal(plan.download.length,0);const empty=C.values({},[q]);plan=C.bootstrap(empty,[{key:k,field:'favorite',value:true,rev:1}]);assert.equal(plan.conflicts.length,0);assert.equal(plan.download.length,1,'新设备空白不是删除操作');
let store={favorites:[4],mastery:{4:'mastered'},wrong:{4:{count:1}},history:[{score:88}],recentSessions:[{id:'paper'}],aggregateStats:{totalAnswers:10}};const next=C.project(store,[q],[{key:k,field:'favorite',value:false,rev:2},{key:k,field:'mastery',value:null,rev:3}]);assert.deepEqual(next.favorites,[]);assert(!next.mastery[4]);assert.deepEqual(next.history,store.history);assert.deepEqual(next.recentSessions,store.recentSessions);assert.deepEqual(next.aggregateStats,store.aggregateStats);
const pending=C.capture(C.values(store,[q]),C.values(next,[q]),{}, {},()=> 'operation_03');assert.equal(Object.keys(pending).length,2);assert.equal(pending[k+'/favorite'].value,false);assert.equal(pending[k+'/mastery'].value,null);
assert.throws(()=>C.validateOp({...op(true),key:'bad:1<script>'}));assert.throws(()=>C.validateValue('wrong',{count:-1}));assert.throws(()=>C.validateValue('wrong',JSON.parse('{"constructor":{"polluted":true}}')));assert.equal({}.polluted,undefined);
console.log('PASS 大陆邮箱精确域名、版本冲突保护、取消收藏墓碑、上传期间新修改、空设备迁入、三类字段投影及原成绩／进度保护');

const culture={id:9000000004,bankId:'sinotruk_culture_2025_official',sourceQuestionId:4};assert.notEqual(C.key(q),C.key(culture));const mixed=C.project({favorites:[q.id],history:[]},[q,culture],[{key:C.key(culture),field:'favorite',value:true,rev:1}]);assert.deepEqual(mixed.favorites,[q.id,culture.id]);
assert.deepEqual(C.capture({},C.values({},[q]),{}, {[k+'/favorite']:{key:k,field:'favorite',value:true,rev:5}},()=> 'new_bank_01'),{},'新出现的题库空白不是删除云端状态');
assert.equal(C.batch(new Array(80).fill(op(true))).length,50);const large={id:'large_record_01',key:k,field:'wrong',value:{count:1,note:'字'.repeat(50000)},baseRev:0};assert.equal(C.batch([large,large]).length,2,'大型中文记录使用分块清单，实际传输批次仍按UTF8字节限制');
console.log('PASS 同原题号跨库隔离、新增题库空白不误删云端及UTF8批次边界');

// A conflicting remote row is known, but its version has not been adopted.
// Compact storage omits full conflict bodies. Replaying the pending operation
// after restart must request a fresh conflict before any overwrite is possible.
for(const baseRev of [0,1]){
  const id=C.recordId(k,'reviewFlags'),values=n=>C.values(n?{reviewFlags:{4:n}}:{},[q]);
  const original=baseRev?{[id]:{...values(10)[id],rev:baseRev}}:{};
  const remote={...values(20)[id],rev:baseRev+1};
  const before=values(30);
  const firstEdit=C.capture(values(baseRev?10:0),before,{},original,()=> 'first_local');
  const incoming=C.applyOperation(remote,firstEdit[id]);
  const issue=C.acknowledge(firstEdit,original,{},[incoming]);
  assert(issue.conflicts[id]);
  for(const later of [40,0]){
    const current=values(later);
    const pending=C.capture(before,current,issue.pending,issue.records,()=> 'later_local');
    const saved=C.compactState({...issue,pending,baseline:current});
    const restart=C.restoreState(JSON.parse(JSON.stringify(saved)),current);
    const retained=restart.pending[id];
    assert.equal(retained.value,later||null);
    assert.equal(retained.baseRev,baseRev);
    const replay=C.applyOperation(remote,retained);
    assert.equal(replay.status,'conflict');
    assert.deepEqual(replay.record,remote);
    const retry=C.acknowledge(restart.pending,restart.records,restart.conflicts,[replay]);
    assert.deepEqual(retry.conflicts[id].local,retained);
    const local=C.resolve(retry,id,'local',()=> 'chosen_local').state.pending[id];
    assert.equal(local.baseRev,remote.rev);
    assert.equal(C.applyOperation(remote,local).record.value,later||null);
  }
}
console.log('PASS 未解决冲突后再编辑或删除，重启重试仍保护另一台设备的变更，明确选择本机才可覆盖');

{
  const id=C.recordId(k,'mastery'),values=v=>C.values({mastery:{4:v}},[q]);
  const row={...values('new')[id],rev:1},known={[id]:row};
  const sent=C.capture(values('new'),values('fuzzy'),{},known,()=> 'sending_local');
  const later=C.capture(values('fuzzy'),values('mastered'),sent,known,()=> 'newer_local');
  const accepted=C.applyOperation(row,sent[id]);
  const resumed=C.acknowledge(later,known,{},[accepted]);
  assert.equal(resumed.pending[id].id,'newer_local');
  assert.equal(resumed.pending[id].baseRev,2);
  assert.equal(C.applyOperation(accepted.record,resumed.pending[id]).record.value,'mastered');
  const conflict=C.applyOperation({...row,rev:2},sent[id]);
  const blocked=C.acknowledge(later,known,{},[conflict]);
  const newer=C.capture(values('mastered'),values(null),blocked.pending,blocked.records,()=> 'last_local');
  assert.equal(newer[id].baseRev,1);
  assert.equal(C.applyOperation(conflict.record,newer[id]).status,'conflict');
}
console.log('PASS 在途回执只在旧修改已确认时推进后续修改的基础版本');
