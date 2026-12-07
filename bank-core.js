(()=>{'use strict';
const HOS='hos_2026',KEY='shenrenliu_qbank_workspace_v1',LEGACY='shenrenliu_qbank_v1';
const clone=v=>JSON.parse(JSON.stringify(v));
const hash=s=>{let h=2166136261;for(let c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h};
function id(bank,n){if(!/^[a-z][a-z0-9_-]{0,47}$/.test(bank)||!Number.isInteger(n)||n<1||n>999999)throw Error('题库ID或题目ID格式无效');return bank===HOS?n:(hash(bank)+1)*1000000+n}
function unpack(v){v=clone(v||{});if(Array.isArray(v.examNoteCatalog)){
 const notes=v.examNoteCatalog;
 for(const h of v.history||[])if(Array.isArray(h.paperNotes))h.paperNotes=h.paperNotes.map(n=>Number.isInteger(n)?notes[n]||null:n);
 delete v.examNoteCatalog;
}if(!Array.isArray(v.presentationCatalog))return v;let restore=p=>p&&Number.isInteger(p.$presentation)?v.presentationCatalog[p.$presentation]||null:p;for(let h of v.history||[])if(h.presentationSnapshots)h.presentationSnapshots=h.presentationSnapshots.map(restore);if(v.lastSession?.presentationSnapshots)v.lastSession.presentationSnapshots=v.lastSession.presentationSnapshots.map(restore);for(let row of v.recentSessions||[])if(row.kind==='exam'&&row.snapshot?.presentationSnapshots)row.snapshot.presentationSnapshots=row.snapshot.presentationSnapshots.map(restore);for(let w of Object.values(v.wrong||{}))w.lastPresentation=restore(w.lastPresentation);v=JSON.parse(JSON.stringify(v,(k,x)=>k==='presentationSnapshot'?restore(x):x));delete v.presentationCatalog;return v}
function pack(v){
 const catalog=[],seen=new Map(),byObject=new WeakMap(),notes=[],noteIds=new Map();
 function intern(p){
  if(!p)return null;
  if(typeof p==='object'&&byObject.has(p))return {$presentation:byObject.get(p)};
  const key=JSON.stringify(p);
  if(!seen.has(key)){seen.set(key,catalog.length);catalog.push(p)}
  const index=seen.get(key);
  if(typeof p==='object')byObject.set(p,index);
  return {$presentation:index};
 }
 return JSON.parse(JSON.stringify({...v,presentationCatalog:catalog,examNoteCatalog:notes},(k,x)=>{
 if(k==='paperNotes'&&Array.isArray(x))return x.map(note=>{if(!note)return null;const key=JSON.stringify(note);if(!noteIds.has(key)){noteIds.set(key,notes.length);notes.push(note)}return noteIds.get(key)});
return k==='presentationSnapshots'&&Array.isArray(x)?x.map(intern):(k==='lastPresentation'||k==='presentationSnapshot')?intern(x):x}))}
function sameQuestionContent(a,b){const strip=questions=>questions.map(({contentGroup,contentGroupName,analysis,...q})=>q);return JSON.stringify(strip(a))===JSON.stringify(strip(b))}
function validate(bank){if(!bank||!bank.meta||!Array.isArray(bank.questions)||!bank.questions.length)throw Error('题库需要meta及非空questions');const m=bank.meta;for(const k of Object.keys(bank.pedagogy||{}))if(!['fillBank','judgeCorrections','selectionReasons','judgeReasons','optionNotes'].includes(k))throw Error('教学模块字段不支持：'+k);id(m.id,1);if(typeof m.name!=='string'||!m.name.trim()||m.name.length>80)throw Error('题库名称无效');if(m.expectedQuestionCount!=null&&m.expectedQuestionCount!==bank.questions.length)throw Error('声明题量与实际题量不一致');if(!Number.isInteger(m.sourcePageCount||0)||(m.sourcePageCount||0)<0)throw Error('原图页数无效');if(m.sourceBase&&(!/^[\w./-]+$/.test(m.sourceBase)||m.sourceBase.includes('..')||m.sourceBase.startsWith('/')))throw Error('原图路径必须是题库内相对路径');const groupIds=new Set();if(m.contentGroups){if(!Array.isArray(m.contentGroups)||!m.contentGroups.length)throw Error('内容分类不能为空');for(const g of m.contentGroups){if(!/^[a-z][a-z0-9_]{0,47}$/.test(g.id)||groupIds.has(g.id)||typeof g.name!=='string'||!g.name.trim()||typeof g.description!=='string')throw Error('内容分类定义无效');groupIds.add(g.id)}}const seen=new Set();for(const q of bank.questions){id(m.id,q.id);if((groupIds.size&&!groupIds.has(q.contentGroup))||(!groupIds.size&&q.contentGroup))throw Error('题目内容分类未核准 #'+q.id);if(seen.has(q.id))throw Error('重复题号 #'+q.id);seen.add(q.id);if(q.type==='fill'){const spec=q.blankGrading;if(typeof q.stem!=='string'||!q.stem.trim()||!Array.isArray(q.options)||q.options.length||!Array.isArray(q.answers)||!q.answers.length||q.answers.some(a=>typeof a!=='string'||!a.trim())||!window.ULTRA_CORE?.validSpec(spec)||spec.kind!=='native_fill'||spec.ordering!=='fixed'||(q.stem.match(/_{6,}/g)||[]).length!==q.answers.length||spec.blanks.length!==q.answers.length||spec.blanks.some((b,i)=>b.canonical!==q.answers[i]))throw Error('原生填空题干、空位或逐空答案无效 #'+q.id);if(q.sourceReferences&&(!Array.isArray(q.sourceReferences)||q.sourceReferences.some(r=>typeof r.title!=='string'||!/^https:\/\/[^\s]+$/.test(r.url))))throw Error('填空来源格式无效 #'+q.id);continue;}if(!['single','multiple','judge'].includes(q.type)||typeof q.stem!=='string'||!q.stem.trim())throw Error('题型或题干无效 #'+q.id);if(!Array.isArray(q.options)||!q.options.length||q.options.some(x=>typeof x!=='string'||!x.trim())||new Set(q.options).size!==q.options.length)throw Error('选项无效 #'+q.id);if(!Array.isArray(q.answers)||!q.answers.length||q.answers.some(a=>!q.options.includes(a))||new Set(q.answers).size!==q.answers.length)throw Error('答案无效 #'+q.id);if(q.type!=='multiple'&&q.answers.length!==1)throw Error('单选/判断只能有一个答案');if(q.type==='judge'&&!['对','错'].includes(q.answers[0]))throw Error('判断答案必须为对或错');if(m.sourcePageCount){let pages=q.sourceImages||[q.sourceImage];if(pages.some(p=>!Number.isInteger(p)||p<1||p>m.sourcePageCount))throw Error('原图页码无效 #'+q.id)}}for(const group of bank.duplicateGroups||[])if(!Array.isArray(group)||group.some(n=>!seen.has(n)))throw Error('重复题组引用未知题号');for(const [n,e] of Object.entries({...bank.pedagogy?.fillBank,...bank.enhancedFill})){if(!seen.has(Number(n)))throw Error('填空引用未知原题 #'+n);if(e.gradeSpec&&(!window.ULTRA_CORE?.validSpec(e.gradeSpec)||e.gradeSpec.kind!=='official_fill'||e.gradeSpec.stem!==e.stem||e.gradeSpec.sourceQuestionIds?.length!==1||e.gradeSpec.sourceQuestionIds[0]!==Number(n)||e.gradeSpec.blanks.length!==e.answers?.length||e.gradeSpec.blanks.some((b,i)=>b.canonical!==e.answers[i])))throw Error('正式题库衍生填空评分与来源不一致 #'+n);if(e.variants&&(!Array.isArray(e.variants)||!e.variants.length))throw Error('轮换版本不能为空 #'+n);let keys=new Set();for(const v of e.variants||[e]){if(e.variants){if(typeof v.key!=='string'||!v.key||keys.has(v.key))throw Error('轮换版本key重复或缺失 #'+n);keys.add(v.key)}if(typeof v.stem!=='string'||!v.stem.includes('______')||!Array.isArray(v.answers||e.answers||bank.questions.find(q=>q.id===Number(n))?.answers)||!(v.answers||e.answers||bank.questions.find(q=>q.id===Number(n))?.answers).length||(v.answers||e.answers||bank.questions.find(q=>q.id===Number(n))?.answers).some(a=>typeof a!=='string'||!a.trim()))throw Error('填空题干或答案无效 #'+n)}}let candidateIds=new Set();for(const c of bank.ultraCandidates||[]){if(typeof c.candidateId!=='string'||candidateIds.has(c.candidateId))throw Error('候选ID重复或缺失');candidateIds.add(c.candidateId);if(!/^[A-Za-z0-9_-]+$/.test(c.candidateId)||!Array.isArray(c.sourceQuestionIds)||!c.sourceQuestionIds.length||c.sourceQuestionIds.some(n=>!seen.has(n)))throw Error('高难候选身份或来源无效');if(c.autoGrade!==false&&(!m.sourcePageCount||!c.sourceImages?.length||c.sourceImages.some(p=>!Number.isInteger(p)||p<1||p>m.sourcePageCount)||!window.ULTRA_CORE?.candidateSpec(c)))throw Error('客观候选必须经原图审核并配置严格逐空评分');if(c.autoGrade===false&&(typeof c.stem!=='string'||typeof c.standardAnswer!=='string'))throw Error('简答候选字段不完整')}return true}
function compile(banks,selection){let qs=[],ped={},enhanced={},candidates=[],groups=[],byId=new Map(),metas=new Map(),slots=new Map(),openIds=new Set();for(const raw of banks){validate(raw);const bank=clone(raw),m=bank.meta;if(metas.has(m.id))throw Error('重复题库身份 '+m.id);let slot=m.id===HOS?0:hash(m.id)+1;if(slots.has(slot))throw Error('题库身份哈希冲突，请更换新题库ID');slots.set(slot,m.id);metas.set(m.id,m);for(const q of bank.questions){q.analysis||=bank.explanations?.[q.id];q.sourceQuestionId=q.id;q.bankId=m.id;q.bankName=m.name;q.contentGroupName=m.contentGroups?.find(g=>g.id===q.contentGroup)?.name||'';q.id=id(m.id,q.id);q.tags=Array.isArray(q.tags)?q.tags:[];byId.set(q.id,q);qs.push(q)}for(const [field,entries] of Object.entries(bank.pedagogy||{})){ped[field]||={};if(entries&&typeof entries==='object'&&!Array.isArray(entries))for(const [n,e] of Object.entries(entries)){if(e.gradeSpec)e.gradeSpec.sourceQuestionIds=e.gradeSpec.sourceQuestionIds.map(n=>id(m.id,n));ped[field][id(m.id,Number(n))]=e}}for(const [n,e] of Object.entries(bank.enhancedFill||{}))enhanced[id(m.id,Number(n))]=e;for(const c of bank.ultraCandidates||[]){c.sourceImages||=[];c.bankId=m.id;c.sourceQuestionIds=c.sourceQuestionIds.map(n=>id(m.id,n));if(m.id!==HOS){c.candidateId=m.id+'__'+c.candidateId;c.knowledgeKey=m.id+':'+(c.knowledgeKey||c.candidateId)}if(c.autoGrade===false)openIds.add(c.candidateId);candidates.push(c)}for(const g of bank.duplicateGroups||[])groups.push(g.map(n=>id(m.id,n)))}
const parents=new Map(qs.map(q=>[q.id,q.id])),find=n=>parents.get(n)===n?n:(parents.set(n,find(parents.get(n))),parents.get(n)),union=(a,b)=>parents.set(find(b),find(a));for(const g of groups)for(const n of g.slice(1))union(g[0],n);let exact=new Map(),knowledge=new Map();for(const q of qs){let signature=JSON.stringify([q.type,q.stem,q.options,q.answers]);if(exact.has(signature))union(q.id,exact.get(signature));else exact.set(signature,q.id)}for(const c of candidates.filter(c=>c.kind==='concept_blank')){let k=c.knowledgeKey||'Q'+c.sourceQuestionIds[0];if(knowledge.has(k))union(c.sourceQuestionIds[0],knowledge.get(k));else knowledge.set(k,c.sourceQuestionIds[0])}
const selected=[...new Set(selection||[HOS])].filter(n=>metas.has(n));if(!selected.length)throw Error('至少选择一个可用题库');return {banks,metas,allQuestions:qs,questions:qs.filter(q=>selected.includes(q.bankId)),pedagogy:ped,enhanced,candidates,groups,byId,openIds,selected,scopeKey:[...selected].sort().join('|'),duplicateKey:n=>'B'+find(n),bankIdsFor:ids=>[...new Set((ids||[]).map(n=>byId.get(n)?.bankId).filter(Boolean))],label:q=>(q.originalLabel||'#'+q.sourceQuestionId)+' · '+q.bankName}}
const MAPS=['wrong','mastery','reviewFlags','reviewNotes','pendingPractice','seen','learning','difficultyProgress'];
const equal=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function conflict(){
 const e=Error('另一页面同时修改了同一条学习记录，本次保存已暂停。请先从设置导出本页独立备份，刷新后可合并。');
 e.name='WorkspaceConflict';return e;
}
// Apply only edits made since this tab's last view. Missing keys are intentional removals.
function reconcile(base,local,disk,path=[]){
 if(equal(local,base))return disk;
 if(equal(disk,base))return local;
 const field=path.join('.');
 if(field==='data.favorites'){
   const before=new Set(base||[]),mine=new Set(local||[]),result=new Set(disk||[]);
   for(const id of before)if(!mine.has(id))result.delete(id);
   for(const id of mine)if(!before.has(id))result.add(id);
   return [...result];
 }
 if(['data.history','data.recentSessions'].includes(field)){
   const history=field==='data.history';
   const identity=r=>history?(r.paperId||JSON.stringify([r.time,r.mode,r.ids,r.score])):r.id;
   const rows=a=>Object.fromEntries((a||[]).map(r=>[identity(r),r]));
   const merged=reconcile(rows(base),rows(local),rows(disk),[history?'papers':'activities']);
   const sorted=Object.values(merged).sort((a,b)=>b.time-a.time);
   if(history)return window.EXAM_HISTORY_CORE?.retain(sorted)||sorted.slice(0,50);
   const counts=new Map();
   return sorted.filter(r=>{const count=counts.get(r.scopeKey)||0;counts.set(r.scopeKey,count+1);return count<2}).slice(0,128);
 }
 // These rows describe a single attempt or open activity. Merging individual
 // answers, timers and aggregate counters would fabricate a study history.
 if((path[0]==='scopeSessions'&&path.length===2)||(['papers','activities'].includes(path[0])&&path.length===2)||
    (path[0]==='data'&&(path[1]==='aggregateStats'||path[1]==='examRotation'))||
    (path[0]==='data'&&['learning','wrong','reviewNotes','difficultyProgress','openStudy'].includes(path[1])&&path.length===3)){
   if(equal(local,disk)&&!['aggregateStats','learning','wrong','examRotation'].includes(path[1]))return disk;
   throw conflict();
 }
 if(object(local)&&object(disk)&&(base===undefined||object(base))){
   const result={...disk};
   for(const k of new Set([...Object.keys(base||{}),...Object.keys(local)])){
     const value=reconcile(base?.[k],local[k],disk[k],[...path,k]);
     if(value===undefined)delete result[k];else Object.defineProperty(result,k,{value,enumerable:true,configurable:true,writable:true});
   }
   return result;
 }
 if(equal(local,disk))return disk;
 // Seeing a question in either tab is harmless. Keep the most recent observation.
 if(field.startsWith('data.seen.')&&Number.isFinite(local)&&Number.isFinite(disk))return Math.max(local,disk);
 throw conflict();
}
function workspaceEnvelope(data,scope=HOS){
 return {format:'shenrenliu-workspace',version:1,data,scopeSessions:{[scope]:data.lastSession||null},deferredHistory:[]};
}
// Compression is only a local persistence format. Backups and sync keep the ordinary envelope.
const maxWorkspaceBytes=64*1024*1024;
const quotaError=e=>e.name==='QuotaExceededError'||e.name==='NS_ERROR_DOM_QUOTA_REACHED';
function inflatePart(body,length){
 if(typeof body!=='string'||!Number.isSafeInteger(length)||length<=0||length>maxWorkspaceBytes)throw Error('本机压缩记录长度异常');
 const bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));
 const plain=window.fflate.unzlibSync(bytes,{out:new Uint8Array(length)});
 // Verify the zlib Adler-32 trailer before accepting data from disk.
 let a=1,b=0;
 for(let i=0;i<plain.length;i++){a=(a+plain[i])%65521;b=(b+a)%65521}
 if(plain.length!==length||bytes.length<6||new DataView(bytes.buffer).getUint32(bytes.length-4)!==((b*65536+a)>>>0))throw Error('本机压缩记录校验失败');
 return window.fflate.strFromU8(plain);
}
function decodeStored(value){
 if(value?.format!=='shenrenliu-workspace'||value.version!==2||value.codec!=='zlib')return value;
 if(!Number.isSafeInteger(value.bytes)||value.bytes<=0||value.bytes>maxWorkspaceBytes)throw Error('本机压缩记录长度异常');
 let json;
 if(Array.isArray(value.parts)){
  if(value.parts.length>8192||value.parts.some(p=>!Array.isArray(p)||!Number.isSafeInteger(p[0])||p[0]<=0)||value.parts.reduce((n,p)=>n+p[0],0)!==value.bytes)throw Error('本机分段记录不完整');
  json=value.parts.map(([length,body])=>inflatePart(body,length)).join('');
 }else json=inflatePart(value.body,value.bytes);
 const workspace=JSON.parse(json);
 if(workspace?.format!=='shenrenliu-workspace'||workspace.version!==1||!object(workspace.data))throw Error('本机压缩记录格式无效');
 return workspace;
}
function compressPart(json,level){
 const plain=window.fflate.strToU8(json),z=window.fflate.zlibSync(plain,{level}),chunks=[];
 for(let offset=0;offset<z.length;offset+=8192)chunks.push(String.fromCharCode(...z.subarray(offset,offset+8192)));
 return [plain.length,btoa(chunks.join(''))];
}
function writeWorkspace(storage,envelope,cache=new Map(),preferCompressed=false){
 const json=JSON.stringify(envelope);
 if(!preferCompressed||!window.fflate){
  try{storage.setItem(KEY,json);cache.clear();return json}catch(e){if(!quotaError(e)||!window.fflate)throw e}
 }
 const header={format:'shenrenliu-workspace',version:2,codec:'zlib'},parts=[],nextCache=new Map();
 let bytes=0;
 for(let start=0;start<json.length;){
  let end=Math.min(start+32768,json.length);
  if(end<json.length){
   // A nearby object boundary keeps subsequent chunks stable when one answer grows.
   const tail=end-16384,boundary=json.slice(tail,end).lastIndexOf('},{');
   if(boundary>=0)end=tail+boundary+1;
   else if(json.charCodeAt(end-1)>=0xd800&&json.charCodeAt(end-1)<=0xdbff)end--;
  }
  const section=json.slice(start,end),part=cache.get(section)||compressPart(section,1);
  parts.push(part);bytes+=part[0];start=end;
  if(json.length<=4*1024*1024)nextCache.set(section,part);
 }
 if(bytes>maxWorkspaceBytes)throw new Error('学习记录过大，请导出备份');
 let raw=JSON.stringify({...header,bytes,parts});
 try{storage.setItem(KEY,raw)}catch(e){
  if(!quotaError(e))throw e;
  const [,body]=compressPart(json,9);
  raw=JSON.stringify({...header,bytes,body});
  storage.setItem(KEY,raw);
 }
 cache.clear();for(const [section,part] of nextCache)cache.set(section,part);
 return raw;
}
function readWorkspace(raw,ctx){
 const text=raw.replace(/^\uFEFF/,'');
 let e=JSON.parse(text);
 const quoted=typeof e==='string';
 if(quoted)e=JSON.parse(e);
 e=decodeStored(e);
 const backup=e?.format==='shenrenliu-backup';
 if(backup)e=window.BACKUP_CORE.decode(quoted?JSON.parse(text):text).payload;
 if(!object(e))throw Error('工作区格式不兼容：记录根节点不是对象，已保留原件');
 const isWorkspace=e.format==='shenrenliu-workspace';
 const unmarked=e.format===undefined && object(e.data) && object(e.scopeSessions);
 if(isWorkspace||unmarked){
   if(e.version!==1 && e.version!=='1' && !(unmarked&&e.version===undefined))
     throw Error('工作区格式不兼容：工作区版本'+(Number.isSafeInteger(e.version)?' '+e.version:'标记无法识别')+'，已保留原件');
   if(!object(e.data)||e.data.schemaVersion>2)throw Error('工作区学习数据版本或结构不兼容，已保留原件');
   return {envelope:{...e,format:'shenrenliu-workspace',version:1},migrate:raw!==text||quoted||backup||!isWorkspace||e.version!==1};
 }
 if(e.format===undefined && e.version===undefined && object(e.settings) &&
    (e.schemaVersion===1||e.schemaVersion===2||e.schemaVersion===undefined) &&
    (e.schemaVersion!==undefined||Array.isArray(e.history)||Array.isArray(e.favorites)||object(e.mastery))){
   const data=unpack(e);
   const ids=data.lastSession?.ids||[];
   if(!Array.isArray(ids))throw Error('旧工作区未交卷的题号格式异常，已保留原件');
   const banks=ctx.bankIdsFor(ids);
   if(ids.some(n=>!ctx.byId.has(n)))throw Error('旧工作区的未交卷含有未载入的题库，已保留原件');
   return {envelope:workspaceEnvelope(data,banks.sort().join('|')||HOS),migrate:true};
 }
 const fields=['data','settings','history','favorites','scopeSessions','schemaVersion','format','version'].filter(k=>Object.prototype.hasOwnProperty.call(e,k));
 throw Error('工作区格式不兼容：'+(fields.length?'识别到字段 '+fields.join('、'):'无已知记录字段')+'，已保留原件');
}
class Storage{
constructor(storage,ctx){this.storage=storage;this.ctx=ctx;this.blocked=false;this.envelope=null;this.compressedParts=new Map()}
read(){
 const raw=this.storage.getItem(KEY);
 if(raw===null){
   const legacy=this.storage.getItem(LEGACY);
   const data=legacy?unpack(JSON.parse(legacy)):{};
   if(data.schemaVersion>2)throw Error('旧数据来自更新版本，暂不迁移');
   if(legacy&&!this.storage.getItem(KEY+'_legacy_backup'))this.storage.setItem(KEY+'_legacy_backup',legacy);
   this.raw=raw;
   this.envelope=workspaceEnvelope(data);
   return this.project(this.envelope);
 }
 const {envelope,migrate}=readWorkspace(raw,this.ctx);
 const projection=this.project(envelope);
 this.raw=raw;
 if(migrate)this.withWriter(checkOwner=>{
   if(this.storage.getItem(KEY)!==raw)throw conflict();
   const prefix=KEY+'_before_format_migration';
   let key=prefix;
   for(let n=1;this.storage.getItem(key)!==null&&this.storage.getItem(key)!==raw;n++)key=prefix+'_'+n;
   if(this.storage.getItem(key)===null)this.storage.setItem(key,raw);
   if(this.storage.getItem(key)!==raw)throw Error('原记录未能备份，已暂停格式迁移');
   const next=JSON.stringify(envelope);
   checkOwner();
   if(this.storage.getItem(KEY)!==raw)throw conflict();
   this.storage.setItem(KEY,next);
   this.raw=next;
 });
 this.envelope=envelope;
 return projection;
}
project(envelope){let e=clone(envelope),d=unpack(e.data);let all=[...(d.history||[]),...(e.deferredHistory||[])],available=r=>!(r.ids||[]).some(n=>!this.ctx.byId.has(Number(n)));d={...d,history:all.filter(available),lastSession:e.scopeSessions?.[this.ctx.scopeKey]||null};if(d.lastSession?.ids?.some(n=>!this.ctx.byId.has(Number(n))))d.lastSession=null;return d}
candidate(s,cloudScopes=null){
 if(this.blocked)throw Error('数据读取失败，已暂停写入以保护原记录');
 const {data,...metadata}=this.envelope;
 const previous=data||{},e=clone(metadata),d={...s};
 const missing=id=>!this.ctx.byId.has(Number(id));
 const retained=entries=>Object.fromEntries(Object.entries(entries||{}).filter(([id])=>missing(id)));
 const wrong=retained(previous.wrong),history=(previous.history||[]).filter(row=>row.ids?.some(missing));
 // Only records outside the loaded banks need to be pulled forward from the previous write.
 const archived=Object.keys(wrong).length||history.length
  ?unpack({wrong,history,presentationCatalog:previous.presentationCatalog,examNoteCatalog:previous.examNoteCatalog})
  :{wrong,history};
 for(const k of MAPS)d[k]={...(k==='wrong'?archived.wrong:retained(previous[k])),...s[k]};
 d.favorites=[...new Set([...(previous.favorites||[]).filter(missing),...(s.favorites||[])])];
 const otherOpen=Object.entries(previous.openStudy||{}).filter(([id])=>!this.ctx.openIds.has(id));
 d.openStudy={...Object.fromEntries(otherOpen),...s.openStudy};
 e.scopeSessions||={};
 e.scopeSessions[this.ctx.scopeKey]=d.lastSession?clone(d.lastSession):null;
 if(Array.isArray(cloudScopes)){
  for(const scope of cloudScopes){
   if(typeof scope!=='string'||scope.split('|').some(id=>!this.ctx.metas.has(id)))throw Error('云端题库范围无效');
   const recent=(d.recentSessions||[]).filter(row=>row.scopeKey===scope&&row.kind==='exam').sort((a,b)=>b.time-a.time);
   e.scopeSessions[scope]=clone(recent[0]?.snapshot||null);
  }
 }
 d.lastSession=null;
 if(previous.aggregateStats?.byQuestion){
  d.aggregateStats={...s.aggregateStats,byQuestion:{...retained(previous.aggregateStats.byQuestion),...s.aggregateStats?.byQuestion}};
 }
 e.deferredHistory=[...archived.history,...(e.deferredHistory||[]).filter(row=>row.ids?.some(missing))];
 e.data=pack(d);
 e.bankRegistry={...e.bankRegistry,...Object.fromEntries(this.ctx.metas)};
 e.bundles=[...(e.bundles||[]).filter(b=>!this.ctx.metas.has(b.meta.id)),...this.ctx.banks.filter(b=>b.meta.id!==HOS&&!window.QBANK_PRIVATE?.isBank(b.meta.id)&&!window.QBANK_BANKS?.some(m=>m.id===b.meta.id))];
 return e;
}
// Synchronous save callers must receive quota/conflict errors before leaving a question.
persist(s,cloudScopes=null,normalize=v=>v){
 return this.withWriter(checkOwner=>{
   const raw=this.storage.getItem(KEY),candidate=this.candidate(s,cloudScopes);
   let latest=candidate,updated=null;
   if(raw!==this.raw){
     if(!raw)throw conflict();
     const disk=decodeStored(JSON.parse(raw));
     if(disk.format!=='shenrenliu-workspace'||disk.version!==1)throw conflict();
     const decoded=e=>({...e,data:unpack(e.data)});
     latest=reconcile(decoded(this.envelope),decoded(candidate),decoded(disk));
     latest.data=pack(latest.data);
     updated=normalize(this.project(latest));
   }
   checkOwner();
   if(this.storage.getItem(KEY)!==raw)throw conflict();
   const compressed=raw?.startsWith('{"format":"shenrenliu-workspace","version":2,"codec":"zlib"');
   this.raw=writeWorkspace(this.storage,latest,this.compressedParts,compressed);this.envelope=latest;
   if(updated)for(const k of Object.keys(updated))if(!equal(s[k],updated[k]))s[k]=updated[k];
   return true;
 });
}
// Dedicated per-writer markers avoid a check-then-set lock on one shared key.
// Ordinary edits are synchronous and never wait for another tab on the UI thread.
withWriter(write){
 if(typeof this.storage.key!=='function')return write(()=>{});
 const prefix=KEY+'_writing_',marker=prefix+(globalThis.crypto?.randomUUID?.()||Math.random().toString(36).slice(2));
 const reserve=KEY+'_lock_reserve';
 try{this.storage.setItem(marker,String(Date.now()))}catch(e){
  if(!quotaError(e)||this.storage.getItem(reserve)===null)throw e;
  this.storage.removeItem(reserve);
  this.storage.setItem(marker,String(Date.now()));
 }
 try{
   for(let i=0;i<this.storage.length;i++){
     const k=this.storage.key(i);
     if(!k?.startsWith(prefix)||k===marker)continue;
     const age=Date.now()-Number(this.storage.getItem(k));
     if(age>30000){this.storage.removeItem(k);i--;continue;}
     throw Object.assign(Error('另一页面正在保存，请在本页稍后重试。'),{name:'WorkspaceConflict'});
   }
   return write(()=>{if(this.storage.getItem(marker)===null)throw conflict()});
 }finally{
  this.storage.removeItem(marker);
  try{if(this.storage.getItem(reserve)===null)this.storage.setItem(reserve,' '.repeat(256))}catch{/* Optional room for the next writer marker. */}
 }
}
snapshot(){return clone(this.envelope)}
}
window.BANK_CORE={HOS,KEY,LEGACY,hash,id,validate,sameQuestionContent,compile,unpack,pack,decodeStored,writeWorkspace,Storage,MAPS};
})();
