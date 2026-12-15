'use strict';
const crypto=require('node:crypto'),Core=require('./cloud-sync-core.js'),Payload=require('./cloud-sync-payload.js');
function storageNames(scope=process.env.QBANK_SYNC_SCOPE||'test'){
  if(scope==='test')return {collection:'qbank_sync_v1',blobs:'qbank_sync_payload_v2'};
  if(scope==='production')return {collection:'qbank_prod_v1',blobs:'qbank_prod_payload_v2'};
  throw Error('同步存储环境配置无效');
}
// Only a successful echo of the submitted value may omit its body. Conflicts
// (including the submitted-exam guard) must carry the actual authoritative row.
function compactResults(results,operations){
  for(const [i,r] of results.entries()){
    const op=operations[i],row=r.record;
    if(r.status==='accepted'&&r.id===op.id&&row?.key===op.key&&row.field===op.field&&Core.same(row.value,op.value)){
      results[i]={status:r.status,id:r.id,changed:r.changed,key:row.key,field:row.field,acceptedRev:row.rev};
    }
  }
}
function inlineUpdates(request){
  const updates=new Map();
  if(request.blobUpdates===undefined)return updates;
  if(!Array.isArray(request.blobUpdates)||request.blobUpdates.length>request.operations.length)throw Error('进度分块批次无效');
  for(const update of request.blobUpdates){
    const {operation,chunks}=update||{},ref=request.operations[operation]?.value;
    if(!Number.isSafeInteger(operation)||updates.has(operation)||!Payload.manifest(ref)||!Payload.validateManifest(ref).chunkHashes||
      !Array.isArray(chunks)||chunks.length>4||Object.keys(update).some(k=>!['operation','chunks'].includes(k)))throw Error('进度分块批次无效');
    const seen=new Set();
    for(const part of chunks){
      const {index,content}=part||{};
      if(!Number.isSafeInteger(index)||index<0||index>=ref.parts||seen.has(index)||typeof content!=='string'||
        Buffer.byteLength(content)>48000||Object.keys(part).some(k=>!['index','content'].includes(k))||
        Payload.hash(content)!==ref.chunkHashes[index])throw Error('同步分块与清单不匹配');
      seen.add(index);
    }
    updates.set(operation,chunks);
  }
  return updates;
}
// A checkpoint covers only commits observed by this client. Keep a bounded trail
// of identifiers, never answers or snapshots. Missing/expired history => full pull.
const EMPTY_HEAD='0'.repeat(32);
const validHead=token=>typeof token==='string'&&/^[a-f0-9]{32}$/.test(token);
function advance(head,ids){
  const trail=[...head.trail,{base:head.token,ids}];
  let count=0;
  for(let i=trail.length-1;i>=0;i--){
    count+=trail[i].ids.length;
    if(count>96||trail.length-i>32){trail.splice(0,i+1);break;}
  }
  return {token:crypto.randomBytes(16).toString('hex'),trail};
}
function changesSince(head,since){
  if(since===head.token)return [];
  const first=head.trail.findIndex(entry=>entry.base===since);
  if(first<0)return null;
  const ids=[...new Set(head.trail.slice(first).flatMap(entry=>entry.ids))];
  return ids.length<=24?ids:null;
}
function createService(repo){
  return async function(request,identity){
    if(typeof identity?.uid!=='string'||!identity.uid||identity.uid.length>128||identity.isAnonymous!==false)throw Error('请先通过邮箱验证码登录');
    const actions={createFeedback:['action','id','value'],listFeedback:['action','cursor'],feedbackDetail:['action','id'],prepareBlob:['action','manifest'],pull:['action','cursor','plans','since'],push:['action','operations','blobUpdates','compact'],putBlob:['action','hash','index','total','content'],getBlob:['action','hash','index','total'],putBlobs:['action','hash','total','chunks'],getBlobs:['action','hash','total','indices']};
    if(!request||!actions[request.action]||Object.keys(request).some(k=>!actions[request.action].includes(k)))throw Error('同步请求无效');
    if(Buffer.byteLength(JSON.stringify(request))>262144)throw Error('同步批次过大');
    const owner=identity.uid,response=data=>({schemaVersion:1,protocolVersion:2,inlinePush:1,blockBatch:16,...data});
    if(['createFeedback','listFeedback','feedbackDetail'].includes(request.action))return response(await require('./feedback.js').service(repo,request,owner));
    if(request.action==='prepareBlob'){const ref=Payload.validateManifest(request.manifest);if(!ref.chunkHashes)throw Error('分块清单缺少内容索引');return response({missing:await repo.prepareBlob(owner,ref)});}
    if(['putBlobs','getBlobs'].includes(request.action)){
      if(!/^[a-f0-9]{64}$/.test(request.hash)||!Number.isSafeInteger(request.total)||request.total<1||request.total>2000)throw Error('同步分块清单无效');
      const parts=request.action==='putBlobs'?request.chunks:request.indices;
      if(!Array.isArray(parts)||!parts.length||parts.length>16)throw Error('每批最多传输16块');
      const indices=parts.map(p=>request.action==='putBlobs'?p?.index:p);
      if(new Set(indices).size!==indices.length||indices.some(i=>!Number.isSafeInteger(i)||i<0||i>=request.total))throw Error('同步分块位置无效');
      if(request.action==='putBlobs'){
        for(const part of parts){
          if(typeof part.content!=='string'||Buffer.byteLength(part.content)>48000||
            Object.keys(part).some(k=>!['index','content'].includes(k)))throw Error('同步分块无效');
        }
        for(let i=0;i<parts.length;i+=4){
          await Promise.all(parts.slice(i,i+4).map(part=>repo.putBlob(owner,request.hash,part.index,request.total,part.content)));
        }
        return response({stored:true});
      }
      // Keep the original <=4 response contract. New clients can request a larger
      // batch and consume a bounded prefix if the encoded response would be large.
      const chunks=[];
      let bytes=0;
      for(let i=0;i<indices.length;i+=4){
        const group=await Promise.all(indices.slice(i,i+4).map(async index=>({
          index,content:await repo.getBlob(owner,request.hash,index,request.total)
        })));
        for(const part of group){
          if(typeof part.content!=='string')throw Error('学习进度尚未上传完整，请稍后重试');
          bytes+=Buffer.byteLength(JSON.stringify(part))+1;
          if(indices.length>4&&bytes>240000)return response({chunks,partial:true});
          chunks.push(part);
        }
      }
      return response({chunks});
    }
    if(['putBlob','getBlob'].includes(request.action)){
      if(!/^[a-f0-9]{64}$/.test(request.hash)||!Number.isSafeInteger(request.total)||request.total<1||request.total>2000||!Number.isSafeInteger(request.index)||request.index<0||request.index>=request.total)throw Error('同步分块位置无效');
      if(request.action==='putBlob'){
        if(typeof request.content!=='string'||Buffer.byteLength(request.content)>48000)throw Error('同步分块过大');
        await repo.putBlob(owner,request.hash,request.index,request.total,request.content);return response({stored:true});
      }
      const content=await repo.getBlob(owner,request.hash,request.index,request.total);if(typeof content!=='string')throw Error('学习进度尚未上传完整，请稍后重试');return response({content});
    }
    if(request.action==='pull'){
      const cursor=request.cursor||'';if(typeof cursor!=='string'||cursor.length>120)throw Error('分页位置无效');
      if(request.plans!==undefined&&request.plans!==1)throw Error('学习计划版本无效');
      if(request.since!==undefined&&(cursor||request.plans!==1||!validHead(request.since)))throw Error('同步版本无效');
      // Read the high-water mark BEFORE the first page. Changes during paging
      // are eligible for the next pull even if they sort before the cursor.
      let stamp={};
      if(!cursor&&request.plans===1&&repo.readHead){
        const head=await repo.readHead(owner);
        stamp={syncHead:head.token};
        if(request.since){
          const ids=changesSince(head,request.since);
          if(ids){
            const records=ids.length?await repo.readChanges(owner,ids):[];
            if(records&&Buffer.byteLength(JSON.stringify(records))<=240000){
              records.forEach(Core.validateRecord);
              return response({...stamp,delta:true,records,nextCursor:null});
            }
          }
        }
      }
      const source=await repo.list(owner,cursor,100),rows=[];let bytes=0,scanned=0,last=cursor;
      for(const row of source){Core.validateRecord(row);if(row.field==='learningPlan'&&request.plans!==1){scanned++;last=Core.recordId(row.key,row.field);continue;}const size=Buffer.byteLength(JSON.stringify(row))+1;if(rows.length&&bytes+size>240000)break;if(size>240000)throw Error('单条旧记录过大，请先迁移到分块格式');rows.push(row);bytes+=size;scanned++;last=Core.recordId(row.key,row.field);}
      const more=scanned<source.length||source.length===100;return response({...stamp,records:rows,nextCursor:more&&scanned?last:null});
    }
    if(!Array.isArray(request.operations)||request.operations.length>50)throw Error('每次最多同步50条变更');
    if(request.compact!==undefined&&request.compact!==1)throw Error('同步响应版本无效');
    if(new Set(request.operations.map(op=>op?.id)).size!==request.operations.length)throw Error('同步操作编号重复');
    const logicalValues=new Map(),updates=inlineUpdates(request);
    for(const [operation,op] of request.operations.entries()){
      Core.validateOp(op);logicalValues.set(op.id,op.value);
      if(Payload.manifest(op.value)){
        const ref=Payload.validateManifest(op.value),chunks=[];
        if(updates.has(operation)){
          // The client cache is a hint only. Materialize and validate every block
          // before the first record transaction, even after a cold start.
          await repo.prepareBlob(owner,ref,{registerOnly:true});
          for(const part of updates.get(operation))await repo.putBlob(owner,ref.hash,part.index,ref.parts,part.content);
        }
        for(let i=0;i<ref.parts;i+=8)chunks.push(...await Promise.all(Array.from({length:Math.min(8,ref.parts-i)},(_,n)=>repo.getBlob(owner,ref.hash,i+n,ref.parts))));
        if(updates.has(operation)&&chunks.some(c=>c==null))return response({retryBlobs:true});
        const value=Payload.decode(ref,chunks);Core.validateOp({...op,value});logicalValues.set(op.id,value);
      }
    }
    const jobs=request.operations.map(op=>{
      const id=Core.recordId(op.key,op.field),value=logicalValues.get(op.id);
      const guardId=op.field==='activity'&&value?.kind==='exam'?Core.recordId(Core.entityKey('paper',value.id),'exam'):null;
      return {id,guardId,update(current,completed){
        if(guardId&&completed?.value!=null){
          const result=Core.applyOperation(current,{...op,value:null,baseRev:current?.rev||0});
          return {...result,status:'conflict',reason:'此试卷已交卷，未完成进度不会覆盖成绩；可以保留为独立副本'};
        }
        return Core.applyOperation(current,op);
      }};
    });
    const results=[];
    let syncBase,syncHead;
    if(repo.commit){
      // Share one checkpoint write across a small group. If another device
      // interleaved commits, the sender must still pull its changes.
      for(let i=0;i<jobs.length;i+=8){
        const batch=await repo.commit(owner,jobs.slice(i,i+8));
        if(!i)syncBase=batch.base;
        else if(syncHead!==batch.base)syncBase=undefined;
        syncHead=batch.token;
        results.push(...batch.results);
      }
    }else{
      for(const job of jobs)results.push(await repo.transaction(owner,job.id,job.update,job.guardId));
    }
    if(request.compact===1)compactResults(results,request.operations);
    return response({results,...(syncBase?{syncBase,syncHead}:{})});
  };
}
function cloudbaseRepository(app,scope){
  const {collection:COLLECTION,blobs:BLOBS}=storageNames(scope);
  const db=app.database(),hash=(owner,id)=>crypto.createHash('sha256').update(owner+'\0'+id).digest('hex'),one=result=>Array.isArray(result.data)?result.data[0]:result.data,manifests=new Map();
  const chunkId=(owner,digest)=>hash(owner,'chunk:'+digest),manifestId=(owner,digest)=>hash(owner,'manifest:'+digest);
  // Parallel part reads after a cold start share the same manifest lookup.
  const loading=new Map();
  async function manifest(owner,digest){
    const key=owner+'|'+digest;
    if(manifests.has(key))return manifests.get(key);
    if(loading.has(key))return loading.get(key);
    const read=(async()=>{
      const stored=one(await db.collection(BLOBS).doc(manifestId(owner,digest)).get());
      if(!stored)return null;
      if(stored.owner!==owner||stored.manifest?.hash!==digest)throw Error('分块清单所属账号无效');
      if(manifests.size>=64)manifests.delete(manifests.keys().next().value);
      manifests.set(key,stored.manifest);
      return stored.manifest;
    })();
    loading.set(key,read);
    try{return await read;}finally{loading.delete(key);}
  }
  // Content-addressed blocks are immutable. Never cache absence, a caller's
  // uncommitted value, or a bare hash shared between different accounts.
  const verified=new Map(),maxBytes=8*1024*1024;
  let verifiedBytes=0;
  function forget(id){verifiedBytes-=verified.get(id).size;verified.delete(id);}
  function remember(id,content){
    const size=Buffer.byteLength(content);
    if(verified.has(id))forget(id);
    while(verified.size>=1024||verifiedBytes+size>maxBytes)forget(verified.keys().next().value);
    verified.set(id,{content,size,until:Date.now()+120000});verifiedBytes+=size;
  }
  function cached(id){
    const entry=verified.get(id);
    if(!entry)return;
    if(entry.until<=Date.now()){forget(id);return;}
    verified.delete(id);verified.set(id,entry);
    return entry.content;
  }
  async function chunk(owner,digest){
    const id=chunkId(owner,digest),hit=cached(id);
    if(hit!==undefined)return hit;
    const stored=one(await db.collection(BLOBS).doc(id).get());
    if(!stored)return null;
    if(stored.owner!==owner||stored.digest!==digest)throw Error('同步分块所属账号无效');
    if(typeof stored.content!=='string'||Buffer.byteLength(stored.content)>48000||
      crypto.createHash('sha256').update(stored.content).digest('hex')!==digest)throw Error('学习记录分块校验失败');
    remember(id,stored.content);
    return stored.content;
  }
  const headId=owner=>hash(owner,'sync-head:v1');
  async function readHead(owner,source=db){
    const stored=one(await source.collection(BLOBS).doc(headId(owner)).get());
    if(!stored)return {token:EMPTY_HEAD,trail:[]};
    if(stored.owner!==owner||!validHead(stored.token)||!Array.isArray(stored.trail))throw Error('同步版本记录无效');
    return stored;
  }
  async function readChanges(owner,ids){
    const records=[];
    for(let start=0;start<ids.length;start+=6){
      const group=ids.slice(start,start+6);
      const rows=await Promise.all(group.map(id=>db.collection(COLLECTION).doc(hash(owner,id)).get()));
      for(const [index,result] of rows.entries()){
        const item=one(result);
        if(!item)return null;
        if(item.owner!==owner||item.recordId!==group[index]||Core.recordId(item.record.key,item.record.field)!==group[index])throw Error('同步记录所属账号或位置无效');
        records.push(item.record);
      }
    }
    return records;
  }
  function commit(owner,jobs){
    return db.runTransaction(async tx=>{
      const head=await readHead(owner,tx),docs=new Map(),pending=new Map(),results=[];
      const ref=id=>tx.collection(COLLECTION).doc(hash(owner,id));
      for(const {id,guardId} of jobs){
        for(const key of [id,guardId]){
          if(!key||docs.has(key))continue;
          const stored=one(await ref(key).get());
          if(stored&&(stored.owner!==owner||stored.recordId!==key))throw Error('同步记录所属账号或位置无效');
          docs.set(key,stored?.record||null);
        }
      }
      for(const {id,guardId,update} of jobs){
        const change=update(docs.get(id),docs.get(guardId));
        if(change.changed){
          docs.set(id,change.record);
          pending.set(id,change.record);
        }
        results.push(change);
      }
      let token=head.token;
      if(pending.size){
        const next=advance(head,[...pending.keys()]);
        for(const [recordId,record] of pending)await ref(recordId).set({owner,recordId,record,updatedAt:Date.now()});
        await tx.collection(BLOBS).doc(headId(owner)).set({owner,...next});
        token=next.token;
      }
      return {results,base:head.token,token};
    });
  }
  return {
    readHead,readChanges,commit,
    async feedbackDetail(owner,id){
      // Feedback lives in a separate namespace and has no learning checkpoint.
      const stored=one(await db.collection(COLLECTION).doc(hash(owner,id)).get());
      if(stored&&(stored.owner!==owner||stored.recordId!==id))throw Error('反馈记录所属账号或位置无效');
      return stored?.record||null;
    },
    async feedbackList(owner,cursor,limit){const where={owner};if(cursor)where.recordId=db.command.lt(cursor);const result=await db.collection(COLLECTION).where(where).orderBy('recordId','desc').limit(limit).get();return (result.data||[]).map(row=>row.record);},
    async feedbackCreate(owner,id,record){return db.runTransaction(async tx=>{
      const doc=tx.collection(COLLECTION).doc(hash(owner,id)),stored=one(await doc.get());
      if(stored){if(stored.owner!==owner||stored.record.fingerprint!==record.fingerprint)throw Error('这条反馈已提交，请新建反馈补充说明');return stored.record;}
      const day=new Date(Date.now()+8*3600000).toISOString().slice(0,10),quotaOwner='quota/'+owner,quota=tx.collection(COLLECTION).doc(hash(quotaOwner,day)),prior=one(await quota.get()),count=Number(prior?.count)||0;
      if(count>=20)throw Error('今天已提交20条反馈，请明天再提交');
      await quota.set({owner:quotaOwner,recordId:day,count:count+1,updatedAt:Date.now()});
      await doc.set({owner,recordId:id,record,updatedAt:Date.now()});return record;
    });},
    async list(owner,cursor,limit){const where={owner};if(cursor)where.recordId=db.command.gt(cursor);const result=await db.collection(COLLECTION).where(where).orderBy('recordId','asc').limit(limit).get();return (result.data||[]).map(row=>row.record);},
    async prepareBlob(owner,ref,{registerOnly=false}={}){
      await db.runTransaction(async tx=>{const doc=tx.collection(BLOBS).doc(manifestId(owner,ref.hash)),stored=one(await doc.get());if(stored){if(stored.owner!==owner||!Core.same(stored.manifest,ref))throw Error('分块清单内容冲突');return;}await doc.set({owner,manifest:ref,createdAt:Date.now()});});
      if(manifests.size>=64)manifests.delete(manifests.keys().next().value);manifests.set(owner+'|'+ref.hash,ref);
      if(registerOnly)return [];
      const unique=[...new Map(ref.chunkHashes.map((digest,i)=>[digest,i])).entries()],missing=[];
      for(let i=0;i<unique.length;i+=8){
        const batch=unique.slice(i,i+8),found=await Promise.all(batch.map(([digest])=>chunk(owner,digest)));
        found.forEach((value,n)=>{if(value===null)missing.push(batch[n][1]);});
      }
      return missing;
    },
    async putBlob(owner,digest,index,total,content){
      const registered=await manifest(owner,digest),contentHash=Payload.hash(content);
      if(registered){
        if(registered.parts!==total||registered.chunkHashes[index]!==contentHash)throw Error('同步分块与清单不匹配');
        const docId=chunkId(owner,contentHash);
        if(cached(docId)===content)return;
        await db.runTransaction(async tx=>{
          const doc=tx.collection(BLOBS).doc(docId),stored=one(await doc.get());
          if(stored){
            if(stored.owner!==owner||stored.digest!==contentHash||stored.content!==content)throw Error('同步分块内容冲突');
            return;
          }
          await doc.set({owner,digest:contentHash,content,createdAt:Date.now()});
        });
        remember(docId,content);
        return;
      }
      return db.runTransaction(async tx=>{const doc=tx.collection(BLOBS).doc(hash(owner,digest+':'+index)),stored=one(await doc.get());if(stored){if(stored.owner!==owner||stored.digest!==digest||stored.index!==index||stored.total!==total||stored.content!==content)throw Error('同步分块内容冲突');return;}await doc.set({owner,digest,index,total,content,createdAt:Date.now()});});
    },
    async getBlob(owner,digest,index,total){const registered=await manifest(owner,digest);if(registered){if(registered.parts!==total)return null;return chunk(owner,registered.chunkHashes[index]);}const stored=one(await db.collection(BLOBS).doc(hash(owner,digest+':'+index)).get());if(!stored||stored.owner!==owner||stored.digest!==digest||stored.index!==index||stored.total!==total)return null;return stored.content;}
  };
}
let runtime;
// callFunction may append userInfo and tcbContext to the event. They are transport metadata,
// never a source of authority; identity comes only from the runtime SDK.
function syncRequest(event){if(!event||typeof event!=='object'||Array.isArray(event))return event;const {userInfo:ignoredUserInfo,tcbContext:ignoredContext,...request}=event;return request;}
exports.main=async event=>{try{if(!runtime){const sdk=require('@cloudbase/node-sdk'),app=sdk.init({env:sdk.SYMBOL_CURRENT_ENV});runtime={app,service:createService(cloudbaseRepository(app))};}const identity=runtime.app.auth().getUserInfo();return {ok:true,...await runtime.service(syncRequest(event),identity)};}catch(error){if(error.message==='同步请求无效')console.warn('SYNC_REQUEST_INVALID',JSON.stringify({keys:Object.keys(event||{}).map(k=>k.replace(/[^a-zA-Z0-9_]/g,'').slice(0,40)).slice(0,16),actionType:typeof event?.action}));return {ok:false,error:String(error.message||'同步失败').slice(0,180)};}};
exports.createService=createService;exports.cloudbaseRepository=cloudbaseRepository;
exports.syncRequest=syncRequest;
exports.storageNames=storageNames;
