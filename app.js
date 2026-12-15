(()=>{
'use strict';
const structuredClone=window.QBANK_COMPAT?.cloneData || globalThis.structuredClone;
const BANK_RUNTIME=window.BANK_RUNTIME, BANK_Q=window.QUESTION_BANK||[], ALL_Q=BANK_RUNTIME?.allQuestions||BANK_Q;
const questionIndex=BANK_RUNTIME?.ctx?.byId||new Map(ALL_Q.map(q=>[q.id,q]));
let Q=BANK_Q;
const PED=window.HOS_PEDAGOGY||{};
const FILL_BANK=PED.fillBank||{};
const ENHANCED_FILL_BANK=window.HOS_ENHANCED_FILL||{};
const ULTRA_CORE=window.ULTRA_CORE,ULTRA_MULTI_BY_ID=Object.fromEntries((window.ULTRA_CANDIDATES||[]).filter(x=>x.kind==='multi_blank').map(x=>[x.sourceQuestionIds[0],ULTRA_CORE?.candidateSpec(x)]).filter(x=>x[1]));
const ULTRA_CONCEPT_BY_ID=Object.fromEntries((window.ULTRA_CANDIDATES||[]).filter(x=>x.kind==='concept_blank').map(x=>[x.sourceQuestionIds[0],ULTRA_CORE?.candidateSpec(x)]).filter(x=>x[1]));
const ULTRA_BY_ID={...ULTRA_MULTI_BY_ID,...ULTRA_CONCEPT_BY_ID};
const JUDGE_CORRECTIONS=PED.judgeCorrections||{};
const SELECTION_REASONS=PED.selectionReasons||{};
const JUDGE_REASONS=PED.judgeReasons||{};
const OPTION_NOTES=PED.optionNotes||{};
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const STORE_KEY=BANK_RUNTIME?'shenrenliu_qbank_workspace_v1':'shenrenliu_qbank_v1';
const APP_VERSION='V4.0',APP_EDITION='“神”版',STORE_SCHEMA_VERSION=2,SESSION_SCHEMA_VERSION=3,BANK_SCHEMA_VERSION=1,VALID_IDS=new Set(ALL_Q.map(q=>q.id));
const DUPLICATE_GROUPS=[[63,121],[71,109],[101,450],[197,230],[203,281],[208,286],[225,245],[236,284],[244,287],[379,465],[384,466]];
const DUPLICATE_GROUP_BY_ID=Object.fromEntries(DUPLICATE_GROUPS.flatMap((ids,i)=>ids.map(id=>[id,`D${i+1}`])));
const DEFAULT_SHORTCUTS=['real','specialExam','random','specialRecite'];
const QUICK_ENTRY_MIGRATION_KEY='quick-entry-migrated-v2.2.9-fengshen-r3';
let shortcutEditorChanged=false,shortcutEditorReset=false;
const MODE_REGISTRY=[
{id:'real',icon:'🏁',title:usesOriginalPaper()?formingExamName():isOfficialCultureScope()?'企业文化综合模拟':Q.length&&Q.every(q=>q.type==='fill')?'填空专项测试':'真实模拟 Ultra',desc:usesOriginalPaper()?(usesFormingPaper()&&!Q.some(q=>q.type==='fill')?(onlyFormingBanks()?'30单选、10判断、10多选':'30单选、7多选、13判断'):'按原题型组卷，最多50题'):Q.length&&Q.every(q=>q.type==='fill')?'按当前题库选择题量，集中测试填空':'固定45题：15单选 + 10多选 + 10判断 + 10填空',action:`renderRealExamSetup('real')`},
{id:'sequence',icon:'📖',title:'顺序背题',desc:'按原题号学习，可随时看解析和资料出处',action:`startStudy('sequence')`},
{id:'wrong',quickEligible:false,showInAllModes:false,icon:'❌',title :'错题本',desc:'按错因与纠正状态分类重练',action:`renderWrongBook()`},
{id:'random',icon:'🔀',title:'乱序背题',desc:'打乱题目顺序，可逐题查看或一直显示答案',action:`startStudy('random')`},
{id:'openConcept',icon:'🧩',title:'概念释义与简答训练',desc:'先作答，再对照原题要点自评',action:`renderOpenStudy()`},
{id:'specialRecite',icon:'🧠',title:'专项背题',desc:'按题型集中背诵，逐项突破',action:`renderSpecialSetup('recite')`},
{id:'specialExam',icon:'⌨️',title:'专项测试',desc:'按题型集中测试，针对性查缺补漏',action:`renderSpecialSetup('exam')`},
{id:'review',icon:'🛠️',title:'BUG 反馈',desc:'反馈题目、功能与界面问题，查看处理记录',action:`openBugFeedback()`},
{id:'favorites',quickEligible:false,showInAllModes:false,icon:'⭐',title:'收藏题',desc:'复习收藏题与解析',action:`openCollection('fav')`},
{id:'search',icon:'🔎',title:'题库搜索',desc:'按题号、内容、答案搜索',action:`renderSearch()`},
{id:'history',quickEligible:false,showInAllModes:false,icon:'📊',title:'学习记录',desc:'查看考试记录与薄弱知识点',action:`renderHistory()`},
{id:'mastery',quickEligible:false,showInAllModes:false,icon:'🗺️',title:'当前范围掌握地图',desc:'查看全库掌握状态',action:`renderMasteryMap()`}
];
const MODE_PRIORITY={real:1,specialExam:3,specialRecite:4,openConcept:4.5,random:6,sequence:7,balanced:8,wrong:9,favorites:10,review:11,search:12,history:13,mastery:14};
MODE_REGISTRY.sort((a,b)=>MODE_PRIORITY[a.id]-MODE_PRIORITY[b.id]);
const SHORTCUTS=MODE_REGISTRY.filter(x=>x.quickEligible!==false&&(x.id!=='openConcept'||(window.ULTRA_CANDIDATES||[]).some(c=>c.autoGrade===false&&(!BANK_RUNTIME||BANK_RUNTIME.scopeBankIds().includes(c.bankId))))),SHORTCUT_MAP=Object.fromEntries(MODE_REGISTRY.map(x=>[x.id,x]));
const normalizeShortcuts=v=>{let out=Array.isArray(v)&&v.length?v.map(id=>({fillStrong:'real',today:'specialExam',balanced:'specialExam',sprint:'specialExam',enhancedFillExam:'specialExam',enhancedFillStudy:'specialRecite'}[id]||id)).filter(id=>SHORTCUTS.some(x=>x.id===id)):[...DEFAULT_SHORTCUTS];out=[...new Set(out)].slice(0,4);for(const id of ['real',...DEFAULT_SHORTCUTS])if(out.length<4&&!out.includes(id))out.push(id);return out};
const emptyAggregate=()=>({totalExams:0,totalAnswers:0,totalCorrect:0,totalStudyMs:0,highestScore:0,recentScores:[],byType:{},byQuestion:{},byTag:{},weeks:{}});
const EGG_CATALOG={keenPair:{name:'火眼辨双题',icon:'🍊'},firstPaper:{name:"第一张答卷",icon:"🎫"},singleSweep:{name:"一锤定音",icon:"🔨"},judgeSweep:{name:"火眼金睛",icon:"🔍"},multiSweep:{name:"一个都不少",icon:"🧺"},firstRepair:{name:"橡皮擦",icon:"🧽"},deepRepair:{name:"百炼成钢",icon:"⚒️"},planRecall:{name:"如约而至",icon:"📅"},hundredAnswers:{name:"百题手记",icon:"📒"},fivePapers:{name:"试卷集册",icon:"📚"},coldRecall:{name:'隔日回炉',icon:'🪨'},dualCraft:{name:'铸锻双修',icon:'🏅'},score100:{name:'满分登顶',icon:'🏆'},score90:{name:'会当凌绝顶',icon:'⛰️'},score80:{name:'行百里者半九十',icon:'🎯'},score70:{name:'知不足而自强',icon:'📚'},score60:{name:'低空过线',icon:'✈️'},scoreLow:{name:'精准打击',icon:'🛡️'},score40:{name:'知耻近乎勇',icon:'🔥'},score20:{name:'上涨空间',icon:'📈'},streak10:{name:'十连斩',icon:'⚡'},streak20:{name:'二十连斩',icon:'🌟'},wrong3:{name:'三而不竭',icon:'🧩'},wrong5:{name:'题库没坏',icon:'🔧'},wrong10:{name:'停止随机作答',icon:'🛑'},repeat3:{name:'又是你俩',icon:'🔁'},repeat5:{name:'缘分错题',icon:'🧲'},corrected:{name:'柳暗花明',icon:'🌱'},improved:{name:'更上一层楼',icon:'🚀'},comeback:{name:'逆风翻盘',icon:'🌤️'},rapidGuess:{name:'第六感答题法',icon:'🫰'},lateNight:{name:'三更灯火',icon:'🌙'},title:{name:'隐藏称号',icon:'👑'}};
const emptyEggState=()=>({discovered:[],titles:[],lastShown:{},recent:[],recentCopyKeys:[],currentTitle:'初窥门径',answerStreak:{correct:0,wrong:0},lastNightAt:0});
const defaultStore={schemaVersion:STORE_SCHEMA_VERSION,favorites:[],wrong:{},mastery:{},reviewFlags:{},reviewNotes:{},pendingPractice:{},seen:{},learning:{},history:[],difficultyProgress:{},openStudy:{},learningPlans:{},aggregateStats:emptyAggregate(),examRotation:{round:0,recent:[],usage:{},lastSeenRound:{}},easterEggs:emptyEggState(),settings:{thinkBeforeSelect:false,reciteAnswers:'manual',allModesOpen:false,theme:'light',watermark:'both',defaultFillRatio:15,shuffleOptions:false,homeShortcuts:DEFAULT_SHORTCUTS,quickEntryCustomized:false,lastBackup:0,backupDismissedUntil:0,lastBackupMetrics:{answers:0,exams:0,wrong:0,favorites:0}},lastSession:null,recentSessions:[],recentSessionsMigrated:false};
let DATA_WARNINGS=[],storeReadError=null;
const SOURCE_TEXT_CORRECTIONS={"55":[["送交质量部门","送交质检部门"]],"76":[["工三各车间负责","工厂各车间负责人"]],"127":[["严禁三家混用","严禁厂家混用"]],"146":[["工作上方","工件上方"]],"151":[["在装配空间允许的情况下，打紧工具、套筒和螺栓的轴线应当（ ） 再进行打","在装配空间允许的情况下，打紧工具、套筒和螺栓的轴线应当（ ）再进行打紧，在打紧过程中套筒与螺栓（ ）。"]],"169":[["弓折","亏折"]],"170":[["不得漏插","不得漏气"],["弓折","亏折"]],"171":[["弓折","亏折"]],"179":[["矿区","厂区"]],"241":[["(正太公案)",""]],"243":[["人事等有人基本厂规的事项","人事等有关基本厂规的事项"]],"297":[["零件图月","零件图片"]],"305":[["工装用完控净","工装用完擦净"]],"362":[["处理现场异常时严禁经验行事。","设备使用时，应严格按照设备使用要求，严禁经验行事。"],["处理现场异常时，严禁凭______行事。","设备使用时，应严格按照设备使用要求，严禁凭______行事。"]],"368":[["生产作业重点","生产关注重点"]],"402":[["实现生产信息的目视化管理","实现生产信息的透明化"]],"426":[["二 大环套小环","二是大环套小环"]],"457":[["电源上挂牌","电闸上挂牌"]],"490":[["刃部有隔、长刀具不得随意摆放","刃部有隔、长刀具竖放、不得随意摆放"]]};
let S=loadStore();
if(!BANK_RUNTIME)try{S.easterEggs=sanitizeEggState(JSON.parse(localStorage.getItem(STORE_KEY)||'{}').easterEggs)}catch(e){S.easterEggs=emptyEggState()}
if(!BANK_RUNTIME)try{localStorage.setItem(STORE_KEY,JSON.stringify(S))}catch(e){}
let view='home', session=null, current=0, sourcePage=1, sourcePages=[], sourceMeta=null;
let timerTicker=null,saveDebounceTimer=null,backGuardReady=false,backExitArmed=false,backRearmTimer=null;
let examSaveTimer=null,examSaveStarted=0,gradedReturn=null,historyFilter=null,reviewScrollTimer=null,historyOrigin='home';
let eggRuntime={lastAt:0,lastAnswerAt:0};
applyContentTopic();

function freshDefaultStore(){return JSON.parse(JSON.stringify(defaultStore))}
// Legacy sessions (schema 1/2 or absent) migrate by validated structure, never by display-version strings.
function compatibleSessionSchema(x){let v=x.schemaVersion===undefined?1:x.schemaVersion;if(!Number.isInteger(v)||v<1||v>SESSION_SCHEMA_VERSION)return false;if(v===SESSION_SCHEMA_VERSION&&x.bankSchemaVersion!==BANK_SCHEMA_VERSION)return false;return x.answerMeta===undefined||(Array.isArray(x.answerMeta)&&Array.isArray(x.ids)&&x.answerMeta.length===x.ids.length)}
function sanitizeEggState(v){let d=v&&typeof v==='object'&&!Array.isArray(v)?v:{},all=Object.keys(EGG_CATALOG),titles=['初窥门径','渐入佳境','胸有成竹','炉火纯青','登峰造极','神人降临'];return {discovered:Array.isArray(d.discovered)?[...new Set(d.discovered.filter(x=>all.includes(x)))]:[],titles:Array.isArray(d.titles)?[...new Set(d.titles.filter(x=>titles.includes(x)))]:[],lastShown:d.lastShown&&typeof d.lastShown==='object'&&!Array.isArray(d.lastShown)?d.lastShown:{},recent:Array.isArray(d.recent)?d.recent.slice(-8).map(String):[],recentCopyKeys:Array.isArray(d.recentCopyKeys)?[...new Set(d.recentCopyKeys.map(String).reverse())].slice(0,12).reverse():[],currentTitle:titles.includes(d.currentTitle)?d.currentTitle:'初窥门径',answerStreak:{correct:num(d.answerStreak?.correct,0,9999),wrong:num(d.answerStreak?.wrong,0,9999)},lastNightAt:num(d.lastNightAt,0)}}
function num(v,min=0,max=Number.MAX_SAFE_INTEGER){v=Number(v);return Number.isFinite(v)?Math.min(max,Math.max(min,v)):min}
function sanitizeOpenStudy(value){let out={},allowed=new Set((window.ULTRA_CANDIDATES||[]).filter(x=>x.autoGrade===false).map(x=>x.candidateId));if(!value||typeof value!=='object'||Array.isArray(value))return out;for(const [id,record] of Object.entries(value)){if(!allowed.has(id)||!record||typeof record!=='object')continue;let state=['draft','submitted','mastered','partial','unmastered'].includes(record.state)?record.state:'draft';out[id]={answer:String(record.answer||'').slice(0,3000),state,time:num(record.time,0),snapshot:record.snapshot&&typeof record.snapshot==='object'?{stem:String(record.snapshot.stem||'').slice(0,1000),standardAnswer:String(record.snapshot.standardAnswer||'').slice(0,3000),criticalMisconceptions:Array.isArray(record.snapshot.criticalMisconceptions)?record.snapshot.criticalMisconceptions.slice(0,12).map(x=>String(x).slice(0,300)):[],mandatoryPoints:Array.isArray(record.snapshot.mandatoryPoints)?record.snapshot.mandatoryPoints.slice(0,12).map(x=>String(x).slice(0,300)):[]}:null}}return out}
function validIdList(v){return Array.isArray(v)?[...new Set(v.map(Number).filter(id=>VALID_IDS.has(id)))]:[]}
function safeKeyObject(v,mapper=x=>x){let out={};if(!v||typeof v!=='object'||Array.isArray(v))return out;for(const [k,x] of Object.entries(v)){let id=Number(k);if(VALID_IDS.has(id))out[id]=mapper(x,id)}return out}
function validatePaperItem(q,renderType,fillLevel){if(!q)return false;if(renderType==='fill')return ['standard','enhanced','ultra'].includes(fillLevel)&&hasFillMaterial(q,fillLevel);return ['single','multiple','judge'].includes(renderType)&&renderType===q.type}
// Source-backed corrections are limited to verified question IDs. Keep typed fill answers and historical scores intact.
function correctedQuestionText(q,value){if(typeof value!=='string')return value;for(const [oldText,newText] of SOURCE_TEXT_CORRECTIONS[q.id]||[])value=value.split(oldText).join(newText);return value}
function correctedPresentation(q,p){if(!p||!SOURCE_TEXT_CORRECTIONS[q.id])return p;return {...p,stem:correctedQuestionText(q,p.stem),options:Array.isArray(p.options)?p.options.map(v=>correctedQuestionText(q,v)):p.options,correctAnswer:Array.isArray(p.correctAnswer)?p.correctAnswer.map(v=>correctedQuestionText(q,v)):p.correctAnswer,blankConfig:p.blankConfig?{...p.blankConfig,accepted:Array.isArray(p.blankConfig.accepted)?p.blankConfig.accepted.map(v=>correctedQuestionText(q,v)):p.blankConfig.accepted}:p.blankConfig,why:correctedQuestionText(q,p.why)}}
function sanitizeSavedAnswer(q,renderType,raw,fillLevel='standard'){if(raw==null)return null;if(renderType==='fill'){if(typeof raw==='string')return raw;if(Array.isArray(raw)&&raw.every(x=>typeof x==='string'))return fillLevel==='ultra'||q.type==='fill'||fillEntry(q,fillLevel)?.gradeSpec?[...raw]:raw.join('、');return null}if(renderType==='multiple'){if(!Array.isArray(raw))return null;let out=[];for(const value of raw){if(typeof value!=='string')return null;let option=q.options.find(x=>cleanAns(x)===cleanAns(correctedQuestionText(q,value)));if(!option)return null;if(!out.includes(option))out.push(option)}return out}if(renderType==='single'||renderType==='judge'){if(typeof raw!=='string'||!raw)return null;return q.options.find(x=>cleanAns(x)===cleanAns(correctedQuestionText(q,raw)))||null}return null}

// Frozen papers use the edition in which they were set. Only accept a known
// prior presentation of these built-in banks, never use an imported answer key.
function questionForSavedEdition(q, snapshot, type, order){
 if(!q?.previousEdition || !['forming_casting_2026','forming_forging_2026'].includes(q.bankId))return q;
 const old={...q,...q.previousEdition};
 const sameSet=(values,expected)=>Array.isArray(values)&&values.length===expected.length&&new Set(values).size===expected.length&&values.every(x=>expected.includes(x));
 if(snapshot){
  if(snapshot.version!==1||snapshot.questionId!==q.id||snapshot.originalType!==old.type||snapshot.type!==old.type||
     snapshot.stem!==displayText(old.stem)||!sameSet(snapshot.options,old.options)||!sameSet(snapshot.correctAnswer,old.answers))return q;
 }else if(type!==old.type || (type===q.type && (!sameSet(order,old.options)||sameSet(order,q.options))))return q;
 delete old.previousEdition;
 old.archivedEdition=true;
 return old;
}

// Presentation snapshots are immutable plain data, never regenerated during review.
function sanitizePresentation(p,q){q=questionForSavedEdition(q,p);if(p&&q)p=correctedPresentation(q,p);if(!p||!q||p.version!==1||p.questionId!==q.id||p.originalType!==q.type||!validatePaperItem(q,p.type,p.type==='fill'?p.fillLevel:'standard')||typeof p.stem!=='string'||!p.stem||p.stem.length>20000||!Array.isArray(p.options)||!Array.isArray(p.correctAnswer)||!p.correctAnswer.length||p.correctAnswer.some(a=>typeof a!=='string')||p.options.some(a=>typeof a!=='string')||p.options.length!==q.options.length||new Set(p.options).size!==q.options.length||p.options.some(a=>!q.options.includes(a)))return null;if(p.type==='fill'&&(!p.blankConfig||!Array.isArray(p.blankConfig.accepted)||p.blankConfig.accepted.some(a=>typeof a!=='string')||typeof p.fillVariantKey!=='string'||p.fillVariantKey&&!validFillVariantKey(q,p.fillLevel,p.fillVariantKey)))return null;if(p.blankConfig?.gradeSpec&&(!ULTRA_CORE?.validSpec(p.blankConfig.gradeSpec)||(q.type==='fill'?p.blankConfig.gradeSpec.kind!=='native_fill':p.fillLevel!=='ultra'&&!(q.bankId==='sinotruk_culture_2025_official'&&p.blankConfig.gradeSpec.kind==='official_fill'))||p.blankConfig.gradeSpec.sourceQuestionIds?.[0]!==q.id||displayText(p.blankConfig.gradeSpec.stem)!==displayText(p.stem)||p.blankConfig.gradeSpec.blanks.length!==p.correctAnswer.length))return null;return {version:1,questionId:q.id,originalType:q.type,type:p.type,stem:p.stem,options:[...p.options],correctAnswer:[...p.correctAnswer],fillLevel:p.type==='fill'?p.fillLevel:'standard',fillVariantKey:p.fillVariantKey||'',blankConfig:{ordered:!!p.blankConfig?.ordered,accepted:[...(p.blankConfig?.accepted||[])],gradeSpec:p.blankConfig?.gradeSpec?structuredClone(p.blankConfig.gradeSpec):null},why:String(p.why||'').slice(0,20000)}}
function capturePresentation(item){if(item.presentationSnapshot)return item.presentationSnapshot;let e=item.renderType==='fill'?resolveFillEntry(item.q,item.fillLevel,item.fillVariantKey):null;return item.presentationSnapshot={version:1,questionId:item.q.id,originalType:item.q.type,type:item.renderType,stem:fillStem(item.q,item.renderType,item.fillLevel,item.fillVariantKey),options:[...(item.optionOrder||item.q.options)],correctAnswer:[...questionAnswers(item.q,item.renderType,item.fillLevel,item.fillVariantKey)],fillLevel:item.fillLevel||'standard',fillVariantKey:item.fillVariantKey||'',blankConfig:{ordered:!!e?.ordered,accepted:[...(e?.accepted||[])],gradeSpec:e?.gradeSpec?structuredClone(e.gradeSpec):null},why:e?.why||''}}
function itemStem(item){return item.presentationSnapshot?.stem||fillStem(item.q,item.renderType,item.fillLevel,item.fillVariantKey)}
function itemAnswers(item){return item.presentationSnapshot?.correctAnswer||questionAnswers(item.q,item.renderType,item.fillLevel,item.fillVariantKey)}
function reviewRecord(item){return {questionId:item.q.id,wrongCredit:!!(item.wrongCredit||item.reviewSource?.wrongCredit),presentationSnapshot:capturePresentation(item),userAnswer:structuredClone(item.answer),isCorrect:!!item.correct,duration:num(item.timeMs,0),examKey:session?.finished&&session.kind==='exam'?reviewExamKey(session.paperId,session.resultTime):null}}
function historyReviewRecords(rec){return (rec?.ids||[]).map((id,i)=>({questionId:Number(id),wrongCredit:!!rec.questionTimes?.find(x=>x.id===Number(id))?.wrongCredit,examKey:reviewExamKey(rec.paperId,rec.time),presentationSnapshot:rec.presentationSnapshots?.[i],userAnswer:rec.userAnswers?.[i]??null,isCorrect:rec.questionTimes?.find(x=>x.id===Number(id))?.correct||false,duration:rec.questionTimes?.find(x=>x.id===Number(id))?.ms||0}))}
function restoredReviewItem(record){let q=ALL_Q.find(q=>q.id===Number(record.questionId));if(!q)return null;q=questionForSavedEdition(q,record.presentationSnapshot);let p=sanitizePresentation(record.presentationSnapshot,q),item=buildItems([q])[0];if(p)Object.assign(item,{renderType:p.type,fillLevel:p.fillLevel,fillVariantKey:p.fillVariantKey,optionOrder:[...p.options],presentationSnapshot:p});else item.legacyReview=true;item.reviewSource=record;return item}
function startReviewRecords(records,title){let seen=new Set(),items=records.filter(r=>!seen.has(r.questionId)&&seen.add(r.questionId)).map(restoredReviewItem).filter(Boolean);if(!items.length)return toast('没有需要复盘的题');let origin=capturePracticeFrame();closeEasterEgg();if(isTimedSession())pauseExamTimer();session={kind:'study',title,items,reviewMode:'presented',paperId:makePaperId(),started:Date.now(),finished:false,parentFrame:origin};session.presentedItems=items;current=0;initExamTimer();renderQuestion()}
function setReviewMode(mode){if(!session?.reviewMode||!['presented','original'].includes(mode)||mode===session.reviewMode)return;flushExamTimer();session._activeSince=null;if(mode==='original'){session.items=session.presentedItems.map(x=>{let q=x.q.archivedEdition?ALL_Q.find(row=>row.id===x.q.id):x.q,y=buildItems([q])[0];return {...y,reviewSource:x.reviewSource,checked:true,attemptRecorded:true,exposureRecorded:true,showExplanation:true,answer:['multiple','fill'].includes(q.type)?[...q.answers]:q.answers[0],correct:null}})}else session.items=session.presentedItems;session.reviewMode=mode;session._activeIndex=current;session._activeSince=mode==='presented'&&!document.hidden?performance.now():null;renderQuestion('preserve')}
function sessionReviewGroups(items){let timing=analyzeQuestionTimes(items),wrong=items.filter(x=>!x.correct),slow=items.filter(x=>x.correct&&(x.timeMs||0)>0).sort((a,b)=>(b.timeMs||0)-(a.timeMs||0)),high=slow.filter(x=>timing.highIds.includes(x.q.id)),ids=new Set([...wrong,...high].map(x=>x.q.id)),auxiliary=items.filter(x=>!ids.has(x.q.id)&&(x.assistedResult||['hesitant','guess'].includes(x.confidence)));return {wrong,slow,high,queue:[...wrong,...high,...auxiliary]}}
function reviewCurrentQuestion(id,trigger){let origin=capturePracticeFrame(trigger);startReviewRecords(session.items.filter(x=>x.q.id===id).map(reviewRecord),'本场单题复盘');session.parentFrame=origin;persistPractice()}
function reviewHistoryPaper(i){let origin=readCrossBankLearningOrigin()||capturePracticeFrame();if(BANK_RUNTIME){localStorage.setItem('shenrenliu_learning_return_v1',JSON.stringify(origin));if(BANK_RUNTIME.routeHistory(i,'reviewHistoryPaper',{returnLearning:'1'}))return}startReviewRecords(historyReviewRecords(S.history?.[i]),'历史试卷复盘');session.parentFrame=origin;persistPractice()}
function wrongReviewRecords(ids){return ids.map(id=>{
 const wrong=S.wrong[id],q=ALL_Q.find(row=>row.id===id),p=wrong?.lastPresentation;
 if(questionForSavedEdition(q,p)?.archivedEdition)return {questionId:id,userAnswer:wrong.lastUserAnswer,updatedEdition:true};
 return {questionId:id,presentationSnapshot:p,userAnswer:wrong?.lastUserAnswer??null};
})}

function sanitizeHistory(v){if(!Array.isArray(v))return [];return (window.EXAM_HISTORY_CORE?.retain(v)||v.slice(0,50)).map(x=>{x=x&&typeof x==='object'?x:{};let rawIds=Array.isArray(x.ids)?x.ids:[],rawTypes=Array.isArray(x.renderTypes)?x.renderTypes:rawIds.map(id=>ALL_Q.find(q=>q.id===Number(id))?.type),rawLevels=Array.isArray(x.fillLevels)?x.fillLevels:rawIds.map(()=>'standard'),rawKeys=x.fillVariantKeys,keysValid=rawKeys===undefined||(Array.isArray(rawKeys)&&rawKeys.length===rawIds.length),seen=new Set(),tuples=[],paperDamaged=!!x.paperDamaged||!keysValid||(rawIds.length>0&&(rawTypes.length!==rawIds.length||rawLevels.length!==rawIds.length));for(let i=0;i<rawIds.length;i++){let id=Number(rawIds[i]),q=questionForSavedEdition(ALL_Q.find(z=>z.id===id),x.presentationSnapshots?.[i],rawTypes[i],x.optionOrders?.[i]),renderType=rawTypes[i],fillLevel=renderType==='fill'?rawLevels[i]:'standard';if(!VALID_IDS.has(id)||seen.has(id)||!validatePaperItem(q,renderType,fillLevel)){paperDamaged=true;continue}seen.add(id);let raw=Array.isArray(x.optionOrders?.[i])?x.optionOrders[i].map(v=>correctedQuestionText(q,v)):q.options,optionOrder=raw.length===q.options.length&&raw.every(o=>q.options.includes(o))&&new Set(raw).size===raw.length?[...raw]:[...q.options];let fillVariantKey=keysValid&&rawKeys!==undefined?rawKeys[i]:'';if(fillVariantKey==null)fillVariantKey='';if(typeof fillVariantKey!=='string'||fillVariantKey!==''&&(renderType!=='fill'||!validFillVariantKey(q,fillLevel,fillVariantKey))){paperDamaged=true;fillVariantKey=''}tuples.push({id,renderType,fillLevel,optionOrder,fillVariantKey,presentationSnapshot:sanitizePresentation(x.presentationSnapshots?.[i],q),userAnswer:sanitizeSavedAnswer(q,renderType,x.userAnswers?.[i],fillLevel)})}let ids=tuples.map(z=>z.id),renderTypes=tuples.map(z=>z.renderType),fillLevels=tuples.map(z=>z.fillLevel),optionOrders=tuples.map(z=>z.optionOrder),fillVariantKeys=tuples.map(z=>z.fillVariantKey);let rec={reviewEvidence:x.reviewEvidence!==false&&Array.isArray(x.userAnswers)&&x.userAnswers.length===rawIds.length,examScope:Array.isArray(x.examScope)?x.examScope.filter(id=>typeof id==='string'&&/^[a-z0-9_-]{1,48}$/.test(id)).slice(0,32):undefined,paperNotes:!paperDamaged&&Array.isArray(x.paperNotes)&&x.paperNotes.length===rawIds.length?x.paperNotes.map(cleanPaperNote):undefined,bankIds:BANK_RUNTIME?BANK_RUNTIME.bankIdsFor(ids):[],time:num(x.time,0),mode:currentModeTitle(x.mode||'模拟考试').slice(0,50),displayTitle:String(x.displayTitle||'').slice(0,60),note:String(x.note||'').slice(0,500),examMode:String(x.examMode||'').slice(0,20),questionType:['single','multiple','judge','fill'].includes(x.questionType)?x.questionType:'',fillLevel:x.fillLevel==='enhanced'?'enhanced':'standard',count:num(x.count,0,ALL_Q.length),correct:num(x.correct,0,ALL_Q.length),score:num(x.score,0,100),durationMs:num(x.durationMs,0,86400000),avgMs:num(x.avgMs,0,86400000),highCount:num(x.highCount,0,ALL_Q.length),highIds:validIdList(x.highIds),typeTimes:x.typeTimes&&typeof x.typeTimes==='object'?Object.fromEntries(Object.entries(x.typeTimes).map(([k,n])=>[String(k).slice(0,20),num(n,0,86400000)])): {},questionTimes:Array.isArray(x.questionTimes)?x.questionTimes.slice(0,ALL_Q.length).map(z=>({id:VALID_IDS.has(Number(z?.id))?Number(z.id):0,type:String(z?.type||'').slice(0,10),ms:num(z?.ms,0,86400000),wrongCredit:!!z?.wrongCredit,correct:!!z?.correct,answered:z?.answered!==false,assisted:!!z?.assisted,responseStatus:['attempted','seen-unanswered','unreached'].includes(z?.responseStatus)?z.responseStatus:'legacy',confidencePhase:z?.confidencePhase==='before'?'before':'legacy',confidence:['sure','hesitant','guess'].includes(z?.confidence)?z.confidence:''})).filter(z=>z.id):[],learningPolicyVersion:x.learningPolicyVersion===2?2:1,completionEvidence:x.completionEvidence!==false&&Array.isArray(x.questionTimes)&&x.questionTimes.length===rawIds.length&&x.questionTimes.every(z=>typeof z?.answered==='boolean'),paperId:String(x.paperId||'').slice(0,80),paperDamaged,ids,renderTypes,fillLevels,optionOrders,fillVariantKeys,presentationSnapshots:tuples.map(z=>z.presentationSnapshot),userAnswers:tuples.map(z=>z.userAnswer),blankResults:tuples.map((z,i)=>{let spec=z.presentationSnapshot?.blankConfig?.gradeSpec;try{return spec?gradeItem({presentationSnapshot:z.presentationSnapshot},z.userAnswer).blankResults:null}catch(e){return null}})};return {...rec,...historyTimeAnalysis(rec)}})}
function sanitizeLastSession(x){if(!x||typeof x!=='object'||!compatibleSessionSchema(x)||x.kind!=='exam'||!Array.isArray(x.ids)||!x.ids.length||x.ids.length>ALL_Q.length)return null;let {bankVersion:legacyBankVersion,...snapshot}=x;snapshot.title=currentModeTitle(snapshot.title);let ids=x.ids.map(Number);if(ids.some(id=>!VALID_IDS.has(id))||new Set(ids).size!==ids.length||!Array.isArray(x.renderTypes)||x.renderTypes.length!==ids.length||!Array.isArray(x.fillLevels)||x.fillLevels.length!==ids.length||!Array.isArray(x.answers)||x.answers.length!==ids.length)return null;let answers=[],orders=[],keys=[],answerMeta=[];let rawKeys=x.fillVariantKeys;if(rawKeys!==undefined&&(!Array.isArray(rawKeys)||rawKeys.length!==ids.length))return null;for(let i=0;i<ids.length;i++){let q=questionForSavedEdition(ALL_Q.find(z=>z.id===ids[i]),x.presentationSnapshots?.[i],x.renderTypes[i],x.optionOrders?.[i]),t=x.renderTypes[i],l=t==='fill'?x.fillLevels[i]:'standard';if(!validatePaperItem(q,t,l))return null;let key=rawKeys?.[i]??'';if(typeof key!=='string'||key!==''&&(t!=='fill'||!validFillVariantKey(q,l,key)))return null;if(!key&&t==='fill')key=fallbackFillVariantKey(q,l,x.paperId||ids.join('-'));keys.push(key);answers.push(sanitizeSavedAnswer(q,t,x.answers[i],l));let raw=Array.isArray(x.optionOrders?.[i])?x.optionOrders[i].map(v=>correctedQuestionText(q,v)):q.options;if(raw.length!==q.options.length||raw.some(o=>!q.options.includes(o))||new Set(raw).size!==raw.length)raw=q.options;orders.push([...raw]);let m=x.answerMeta?.[i]||{};let confidence=['sure','hesitant','guess'].includes(m.confidence)?m.confidence:'';answerMeta.push({visited:!!m.visited,confidencePhase:m.confidencePhase==='before'?'before':'legacy',assisted:!!m.assisted,revealed:!!m.revealed,confidence,attemptRecorded:!!m.attemptRecorded,checked:!!m.checked,correct:typeof m.correct==='boolean'?m.correct:null,lowConfidenceContribution:!!m.lowConfidenceContribution&&!!m.attemptRecorded&&m.correct===true&&['hesitant','guess'].includes(confidence)})}let rawTimes=Array.isArray(x.timeMs)?x.timeMs:[];return {...snapshot,appVersion:APP_VERSION,schemaVersion:SESSION_SCHEMA_VERSION,bankSchemaVersion:BANK_SCHEMA_VERSION,answerMeta,ids,answers,presentationSnapshots:ids.map((id,i)=>sanitizePresentation(x.presentationSnapshots?.[i],ALL_Q.find(q=>q.id===id))),optionOrders:orders,fillVariantKeys:keys,fillLevels:ids.map((_,i)=>x.renderTypes[i]==='fill'?x.fillLevels[i]:'standard'),current:Math.floor(num(x.current,0,ids.length-1)),timeMs:ids.map((_,i)=>num(rawTimes[i],0,86400000)),totalActiveMs:num(x.totalActiveMs,0,86400000),started:num(x.started,0),strict:!!x.strict,rotationRecorded:!!x.rotationRecorded,paperId:String(x.paperId||'').slice(0,80)}}
function schemaVersionOf(d){if(d.schemaVersion===undefined)return 1;if(typeof d.schemaVersion!=='number'||!Number.isInteger(d.schemaVersion)||d.schemaVersion<1)throw Error('备份版本字段不兼容');if(d.schemaVersion>STORE_SCHEMA_VERSION)throw Error('该备份来自更高版本，请先升级题库程序');return d.schemaVersion}
function sanitizeSettings(v,base){let d=v&&typeof v==='object'&&!Array.isArray(v)?v:{},ratios=[10,15,20,25],raw=num(d.defaultFillRatio??base.defaultFillRatio,0,30),defaultFillRatio=ratios.reduce((a,b)=>Math.abs(b-raw)<Math.abs(a-raw)?b:a,ratios[0]),m=d.lastBackupMetrics&&typeof d.lastBackupMetrics==='object'?d.lastBackupMetrics:{};return {collectionBanks:sanitizeCollectionBanks(d.collectionBanks),contentTopics:sanitizeContentTopics(d.contentTopics),thinkBeforeSelect:d.thinkBeforeSelect===true,reciteAnswers:d.reciteAnswers==='always'?'always':'manual',allModesOpen:d.allModesOpen===true,theme:['light','dark'].includes(d.theme)?d.theme:base.theme,watermark:['both','cn','en','off'].includes(d.watermark)?d.watermark:base.watermark,defaultFillRatio,shuffleOptions:d.shuffleOptions===true,eggMuted:d.eggMuted===true,searchMode:d.searchMode==='practice'?'practice':'reference',homeShortcuts:normalizeShortcuts(d.quickEntryCustomized===false?DEFAULT_SHORTCUTS:d.homeShortcuts),quickEntryCustomized:Array.isArray(d.homeShortcuts)&&d.quickEntryCustomized!==false,quickEntryMigration:d.quickEntryMigration===QUICK_ENTRY_MIGRATION_KEY?QUICK_ENTRY_MIGRATION_KEY:'',lastBackup:num(d.lastBackup,0),backupDismissedUntil:num(d.backupDismissedUntil,0),lastBackupMetrics:{examsSchema:m.examsSchema===2?2:1,answers:num(m.answers,0,1e12),exams:num(m.exams,0,1e9),wrong:num(m.wrong,0,ALL_Q.length),favorites:num(m.favorites,0,ALL_Q.length)}}}
function sanitizeAggregate(v){let d=v&&typeof v==='object'&&!Array.isArray(v)?v:{},base=emptyAggregate(),safeStats=o=>o&&typeof o==='object'&&!Array.isArray(o)?o:{};return {...base,totalExams:num(d.totalExams,0,1e9),totalAnswers:num(d.totalAnswers,0,1e12),totalCorrect:num(d.totalCorrect,0,1e12),totalStudyMs:num(d.totalStudyMs,0,1e15),highestScore:num(d.highestScore,0,100),recentScores:Array.isArray(d.recentScores)?d.recentScores.slice(-20).map(x=>num(x,0,100)):[],byType:safeStats(d.byType),byQuestion:safeKeyObject(d.byQuestion,x=>({attempts:num(x?.attempts,0,1e9),correct:num(x?.correct,0,1e9),wrong:num(x?.wrong,0,1e9),totalMs:num(x?.totalMs,0,1e15)})),byTag:safeStats(d.byTag),weeks:safeStats(d.weeks)}}
// Deduplicate identical snapshots on disk; backups stay self-contained.
function packStore(value){if(window.BANK_CORE)return JSON.stringify(BANK_CORE.pack(value));let catalog=[],seen=new Map(),intern=p=>{if(!p)return null;let key=JSON.stringify(p);if(!seen.has(key)){seen.set(key,catalog.length);catalog.push(p)}return {$presentation:seen.get(key)}};return JSON.stringify({...value,presentationCatalog:catalog},(key,v)=>key==='presentationSnapshots'&&Array.isArray(v)?v.map(intern):key==='lastPresentation'?intern(v):v)}
function unpackStore(value){if(window.BANK_CORE)return BANK_CORE.unpack(value);if(!value||!Array.isArray(value.presentationCatalog))return value;const catalog=value.presentationCatalog,restore=p=>p&&Number.isInteger(p.$presentation)?catalog[p.$presentation]||null:p;let raw={...value};raw.history=(Array.isArray(value.history)?value.history:[]).map(r=>({...r,presentationSnapshots:Array.isArray(r.presentationSnapshots)?r.presentationSnapshots.map(restore):undefined}));if(raw.lastSession)raw.lastSession={...raw.lastSession,presentationSnapshots:Array.isArray(raw.lastSession.presentationSnapshots)?raw.lastSession.presentationSnapshots.map(restore):undefined};if(raw.recentSessions)raw.recentSessions=raw.recentSessions.map(row=>row.kind==='exam'?{...row,snapshot:{...row.snapshot,presentationSnapshots:row.snapshot?.presentationSnapshots?.map(restore)}}:row);if(raw.wrong)raw.wrong=Object.fromEntries(Object.entries(raw.wrong).map(([id,w])=>[id,{...w,lastPresentation:restore(w?.lastPresentation)}]));delete raw.presentationCatalog;return raw}
function hydrateStore(raw={}){raw=unpackStore(raw);let base=freshDefaultStore(),d=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{};schemaVersionOf(d);let recent=Array.isArray(d.examRotation?.recent)?d.examRotation.recent.slice(-10).map(validIdList):[],history=sanitizeHistory(d.history),lastSession=sanitizeLastSession(d.lastSession),aggregateStats=sanitizeAggregate(d.aggregateStats),settings=sanitizeSettings(d.settings,base.settings);aggregateStats.totalExams=Math.max(aggregateStats.totalExams,history.length,num(d.examRotation?.round,0,1e9));if(settings.lastBackupMetrics.examsSchema!==2){settings.lastBackupMetrics.exams=settings.lastBackup?aggregateStats.totalExams:0;settings.lastBackupMetrics.examsSchema=2}if(d.lastSession&&!lastSession)DATA_WARNINGS.push('检测到未完成考试数据不完整，已忽略该场考试，其他学习数据不受影响。');if(history.some(x=>x.paperDamaged))DATA_WARNINGS.push('部分历史试卷数据不完整，已保留成绩并停止该卷重做。');return {...base,schemaVersion:STORE_SCHEMA_VERSION,favorites:validIdList(d.favorites),wrong:safeKeyObject(d.wrong,x=>({count:num(x?.count??x?.wrongTotal,0,99999),wrongTotal:num(x?.wrongTotal??x?.count,0,99999),wrongStreak:num(x?.wrongStreak,0,9999),lastWrong:num(x?.lastWrong??x?.last,0),lastCorrect:num(x?.lastCorrect,0),independentCorrectStreak:num(x?.independentCorrectStreak,0,9999),assistedCorrect:num(x?.assistedCorrect,0,99999),guessedPapers:Array.isArray(x?.guessedPapers)?[...new Set(x.guessedPapers.filter(k=>typeof k==='string'&&k.length<=112))]:[],updatedAt:num(x?.updatedAt,0),recentResult:String(x?.recentResult||'').slice(0,24),corrected:!!x?.corrected,lastPresentation:sanitizePresentation(x?.lastPresentation,ALL_Q.find(q=>q.id===x?.lastPresentation?.questionId)),lastUserAnswer:typeof x?.lastUserAnswer==='string'||Array.isArray(x?.lastUserAnswer)?x.lastUserAnswer:null})),mastery:safeKeyObject(d.mastery,x=>['mastered','fuzzy','new'].includes(x)?x:''),reviewFlags:safeKeyObject(d.reviewFlags,x=>num(x,0)),reviewNotes:safeKeyObject(d.reviewNotes,x=>({reason:String(x?.reason||'').slice(0,60),note:String(x?.note||'').slice(0,1000),time:num(x?.time,0)})),pendingPractice:safeKeyObject(d.pendingPractice,x=>({status:x?.status==='seen-unanswered'?'seen-unanswered':'unreached',time:num(x?.time,0)})),seen:safeKeyObject(d.seen,x=>num(x,0)),learning:safeKeyObject(d.learning,x=>({attempts:num(x?.attempts,0,99999),correct:num(x?.correct,0,99999),wrong:num(x?.wrong,0,99999),streak:num(x?.streak,0,9999),totalMs:num(x?.totalMs,0,1e12),timedAttempts:num(x?.timedAttempts,0,99999),assistedCorrect:num(x?.assistedCorrect,0,99999),lowConfidenceCorrect:num(x?.lowConfidenceCorrect,0,99999),totalExposure:num(x?.totalExposure,0,999999),regularExposure:num(x?.regularExposure,0,999999),fillExposure:num(x?.fillExposure,0,999999),lastSeenRound:num(x?.lastSeenRound,0,999999),last:num(x?.last,0),due:num(x?.due,0),understanding:['clear','review'].includes(x?.understanding)?x.understanding:'',understandingAt:num(x?.understandingAt,0)})),history,learningPlans:hydratePlans(d.learningPlans),easterEggs:sanitizeEggState(d.easterEggs),difficultyProgress:sanitizeDifficultyProgress(d.difficultyProgress),openStudy:sanitizeOpenStudy(d.openStudy),aggregateStats,examRotation:{round:num(d.examRotation?.round,0,999999),recent,usage:safeKeyObject(d.examRotation?.usage,x=>num(x,0,999999)),lastSeenRound:safeKeyObject(d.examRotation?.lastSeenRound,x=>num(x,0,999999))},settings,lastSession,recentSessions:sanitizeRecentSessions(d.recentSessions),recentSessionsMigrated:d.recentSessionsMigrated===true}}
function hydratePlans(raw){if(!raw)return {};const clean=window.STUDY_PLAN_CORE?.sanitize(raw)||raw;if(Object.keys(clean).length!==Object.keys(raw).length){try{localStorage.setItem(STORE_KEY+'_invalid_plans_backup',JSON.stringify(raw))}catch(_){}DATA_WARNINGS.push('部分学习计划格式异常，已保留原始副本；其他学习记录不受影响。')}return clean;}
function loadStore(){try{return hydrateStore(BANK_RUNTIME?BANK_RUNTIME.readStore():JSON.parse(localStorage.getItem(STORE_KEY)||'{}'))}catch(e){storeReadError=e;if(e.name==='SyntaxError')try{const raw=localStorage.getItem(STORE_KEY);if(raw)localStorage.setItem(STORE_KEY+'_corrupt_backup',raw)}catch(_){}if(BANK_RUNTIME){if(BANK_RUNTIME.storage)BANK_RUNTIME.storage.blocked=true;throw e}DATA_WARNINGS.push('学习记录暂时无法读取，已暂停保存以保护原记录。请先导出备份后重试。');return freshDefaultStore()}}
function saveStore(urgent=false){if(storeReadError){window.LOCAL_MODE?.storageError(storeReadError,'读取已有记录');return false}if(saveDebounceTimer){clearTimeout(saveDebounceTimer);saveDebounceTimer=null}try{if(BANK_RUNTIME)BANK_RUNTIME.persistStore(S);else localStorage.setItem(STORE_KEY,packStore(S))}catch(e){if(e.name!=='WorkspaceConflict')window.LOCAL_MODE?.storageError(e,'写入学习记录');toast(e.name==='WorkspaceConflict'?e.message:(window.LOCAL_MODE?.failureMessage(e)||'保存失败：请先导出学习备份'));return false} window.LOCAL_MODE?.saved();window.CLOUD_SYNC?.changed(urgent!==true&&view==='question'&&session&&!session.finished?{paperId:session.paperId,index:current}:undefined);updateWatermark();return true;}
function queueSave(){if(saveDebounceTimer)clearTimeout(saveDebounceTimer);saveDebounceTimer=setTimeout(saveStore,350)}
function esc(s=''){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function normalizeOcrText(v=''){let s=String(v);s=s.replace(/\(（/g,'（').replace(/）\)/g,'）').replace(/〔（/g,'（').replace(/〔/g,'（');s=s.replace(/（\s*）\s*[）)]/g,'（ ）').replace(/[（(]\s*（\s*）/g,'（ ）');s=s.replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g,'$1').replace(/\s+([，。；：？！])/g,'$1');return s}
function displayText(v=''){return normalizeOcrText(v)}
function normalizeSearchText(v=''){let normalized=normalizeOcrText(String(v).normalize('NFKC')).toLowerCase().replace(/\s+/g,' ').trim();return {normalized,compact:normalized.replace(/\s+/g,'')}}
function searchTextMatches(text,query){let hay=normalizeSearchText(text),kw=typeof query==='string'?normalizeSearchText(query):query;return !!kw.normalized&&(hay.normalized.includes(kw.normalized)||hay.compact.includes(kw.compact))}
function questionSearchFields(q){let texts=[q.sourceQuestionId||q.id,q.originalNumber||'',q.originalLabel||'',q.bankName||'',q.contentGroupName||'',q.stem,...q.options,...q.answers,...q.tags];for(const entry of [FILL_BANK[q.id],ENHANCED_FILL_BANK[q.id]])if(entry)for(const variant of entry.variants||[entry])texts.push(variant.stem||'',...(variant.answers||[]));return texts}
function auditQuestionBank(){if(BANK_RUNTIME)return BANK_RUNTIME.audit();let errors=[],ids=new Set,allowed=new Set(['single','multiple','judge']),residue=/(正确答案|正确等完|正确等罕|正确到衬|正确从\s*#|\|\s*$|无估|牌斜|炸贴|翘边突(?!出)|用族|不期营|电亲|账短|周转条类|肥和|手棍|【|】)/;if(Q.length!==507)errors.push(`题目总数应为507，实际为${Q.length}`);for(const q of Q){if(!Number.isInteger(q.id)||ids.has(q.id))errors.push(`题号${q.id}重复或无效`);ids.add(q.id);if(!allowed.has(q.type))errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}题型无效`);if(!q.stem||!Array.isArray(q.options)||!q.options.length||!Array.isArray(q.answers)||!q.answers.length)errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}字段不完整`);if(q.type==='single'&&q.answers.length!==1)errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}单选答案数不是1`);if(q.type==='judge'&&(q.answers.length!==1||!['对','错'].includes(q.answers[0])))errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}判断答案异常`);if(q.answers.some(a=>!q.options.includes(a)))errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}答案不在选项中`);if(new Set(q.options).size!==q.options.length)errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}存在重复选项`);if(q.sourceAnswerCount!=null&&q.sourceAnswerCount!==q.answers.length)errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}答案数与原图复核数不一致`);if([q.stem,...q.options].some(x=>residue.test(String(x))))errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}仍含答案标记或OCR残字`);let pages=q.sourceImages||[q.sourceImage];if(!pages.length||pages.some(x=>!Number.isInteger(x)||x<1||x>111))errors.push(`${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}原题页码异常`)}let locks={137:['针脚无歪斜'],142:['无翘边突出'],160:['与自己无关'],166:['锤子或撬棍'],200:['肥皂'],403:['矛盾'],434:['规定用途'],437:['不期望情况'],457:['电闸上挂牌'],501:['账簿记录'],505:['周转箱类']};for(const [id,words] of Object.entries(locks)){let q=ALL_Q.find(x=>x.id===Number(id)),text=[q?.stem,...(q?.options||[])].join('');if(!q||words.some(w=>!text.includes(w)))errors.push(`#${id}复核文字锁异常`)}return errors}
const BANK_AUDIT_ERRORS=auditQuestionBank();
function blankCount(v=''){return (displayText(v).match(/[（(]\s*[）)]/g)||[]).length}
function fillEntry(q,level='standard'){if(!q)return null;if(q.type==='fill'){if(level==='ultra')return null;return {stem:q.stem,answers:q.answers,ordered:true,accepted:[],why:q.explanation||'',gradeSpec:{...structuredClone(q.blankGrading),stem:q.stem,sourceQuestionIds:[q.id]}};}if(level==='ultra'){let spec=ULTRA_BY_ID[q.id];return spec?{stem:spec.stem,answers:spec.blanks.map(x=>x.canonical),accepted:[],why:spec.why,gradeSpec:spec}:null}return level==='enhanced'?(ENHANCED_FILL_BANK[q.id]||FILL_BANK[q.id]||null):(FILL_BANK[q.id]||null)}
function variantOrder(q,level='enhanced'){let variants=fillEntry(q,level)?.variants;if(!Array.isArray(variants)||!variants.length)return [];let keys=variants.map(v=>v.key),seed=hashSeed(`fill-variant-v1:${q.id}`);for(let i=keys.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;let j=seed%(i+1);[keys[i],keys[j]]=[keys[j],keys[i]]}return keys}
function validFillVariantKey(q,level,key){let entry=fillEntry(q,level);return entry?.variants?.length?typeof key==='string'&&entry.variants.some(v=>v.key===key):key===''||key==null}
function fallbackFillVariantKey(q,level,paperId=''){let order=variantOrder(q,level);return order.length?order[hashSeed(`fill-legacy-v1:${paperId}:${q.id}`)%order.length]:''}
function nextFillVariantKey(q,level){let order=variantOrder(q,level);return order.length?order[Math.floor(num(S.learning[q.id]?.fillExposure,0,999999))%order.length]:''}
function assignFillVariantKeys(items){for(const item of items){if(item.renderType!=='fill'){item.fillVariantKey='';continue}if(!validFillVariantKey(item.q,item.fillLevel,item.fillVariantKey))item.fillVariantKey=nextFillVariantKey(item.q,item.fillLevel);else item.fillVariantKey=item.fillVariantKey||''}return items}
function resolveFillEntry(q,level='standard',variantKey=''){let entry=fillEntry(q,level);if(!entry?.variants?.length)return entry;let variant=entry.variants.find(v=>v.key===variantKey);return variant?{...entry,...variant}:null}
function allowsDerivedFill(bankId){return !bankId||bankId==='hos_2026'||bankId==='sinotruk_culture_2025_official'}
function hasFillMaterial(q,level){const entry=fillEntry(q,level);return !!(entry?.stem||entry?.variants?.length)}
function isFillEligible(q,level='standard'){return (q.type==='fill'||allowsDerivedFill(q.bankId))&&hasFillMaterial(q,level)}
function questionAnswers(q,renderType=q.type,level='standard',variantKey=''){let entry=renderType==='fill'?resolveFillEntry(q,level,variantKey):null;if(renderType==='fill'&&fillEntry(q,level)?.variants?.length&&!entry)return [];return (entry?.answers||q.answers||[]).map(displayText)}
function auditFillBanks(){
  if(BANK_RUNTIME)return BANK_RUNTIME.audit();
  let errors=[],standardIds=Object.keys(FILL_BANK),enhancedIds=Object.keys(ENHANCED_FILL_BANK),full={...FILL_BANK,...ENHANCED_FILL_BANK},dynamicIds=Object.keys(ENHANCED_FILL_BANK).filter(id=>ENHANCED_FILL_BANK[id].variants),variantCount=0;
  if(standardIds.length!==104)errors.push(`标准填空应为104题，实际为${standardIds.length}`);
  if(enhancedIds.length!==104)errors.push(`增强独立填空应为104题，实际为${enhancedIds.length}`);
  if(Object.keys(full).length!==208)errors.push(`增强填空应为208题，实际为${Object.keys(full).length}`);
  for(const [id,e] of Object.entries(full)){
    let q=ALL_Q.find(x=>x.id===Number(id));if(!q){errors.push(`#${id}填空原题不存在`);continue}
    if(e.originType&&e.originType!==q.type)errors.push(`#${id}原题类型不匹配`);
    if(e.variants){
      if(!Array.isArray(e.variants)||!e.variants.length)errors.push(`#${id}轮换版本缺失`);
      let keys=new Set;for(const v of e.variants||[]){variantCount++;if(!v.key||keys.has(v.key))errors.push(`#${id}轮换key重复或为空`);keys.add(v.key);if((v.stem?.match(/______/g)||[]).length!==1)errors.push(`#${id}/${v.key}空位数量异常`);if(!Array.isArray(v.answers)||v.answers.length!==1||!v.answers[0]||/以上都是|以上都对/.test(v.answers[0]))errors.push(`#${id}/${v.key}答案异常`);if(!Array.isArray(v.accepted)||!v.accepted.length)errors.push(`#${id}/${v.key}容错答案缺失`)}
    }else{let answers=e.answers||q.answers;if(!e.stem||!e.stem.includes('______'))errors.push(`#${id}填空题干异常`);if(!Array.isArray(answers)||!answers.length)errors.push(`#${id}填空答案缺失`);if(q.type==='judge'&&answers?.some(x=>x==='对'||x==='错'))errors.push(`#${id}判断改填空仍使用对错答案`)}
  }
  if(dynamicIds.length!==18||variantCount!==60)errors.push(`轮换填空应为18题60版本，实际${dynamicIds.length}题${variantCount}版本`);
  for(const id of [176,378,397,418,431,450,473])if(ENHANCED_FILL_BANK[id])errors.push(`#${id}不应在增强填空池`);
  for(const id of [27,28,97,103,105,107,247,254,258,259,260,261,266,268,272,290,308])if(!ENHANCED_FILL_BANK[id])errors.push(`#${id}应在增强填空池`);
  if(ENHANCED_FILL_BANK[168]?.answers?.join()!=='60N·m'||ENHANCED_FILL_BANK[462]?.answers?.join()!=='5Why'||ENHANCED_FILL_BANK[474]?.answers?.join()!=='环境')errors.push('上一轮填空质量修订被覆盖');
  return errors
}
const FILL_AUDIT_ERRORS=auditFillBanks();BANK_AUDIT_ERRORS.push(...FILL_AUDIT_ERRORS);
function rotationState(){S.examRotation=S.examRotation||{round:0,recent:[],usage:{},lastSeenRound:{}};S.examRotation.lastSeenRound=S.examRotation.lastSeenRound||{};return S.examRotation}
function duplicateKey(id){if(BANK_RUNTIME)return BANK_RUNTIME.duplicateKey(id);return ULTRA_CONCEPT_BY_ID[id]?.knowledgeKey||DUPLICATE_GROUP_BY_ID[id]||`Q${id}`}
function rotationRanks(){let r=rotationState(),rounds=r.recent||[];return {r,recent10:rounds.slice(-10)}}
function learningPriority(q){let l=S.learning[q.id]||{},w=S.wrong[q.id]||{},now=Date.now(),attempts=l.attempts||0,accuracy=attempts?(l.correct||0)/attempts:0,avg=l.timedAttempts?l.totalMs/l.timedAttempts:0;return (w.wrongTotal||w.count||0)*18+(w.wrongStreak||0)*35+(l.assistedCorrect||0)*14+(l.lowConfidenceCorrect||0)*12+(avg>=30000?18:0)+(l.due&&l.due<=now?25:0)+(1-accuracy)*10}
function rankedCandidates(pool,balanced=false){let {r,recent10}=rotationRanks(),round=r.round||0;return pool.map(q=>{let used=num(r.usage[q.id],0),last=num(r.lastSeenRound[q.id],0),gap=last?round-last:999,recencyPenalty=last?Math.max(0,11-gap)*30:0,exposurePenalty=used*100,learn=balanced?learningPriority(q):0,random=Math.random();return {q,score:exposurePenalty+recencyPenalty-learn,random}}).sort((a,b)=>a.score-b.score||a.random-b.random)}
function coveragePick(pool,n,blocked=new Set(),balanced=false){let blockedGroups=new Set([...blocked].map(duplicateKey)),out=[];for(const x of (BANK_RUNTIME?BANK_RUNTIME.balance(rankedCandidates(pool.filter(q=>!blocked.has(q.id)),balanced)):rankedCandidates(pool.filter(q=>!blocked.has(q.id)),balanced))){let g=duplicateKey(x.q.id);if(blockedGroups.has(g))continue;out.push(x.q);blockedGroups.add(g);if(out.length>=n)break}return out}
function pickRealRegular(type,n,blocked){return coveragePick(Q.filter(q=>q.type===type&&objectiveReady(q)),n,blocked)}
function recordExamRotation(items){let r=rotationState(),ids=[...new Set(items.map(x=>x.q.id))];r.round++;r.recent=[...(r.recent||[]),ids].slice(-10);for(const id of ids){r.usage[id]=(r.usage[id]||0)+1;r.lastSeenRound[id]=r.round;let item=items.find(x=>x.q.id===id);if(!item?.visited&&!hasAnsweredValue(item?.answer))continue;let l=S.learning[id]||(S.learning[id]={attempts:0,correct:0,wrong:0,streak:0,totalMs:0,timedAttempts:0,assistedCorrect:0,lowConfidenceCorrect:0,totalExposure:0,regularExposure:0,fillExposure:0,lastSeenRound:0,last:0,due:0});l.totalExposure++;if(item?.renderType==='fill')l.fillExposure++;else l.regularExposure++;l.lastSeenRound=r.round}saveStore()}
function typeName(t){return t==='single'?'单选题':t==='multiple'?'多选题':t==='judge'?'判断题':'填空题'}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function hashSeed(v){let h=2166136261;for(const c of String(v)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
function stableOptionOrder(q,seed){if(q.preserveOptionOrder)return [...q.options];let a=[...q.options],state=hashSeed(`${seed}:${q.id}`);for(let i=a.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;let j=state%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function applyOptionOrders(items,seed){for(const item of items)item.optionOrder=S.settings.shuffleOptions&&item.renderType!=='fill'?stableOptionOrder(item.q,seed):[...item.q.options];return items}
function toast(msg){let e=document.createElement('div');e.className='toast';e.textContent=msg;document.body.append(e);setTimeout(()=>e.remove(),1800)}
function saveSeen(id){S.seen[id]=Date.now();if(session?.kind!=='exam')queuePracticeSave()}
function normalizeAnswerSymbols(v=''){return String(v).normalize('NFKC').replace(/[•∙・]/g,'·').replace(/([nN])\s*[.·]\s*m/gi,'N·m').replace(/[−–—]/g,'-').replace(/(\d)\s*[~～]\s*(\d)/g,'$1-$2').replace(/(\d)\s*(?:至|到)\s*(\d)/g,'$1-$2').replace(/(\d)\s*[xX×*]\s*(\d)/g,'$1×$2')}
function cleanAns(a){return normalizeAnswerSymbols(a).replace(/^[A-F][\.．、]\s*/i,'').replace(/\s+/g,'').replace(/[“”"'‘’。.!！?？,，、;；:：()（）\[\]【】]/g,'').toLowerCase()}
function arrayEq(a,b){return a.length===b.length&&a.every(x=>b.includes(x))}
function fillTokens(s){return String(s||'').split(/[、,，;；\n\/]+/).map(cleanAns).filter(Boolean)}
function stripFillFraming(v){return v.replace(/^(正确答案是|正确答案为|答案是|答案为|应填写|应填入|应为|填写|填入)/,'')}
function containsEveryAnswerExactly(raw,answers){let rest=stripFillFraming(cleanAns(raw));for(const expected of [...answers].map(cleanAns).sort((a,b)=>b.length-a.length)){let at=rest.indexOf(expected);if(at<0)return false;rest=rest.slice(0,at)+rest.slice(at+expected.length)}return rest.length===0}
function itemGradeSpec(item){if((item?.renderType||item?.presentationSnapshot?.type)!=='fill')return null;return item?.presentationSnapshot?.blankConfig?.gradeSpec||resolveFillEntry(item?.q,item?.fillLevel,item?.fillVariantKey)?.gradeSpec}
function gradeItem(item,answer){let spec=itemGradeSpec(item);if(!spec)return null;let valid=Array.isArray(answer)&&answer.length===spec.blanks.length&&answer.every(x=>typeof x==='string');return ULTRA_CORE.grade(spec,valid?answer:spec.blanks.map(()=>''))}
function answerCorrect(item,answer){try{const q=item?.q;if(!validatePaperItem(q,item?.renderType,item?.renderType==='fill'?item?.fillLevel:'standard'))return false;if(item.renderType==='fill'){let entry=item.presentationSnapshot?{...item.presentationSnapshot.blankConfig}:resolveFillEntry(q,item.fillLevel,item.fillVariantKey);if(!entry)return false;let spec=item.presentationSnapshot?.blankConfig?.gradeSpec||entry.gradeSpec;if(spec)return gradeItem(item,answer).wholeCorrect;if(typeof answer!=='string')return false;let raw=answer,accepted=entry.accepted||[];if(accepted.some(x=>cleanAns(x)===cleanAns(raw)))return true;let exp=itemAnswers(item);if(entry.ordered)return stripFillFraming(cleanAns(raw))===exp.map(cleanAns).join('');return containsEveryAnswerExactly(raw,exp)}if(item.renderType==='multiple'){if(!Array.isArray(answer)||answer.some(x=>typeof x!=='string'))return false;let got=[...new Set(answer.map(cleanAns))].sort(),exp=q.answers.map(cleanAns).sort();return arrayEq(got,exp)}if(typeof answer!=='string')return false;return cleanAns(answer)===cleanAns(q.answers[0]||'')}catch(e){return false}}
function formatDuration(ms=0){let sec=Math.max(0,Math.round(ms/1000)),h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`}
function formatQTime(ms=0){let sec=Math.max(0,Math.round(ms/1000));return sec<60?`${sec}秒`:`${Math.floor(sec/60)}分${String(sec%60).padStart(2,'0')}秒`}
function isActiveExam(){return !!(session&&session.kind==='exam'&&!session.finished)}
function isTimedSession(){return !!(session&&session.items?.length&&session.kind!=='fillStudy'&&session.reviewMode!=='original'&&!session.finished)}
function initExamTimer(){if(!isTimedSession())return;session.totalActiveMs=0;session.items.forEach(x=>{capturePresentation(x);x.timeMs=0});session._activeIndex=current;session._activeSince=document.hidden?null:performance.now();startTimerTicker()}
function planNow(){return window.BEIJING_CLOCK?.now?.()||Date.now()}
function accruePlanTime(elapsed){
 const p=S.learningPlans?.[session?.planId],C=window.STUDY_PLAN_CORE;
 if(!C||!p?.dailyMinutes||!session.planRoundDay||elapsed<=0)return;
 const day=session.planRoundDay,at=planNow(),end=Date.parse(C.add(day,1)+'T00:00:00+08:00');
 const duration=Math.max(0,elapsed-Math.max(0,at-end));
 p.studyTime||={};const rounds=p.studyTime[day]||={};
 const before=rounds[session.paperId]||0;
 rounds[session.paperId]=before+Math.min(duration,C.remainingMs(p,day));
 if(Math.floor(before/15000)!==Math.floor(rounds[session.paperId]/15000))queueSave();
}
function planLimitReached(){
 const p=S.learningPlans?.[session?.planId],C=window.STUDY_PLAN_CORE;
 if(!p||!C)return false;
 const day=C.today(planNow());
 if((day<=p.end||session.planRoundDay===day)&&(!session.planRoundDay||session.planRoundDay===day)&&C.remainingMs(p,day)>0)return false;
 if(persistPractice()){
  stopTimerTicker();session=null;window.STUDY_PLANS.detail(p.id);
  toast(day>p.end?'已到计划截止日，本轮进度已保存。':C.remainingMs(p,day)<=0?'已用完今天的计划时间，本轮进度已保存。':'已跨入新的一天，请按今天的任务继续。');
 }
 return true;
}
function flushExamTimer(){if(!isTimedSession()||session._activeSince==null)return;let now=performance.now(),d=Math.max(0,now-session._activeSince);session.totalActiveMs=(session.totalActiveMs||0)+d;accruePlanTime(d);let item=session.items[session._activeIndex];if(item&&!item.checked)item.timeMs=(item.timeMs||0)+d;session._activeSince=now}
function pauseExamTimer(persist=true){if(!isTimedSession())return;flushExamTimer();session._activeSince=null;if(persist){if(isActiveExam())saveSession(false);else saveStore()}updateTimerUI()}
function resumeExamTimer(){if(!isTimedSession()||document.hidden)return;session._activeIndex=current;session._activeSince=performance.now();updateTimerUI()}
function liveTotalMs(){if(!isTimedSession())return session?.totalActiveMs||0;let v=session.totalActiveMs||0;if(session._activeSince!=null)v+=Math.max(0,performance.now()-session._activeSince);return v}
function liveQuestionMs(){if(!session)return 0;let item=session.items[current],v=item?.timeMs||0;if(isTimedSession()&&session._activeSince!=null&&session._activeIndex===current&&!item?.checked)v+=Math.max(0,performance.now()-session._activeSince);return v}
function updateTimerUI(){if(session?.planId&&view==='question'){flushExamTimer();if(planLimitReached())return;}let a=$('#examTimer'),b=$('#questionTimer'),c=$('#examTimerSide');if(a)a.textContent=formatDuration(liveTotalMs());if(b)b.textContent=formatQTime(liveQuestionMs());if(c)c.textContent=formatDuration(liveTotalMs())}
function startTimerTicker(){stopTimerTicker();timerTicker=setInterval(updateTimerUI,500);updateTimerUI()}
function stopTimerTicker(){if(timerTicker){clearInterval(timerTicker);timerTicker=null}}
function switchQuestion(i){
 if(!session||i<0||i>=session.items.length)return;
 closeEasterEgg();
 const leavingFill=session.items[current]?.renderType==='fill';
 if(isTimedSession())flushExamTimer();
 current=i;
 if(isTimedSession()){
  session._activeIndex=current;
  session._activeSince=document.hidden?null:performance.now();
 }
 renderQuestion('question',true);
 if(isActiveExam()){
  if(leavingFill)saveSession(false);else saveExamChoice();
 }
}
async function copyText(text){try{if(navigator.clipboard&&window.isSecureContext){await navigator.clipboard.writeText(text);return true}}catch(e){}try{let t=document.createElement('textarea');t.value=text;t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();let ok=document.execCommand('copy');t.remove();return ok}catch(e){return false}}
async function shareSite(){if(location.protocol==='file:'){alert('当前是手机本地文件版，无法生成别人可直接访问的网页链接。正式部署成网址后，这个按钮会直接调出系统分享面板，可选择微信、QQ等应用。');return}let url=location.href.split('#')[0];if(location.hostname==='huahai061x-ship-it.github.io'){let entry=new URL('https://huahai061x-ship-it.github.io/ShenRenLiu/latest.html');entry.search=new URL(url).search;entry.searchParams.delete('entry');url=entry.href}let data={title:'神人刘题库训练站',text:'神人刘题库训练站：刷题、模拟考试、错题和计时分析',url};try{if(navigator.share){await navigator.share(data);return}}catch(e){if(e&&e.name==='AbortError')return}if(await copyText(url))toast('题库链接已复制，可粘贴到微信或QQ');else prompt('复制下面的题库链接：',url)}
function detectMobilePlatform(ua=navigator.userAgent){if(/iPhone|iPad|iPod/i.test(ua)||/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1)return 'ios';let s=String(ua||''),l=s.toLowerCase();if(/micromessenger|\bqq\//i.test(s)||/qqbrowser/.test(l)&&/micromessenger|mqqbrowser/.test(l))return 'webview';if(/openharmony|harmonyos|hmos/i.test(s))return 'harmony';if(/huaweibrowser/i.test(s))return 'huawei';if(/android/i.test(s))return 'android';return 'desktop'}

function currentInstallState(){return window.PWA_INSTALL?.state||{prompt:null,installed:false,controlled:!!navigator.serviceWorker?.controller,manifestOK:false}}
function updateInstallUI(){let p=currentInstallState(),installed=p.installed||window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone,b=$('#installButton');if(b){b.disabled=!!p.busy;b.setAttribute?.('aria-label',installed?'已安装':p.prompt?'尝试安装':'安装到桌面');let label=b.querySelector?.('span');if(label)label.textContent=installed?'已安装':p.prompt?'尝试安装':'安装指引'}let modal=$('#installModal');if(modal&&!modal.classList.contains('hidden'))showInstallGuide(detectMobilePlatform())}
function updatePwaNotice(){window.PWA_INSTALL?.renderReleaseNote?.();let p=currentInstallState(),available=!!p.updateAvailable,notice=$('#pwaUpdateNotice');notice?.classList.toggle('hidden',true);let button=$('#siteUpdateButton'),status=$('#siteUpdateStatus');if(button){button.disabled=!!p.checking;button.textContent=available?'↻ 发现新版本':p.checking?'↻ 正在检查…':'↻ 检查更新';button.setAttribute?.('aria-busy',String(!!p.checking))}if(status){status.textContent=p.updateMessage||'自动检查已开启';status.title=status.textContent;status.dataset.state=p.updateStatus||'idle'}let dialog=$('#requiredUpdate');if(!available&&dialog?.open)dialog.close();if(available&&dialog?.showModal&&!dialog.open){if(isTimedSession())pauseExamTimer();dialog.showModal()}let text=$('#pwaUpdateText');if(text)text.textContent=available?'新版已就绪，请立即更新后继续使用。':''}
async function checkSiteUpdate(){if(!window.PWA_INSTALL?.checkUpdate)return toast('更新服务尚未就绪，请重新打开在线网址');if(currentInstallState().updateAvailable){updatePwaNotice();return}await window.PWA_INSTALL.checkUpdate({manual:true});updatePwaNotice();if(!currentInstallState().updateAvailable)toast(currentInstallState().updateMessage||'检查已结束')}
function prepareRequiredPwaUpdate(){if(isActiveExam())return saveSession();if(session&&session.kind!=='exam'&&view==='question'&&!persistPractice())return false;return saveStore()}
function applyPwaUpdate(){let button=$('#requiredUpdateButton'),status=$('#requiredUpdateStatus');if(button)button.disabled=true;if(status)status.textContent='正在保存学习记录并更新，请稍候…';let ok=window.PWA_INSTALL?.requestUpdate();if(ok===false){if(button)button.disabled=false;if(status)status.textContent='学习记录尚未保存成功，请先导出备份，并查看保存诊断后重试。'}return ok}
function cancelExamSubmit(){let dialog=$('#submitConfirm');dialog?.close?.();if(session)session.pendingSubmission=false;resumeExamTimer()}
function confirmExamSubmit(){if(!isActiveExam()||!session.pendingSubmission)return;$('#submitConfirm')?.close?.();session.pendingSubmission=false;submitExam(true)}
function answerDisplay(answer){return hasAnsweredValue(answer)?(Array.isArray(answer)?answer.join('；'):String(answer)):'未作答'}

function installChecks(){let p=currentInstallState();return [{label:'HTTPS / 安全连接',ok:location.protocol==='https:'||window.isSecureContext},{label:'Manifest',ok:p.manifestOK,note:p.manifestError||(!p.manifestOK?'正在检查安装清单与图标':'路径和PNG图标已验证')},{label:'Service Worker 控制当前页面',ok:!!navigator.serviceWorker?.controller,note:p.swError||(!navigator.serviceWorker?.controller?'页面尚未受控，请稍候或重新打开':'当前页面已受控')},{label:'一键安装状态',ok:!!p.prompt||p.installed||!!window.matchMedia?.('(display-mode: standalone)').matches,note:p.installed||window.matchMedia?.('(display-mode: standalone)').matches?'已安装':p.prompt?'可直接安装':'浏览器暂未提供一键安装事件，可使用浏览器菜单'}]}
function closeInstallGuide(){$('#installModal')?.classList.add('hidden')}
async function copyInstallUrl(){let ok=await copyText(location.href.split('#')[0]);toast(ok?'当前题库网址已复制':'复制失败，请长按地址栏复制')}
function showInstallGuide(platform){let names={webview:'微信 / QQ 内置浏览器',ios:'iPhone / iPad（Safari）',harmony:'鸿蒙系统 / 华为浏览器',huawei:'华为浏览器',android:'Android 浏览器',desktop:'当前浏览器'},intro='',steps=[];if(platform==='ios'){intro='请在Safari中打开本站。网站无法代替系统创建桌面图标。';steps=['点击Safari分享按钮','选择“添加到主屏幕”','确认名称后点“添加”','若找不到入口，检查是否使用Safari、系统限制或受管设备策略']}else if(platform==='webview'){intro='内置浏览器通常不能安装，请先选择“在浏览器打开”，再使用系统浏览器、Chrome 或华为浏览器。';steps=['打开右上角菜单','选择“在浏览器打开”','进入系统浏览器后再次点“安装”','完成后回到系统桌面查看图标']}else if(platform==='harmony'||platform==='huawei'){intro='华为官方说明适用于手机和平板；不同设备菜单可能略有差异，请以实际显示为准。';steps=['HarmonyOS 5.0 以下：浏览器 ∷ → 添加至 → 桌面','HarmonyOS 5.0 及以上：浏览器 ∷ → 添加至桌面 → 右上角 √','若版本无法可靠识别，请依次寻找上述两种入口','若没有桌面选项，检查浏览器版本与桌面快捷方式权限；可先添加书签，不保证所有设备支持','添加后回到系统桌面查看图标']}else if(platform==='android'){intro='移动浏览器不一定支持桌面安装；页面不能强制创建图标。若菜单没有下面的选项，可复制网址到支持安装的Chrome/Edge，或保留浏览器书签。换浏览器前请迁移学习数据。';steps=['打开浏览器菜单（⋮ 或 ≡）','选择“安装应用”或“添加到主屏幕”','确认系统提示','回到系统桌面查看图标']}else{intro='浏览器暂未提供一键安装事件，不代表安装资格损坏。下方会实际检查安装清单、PNG图标与页面控制状态。';steps=['Edge：地址栏安装图标，或 ⋯ → 应用 → 安装此站点为应用','Chrome：地址栏安装图标，或 ⋮ → 投放、保存和分享 → 安装此网页为应用','若已经安装，请使用原桌面或开始菜单入口；卸载后可重新访问安装','完成考试后若仍显示旧版，请关闭所有本站窗口，再重新打开']};let checks=installChecks().map(x=>`<div class="install-check ${x.ok?'ok':''}"><b>${x.ok?'✓':'○'} ${esc(x.label)}</b><br><small>${esc(x.note||(x.ok?'已就绪':'当前未检测到'))}</small></div>`).join('');$('#installGuideBody').innerHTML=`<div class="backup-actions"><button class="btn small" onclick="showInstallGuide('huawei')">华为／鸿蒙</button><button class="btn small" onclick="showInstallGuide('android')">安卓手机／平板</button><button class="btn small" onclick="showInstallGuide('ios')">iPhone／iPad</button><button class="btn small" onclick="showInstallGuide('desktop')">电脑</button></div><h3>${esc(names[platform]||names.desktop)}</h3><p>${esc(intro)}</p><ol class="install-steps">${steps.map(x=>`<li>${esc(x)}</li>`).join('')}</ol><div class="install-checks">${checks}</div><button class="btn primary" onclick="copyInstallUrl()">复制当前题库网址</button>`;$('#installModal').classList.remove('hidden')}
async function installApp(){let p=currentInstallState();if(p.installed||window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone){toast('题库已安装，请从桌面应用打开');return}if(location.protocol==='file:'){alert('本地文件不能触发标准 PWA 安装，需要使用 HTTPS 网址打开；本地刷题功能仍可正常使用。');return}if(p.prompt){const result=await window.PWA_INSTALL.promptInstall();toast(result==='accepted'?'已确认安装，等待浏览器完成':result==='dismissed'?'浏览器未完成安装，请查看设备专用指引':result==='installed'?'题库已安装':'浏览器暂未提供安装弹窗');if(result==='accepted'||result==='installed'||result==='busy')return}showInstallGuide(detectMobilePlatform());window.PWA_INSTALL?.inspectManifest()}
function installPressFeedback(){
 const interactive='button,a[href],summary,[role="button"],input[type="button"],input[type="submit"],input[type="reset"]';
 let active=null,releaseTimer=null,cancelledTap=null;
 function clear(){
  clearTimeout(releaseTimer);
  if(active){
   active.node.removeAttribute('data-pressing');
   if(active.choice)active.node.removeAttribute('data-choice-preview');
   active.previous?.removeAttribute('data-choice-preview');
   active=null;
  }
 }
 function press(event,id){
  cancelledTap=null;
  let node=event.target?.closest?.(interactive);
  if(!node){
   const label=event.target?.closest?.('label')||event.target?.labels?.[0];
   if(!label?.control?.matches('input[type="checkbox"]:enabled,input[type="radio"]:enabled'))return;
   node=label;
  }
  if(node.matches(':disabled,[aria-disabled="true"]'))return;
  clear();
  const direct=event.pointerType==='touch'||event.pointerType==='pen';
  const choice=direct&&node.matches('.options .option');
  const guardDrag=choice||direct&&node.tagName==='LABEL';
  const hit=node.contains(event.target)?node:event.target;
  active={node,hit,id,choice,x:event.clientX,y:event.clientY,bounds:guardDrag?hit.getBoundingClientRect():null};
  node.setAttribute('data-pressing','');
  if(choice){
   const multiple=!!node.closest('[data-input-kind="multiple"]'),selected=node.getAttribute('aria-pressed')==='true';
   if(!multiple&&!selected){
    active.previous=node.closest('.options').querySelector('.option[aria-pressed="true"]');
    active.previous?.setAttribute('data-choice-preview','off');
   }
   node.setAttribute('data-choice-preview',multiple&&selected?'off':'on');
  }
 }
 function release(id){
  if(active?.id!==id)return;
  if(!active.choice)return clear();
  active.node.removeAttribute('data-pressing');
  // Keep the preview until the native click commits, including across a frame boundary.
  // Some gestures end without a click. Their preview must also expire.
  releaseTimer=setTimeout(clear,200);
 }
 function cancelMovedPress(event){
  if(active?.id!==event.pointerId)return;
  const {bounds,x,y}=active,px=event.clientX,py=event.clientY;
  const outside=bounds&&(px<bounds.left||px>=bounds.right||py<bounds.top||py>=bounds.bottom);
  if(!outside&&Math.abs(px-x)<=10&&Math.abs(py-y)<=10)return;
  // Touch capture can send a click back to the original control after a short drag out.
  if(bounds)cancelledTap={node:active.hit,id:active.id};
  clear();
 }
 const passive={capture:true,passive:true};
 document.addEventListener('pointerdown',e=>{if(e.button===0&&e.isPrimary!==false)press(e,e.pointerId)},passive);
 document.addEventListener('pointermove',cancelMovedPress,passive);
 document.addEventListener('pointerup',e=>{cancelMovedPress(e);release(e.pointerId)},passive);
 document.addEventListener('click',e=>{
  if(cancelledTap&&e.isTrusted&&e.detail>0&&cancelledTap.node.contains(e.target)&&
     (e.pointerId===undefined||e.pointerId===cancelledTap.id)){
   cancelledTap=null;e.preventDefault();e.stopPropagation();return;
  }
  if(active?.choice&&active.node.contains(e.target))clear();
 },true);
 document.addEventListener('pointercancel',e=>{if(active?.id===e.pointerId)clear()},passive);
 document.addEventListener('keydown',e=>{if(!e.repeat&&(e.key===' '||e.key==='Enter'))press(e,e.key)},true);
 document.addEventListener('keyup',e=>release(e.key),true);
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
}
function armBackGuard(){try{history.pushState({srGuard:true},'',location.href)}catch(e){}}
const pageTrail=[];
let homePosition=null, homeTrigger=null, renderedHome=false;
// Measure the layout box so hover/press animations cannot accumulate scroll drift.
function homeLayoutTop(element){
 let top=0;
 for(let box=element;box;box=box.offsetParent)top+=box.offsetTop||0;
 return top;
}
function rememberHomePosition(){
 const recent=document.querySelector('.recent-activities');
 const pos={y:window.scrollY||0,recentOpen:recent?.open};
 if(homeTrigger?.isConnected){
  const rect=homeTrigger.getBoundingClientRect();
  if(rect.bottom>0&&rect.top<window.innerHeight){
   pos.action=homeTrigger.getAttribute('onclick');
   pos.offset=homeLayoutTop(homeTrigger)-pos.y;
  }
 }
 homePosition=pos;homeTrigger=null;
}
function restoreHomePosition(){
 if(!homePosition)return;
 const {action,offset,y}=homePosition;
 const anchor=action&&Array.from(document.querySelectorAll('.home-content [onclick]')).find(el=>el.getAttribute('onclick')===action&&el.getClientRects().length);
 window.scrollTo({top:anchor?homeLayoutTop(anchor)-offset:y,behavior:'instant'});
}
function rememberPage(key,restore){
 if(key==='home'){pageTrail.length=0;pageTrail.push({key,restore});return}
 const previous=pageTrail.findLastIndex? pageTrail.findLastIndex(entry=>entry.key===key):pageTrail.map(entry=>entry.key).lastIndexOf(key);
 if(previous>=0)pageTrail.length=previous;
 pageTrail.push({key,restore});
}
function currentOverlay(){
 const dialogs=[...document.querySelectorAll('dialog[open]')];
 return dialogs[dialogs.length-1]||[...document.querySelectorAll('.modal:not(.hidden)')].pop()||document.querySelector('#answerPanel.open');
}
function closeBackLayer(){
 const active=currentOverlay();if(!active)return false;
 if(active.tagName==='DIALOG'){
  const event=new Event('cancel',{cancelable:true});if(active.dispatchEvent(event)&&active.open)active.close();
 }else if(active.id==='answerPanel')toggleAnswerPanel(false);
 else if(active.id==='sourceModal')closeSource();
 else if(active.id==='transferModal')closeTransfer();
 else if(active.id==='installModal')closeInstallGuide();
 else if(active.id==='eggModal')closeEasterEgg();
 else active.classList.add('hidden');
 return true;
}
function syncBackGuard(){if(typeof history!=='undefined'&&!history.state?.srGuard&&(view!=='home'||currentOverlay()))armBackGuard()}
function initBackGuard(){
 if(backGuardReady)return;backGuardReady=true;
 try{history.replaceState({...history.state,srRoot:true},'',location.href)}catch{return}
 if('scrollRestoration' in history)history.scrollRestoration='manual';
 document.addEventListener('click',event=>{
  if(view==='home'){
   const control=event.target?.closest?.('.home-content [onclick]');
   if(control)homeTrigger=control;
  }
  if(!history.state?.srGuard)setTimeout(syncBackGuard,0);
 },true);
 window.addEventListener('popstate',navigateBack);
}
function navigateBack(){
  if(closeBackLayer()){syncBackGuard();return}
  if(view==='masteryMap'&&(mapPosition.area!==-1||mapPosition.filter!=='all'||mapPosition.bank)){
   renderMasteryMap('all',mapPosition.area!==-1||mapPosition.filter!=='all'?mapPosition.bank:'');return
  }
  if(view==='plans'&&$('#planPreview')?.children?.length){window.STUDY_PLANS?.invalidate();syncBackGuard();return}
  if(view==='eggAtlas'){returnFromEggAtlas(atlasOrigin);syncBackGuard();return}
  if(view==='gradedPaper'){session?.fromHistory?backToPaperList():returnFromGradedPaper();syncBackGuard();return}
  if(session?.parentFrame&&['question','practiceComplete'].includes(view)){returnToPracticeSource();syncBackGuard();return}
  if(view==='home'){if(history.state?.srRoot&&history.length>1)history.back();return}
  if(view==='question'&&session&&!session.finished){
   if(isTimedSession())pauseExamTimer(false);
   if(!saveCurrentProgress()){if(isTimedSession())resumeExamTimer();window.LOCAL_MODE?.showFailure?.();syncBackGuard();return}
  }
  if(view==='practiceComplete')clearPracticeSnapshot();
  if(isTimedSession())pauseExamTimer(false);stopTimerTicker();session=null;
  restorePreviousPage();syncBackGuard();
}
let currentPageKey='home';
function restorePreviousPage(){
 if(pageTrail[pageTrail.length-1]?.key===currentPageKey)pageTrail.pop();
 const previous=pageTrail[pageTrail.length-1];
 if(!previous)return renderHome();
 previous.restore();
 if(previous.setup){
  for(const {id,value,open} of previous.setup.controls){
   const el=document.getElementById(id);
   if(el){if(open!==undefined)el.open=open;else el.value=value}
  }
  const ticket=renderScrollTicket;
  requestAnimationFrame(()=>{if(ticket===renderScrollTicket)window.scrollTo({top:previous.setup.y,behavior:'instant'})});
 }
}
function hasPreviousMenu(){return pageTrail.length>1&&pageTrail[pageTrail.length-2].key!=='home'}
function sessionBackButton(){return !session?.parentFrame&&hasPreviousMenu()?'<button class="btn small" onclick="navigateBack()">返回上一页</button>':''}
function pageBackButton(homeLabel='返回',keepHome=false){
 const nested=hasPreviousMenu();
 const home=`<button class="btn" onclick="navHome()">${homeLabel}</button>`;
 if(!nested)return home;
 const back='<button class="btn" onclick="navigateBack()">返回上一页</button>';
 return keepHome?`<div class="q-actions">${back}${home}</div>`:back;
}
function enterPage(key,restore){
 const last=pageTrail[pageTrail.length-1];
 if(key!==currentPageKey&&last?.key===currentPageKey&&['realSetup','specialSetup','collectionSetup','practiceSetup'].includes(currentPageKey)){
  const controls=Array.from(document.querySelectorAll('#main select[id], #main input[type=number][id], #main details[id]'),el=>({id:el.id,value:el.value,open:el.open}));
  last.setup={controls,y:window.scrollY};
 }
 currentPageKey=key;rememberPage(key,restore);
}
function protectUnload(e){
 if(isActiveExam()){
  saveSession();
  if(!window.PWA_INSTALL?.state.reloadRequested){e.preventDefault();e.returnValue='';return ''}
  return;
 }
 if(session&&session.kind!=='exam'&&view!=='practiceComplete')persistPractice();
 else saveStore();
}


const knowledge=[
 {keys:['扭力扳手','力矩'],title:'扭矩工具',text:'扭力扳手的核心是按规定力矩进行紧固或复检。使用时通常要求受力平稳、工具与紧固件正确对中，并按校验/检定要求管理；达到设定值后应停止继续加力，避免过紧。'},
 {keys:['风扳机'],title:'风动工具',text:'风扳机用于快速预紧或紧固，必须按工艺规定选型并配套正确套筒。它不能替代扭力扳手的定量复检功能，持续冲击时间也应受控制。'},
 {keys:['随车单'],title:'随车单',text:'随车单与具体订单/车辆随行，用于承载装配、异常或后续处理等关联信息。记忆时把它理解成“跟着这台车走的记录载体”。'},
 {keys:['不合格品','不合格'],title:'不合格品控制',text:'不合格品管理的关键不是“先想办法继续生产”，而是先防止误用和混用。题库中的典型流程为隔离、标识、记录、审理、处置。'},
 {keys:['首件'],title:'首件管理',text:'首件检验的价值在于尽早发现换人、换料、换工装、设备调整等变化带来的系统性偏差，避免缺陷批量扩散。'},
 {keys:['质量检查点'],title:'质量检查点',text:'质量检查点强调把检验要求放到现场并可视化。题库相关内容包括检查点标识、检验文件、量检具、检验记录以及留存样件等。'},
 {keys:['4M1E','4M','变化点'],title:'4M1E变化点',text:'4M1E通常对应人（Man）、机（Machine）、料（Material）、法（Method）、环（Environment）。人员、设备、材料、方法或环境发生变化时，都可能带来质量波动，因此要进行变化点管理。'},
 {keys:['5S','整理','整顿'],title:'5S',text:'“整理”解决要与不要，“整顿”解决需要的物品放哪里、怎么快速找到。整顿强调定置、标识、取用方便和减少寻找时间，不要把“整理”和“整顿”的目的混在一起。'},
 {keys:['PDCA'],title:'PDCA循环',text:'PDCA按计划（Plan）—执行（Do）—检查（Check）—处置/改进（Act）循环推进。它不是一次性流程，而是持续改善、循环上升。'},
 {keys:['QC活动','QC小组'],title:'QC活动',text:'QC活动围绕问题选题、现状把握、目标设定、原因分析、对策与效果确认等步骤展开。题库第70题特别考查前四步的先后顺序。'},
 {keys:['标准作业','生产节拍','循环时间','作业顺序','标准手持'],title:'标准作业',text:'标准作业以人的动作为中心，常把生产节拍、作业顺序、标准手持作为关键要素。生产节拍回答“目标多久产一件”，循环时间回答“操作者完成一轮实际需要多久”，标准手持是维持节拍所需的最少在制品。'},
 {keys:['少人化','省人化'],title:'少人化与省人化',text:'少人化强调随生产量变化灵活配置最少人员；省人化更偏向通过改善或自动化减少人工作业。两者名称相近，是题库里的高频易混点。'},
 {keys:['自働化','自动化','均衡化'],title:'精益三概念',text:'自动化是设备代替人工作业；自働化强调把人的判断能力赋予设备，异常时能报警或停止；均衡化（平准化）则是把产品数量和种类尽量平均化生产。'},
 {keys:['MES'],title:'MES',text:'MES即制造执行系统，处在计划层与现场执行之间，关注从订单下达到产品完成过程中的执行、跟踪和现场资源状态。'},
 {keys:['BOM'],title:'BOM',text:'BOM是物料清单，用来描述一个最终产品由哪些零部件和原材料构成，以及数量等结构关系。'},
 {keys:['ERP'],title:'ERP',text:'ERP即企业资源计划，强调把财务、采购、生产、销售、库存等业务资源整合到统一管理平台。'},
 {keys:['TPM'],title:'TPM',text:'TPM强调全员参与的生产维护，目标是提高设备综合效率、减少故障和损失。题库还把设备点检、自主保养等内容与TPM联系起来。'},
 {keys:['点检','五定'],title:'设备点检',text:'点检是按规定项目和标准确认设备状态，常见“五定”包括定点、定法、定标、定期、定人。发现异常后应先消除异常并按要求确认设备状态，而不是凭经验带病运行。'},
 {keys:['KYT','危险预知'],title:'KYT',text:'KYT是危险预知训练，核心是作业前识别潜在危险、预测可能事故并形成预防措施，强调员工共同参与和现场纠正。'},
 {keys:['安全色','蓝色','红色'],title:'安全色',text:'安全色用于快速传递安全信息。题库中明确考到蓝色表示指令、必须遵守的约定；红色常用于禁止、停止或危险性更强的警示场景。'},
 {keys:['劳保','耳塞','安全帽','口罩'],title:'劳动防护',text:'劳保用品应根据岗位风险和作业内容配置，而不是凭个人感觉。噪声、粉尘、吊装等不同风险对应不同防护用品，进入生产区域前应按规定穿戴。'},
 {keys:['行车','吊装','吊具'],title:'吊装安全',text:'吊装作业强调额定能力、吊具状态和人员安全。不得超负荷、不明物不吊、吊物不得越过人员头顶；吊具出现裂纹、变形、凹槽等异常应按要求处理。'},
 {keys:['线束','管路'],title:'线束/管路装配',text:'线束和管路要做到走向合理、固定可靠、无干涉、无磨碰，并避开热源和尖锐部位。插接件要到位、可靠，装配后还要检查是否存在亏折、悬垂或交叉等问题。'},
 {keys:['防错'],title:'防错',text:'防错的目标是从设计和过程上避免错误发生，或在异常出现时立即识别并阻止继续流出。防错装置本身也需要点检，因为装置也可能失效。'},
 {keys:['纠正措施','预防措施','纠正是'],title:'纠正相关概念',text:'“纠正”侧重消除已经发现的不合格本身；“纠正措施”侧重消除导致不合格的原因，避免再次发生；“预防措施”针对潜在不合格或潜在不期望情况的原因。'},
 {keys:['看板'],title:'看板/目视化',text:'看板和可视化的核心是让生产状态、问题和需求一目了然，使现场人员能快速判断并采取行动。看板的发行数量和规则应随实际生产条件按制度调整。'},
 {keys:['七大浪费','浪费'],title:'七大浪费',text:'精益生产把不产生顾客价值的活动视为浪费。常见浪费包括等待、搬运、库存、不良/返修、过量生产、过度加工和多余动作等。'},
 {keys:['多技能','多能工'],title:'多技能工',text:'多技能工通过有计划的多岗位训练，使人员能在班组或产线内承担多个岗位，增强人员配置弹性，也是少人化的重要基础。'},
 {keys:['层级会议','一层级会议'],title:'层级会议',text:'层级会议用于逐级暴露和解决现场问题。一层级会议更贴近班组现场，通常围绕安全、质量关注点、生产任务等当班重点展开。'},
 {keys:['工装'],title:'工装管理',text:'工装要经过验证、点检/周检和必要的易损件管理。未经验证或验证不合格的工装不应投入生产；定位销、导套、定位块等易损件需按要求维护或更换。'},
 {keys:['ABS'],title:'ABS',text:'ABS的中文名称是防抱死制动系统。它通过防止制动时车轮完全抱死，帮助车辆保持一定的转向和稳定能力。'},
 {keys:['五大工具','APQP','PPAP','FMEA','SPC','MSA'],title:'质量五大工具',text:'汽车行业常说的质量五大工具为APQP、PPAP、FMEA、SPC、MSA。题库第130题直接考查这组缩写。'}
];
function matchedKnowledge(q){if(BANK_RUNTIME&&!BANK_RUNTIME.isHOS(q))return [];let t=q.stem+' '+q.options.join(' '),out=[];for(const k of knowledge){if(k.keys.some(x=>t.toLowerCase().includes(x.toLowerCase())))out.push(k);if(out.length>=2)break}return out}
function topicName(q){return (q.tags||[]).slice(0,2).join('、')||'现场管理'}
function genericSelectionReason(q,answers,know){let stem=displayText(q.stem),joined=answers.join('、');if(SELECTION_REASONS[q.id])return SELECTION_REASONS[q.id];if(/(日期|频次|责任单位|负责|标识线|代号|范围|期限|mm|\dT)/i.test(stem))return `“${joined}”是本题所依据的现场制度、工艺或编码中的明确要求。此类题的关键是把对象与规定值准确对应，实际执行仍以现场最新版文件为准。`;if(/(是指|称为|简称|定义|全称|中文名称)/.test(stem))return `题干给出的特征与“${joined}”的定义相符；其他相近概念只覆盖其中一部分，或适用对象不同。`;if(/(首先|第一时间|步骤|顺序|作业|操作|处理|使用)/.test(stem))return `“${joined}”能够满足题干所要求的操作顺序或控制目的，可先控制风险、质量状态或过程异常，避免问题继续扩大。`;if(know.length)return `选择“${joined}”的依据是：${know[0].text}`;return `题干考查${topicName(q)}中的具体要求。“${joined}”同时满足题干给出的对象、条件和目的，其他选项至少有一项关键限定不符合。`}
function trueJudgeReason(q,know){let tags=q.tags||[];if(JUDGE_REASONS[q.id])return JUDGE_REASONS[q.id];if(know.length)return `本题判“对”。判断依据是：${know[0].text}`;if(tags.includes('安全与劳保'))return '本题判“对”。题干要求针对作业危险源采取控制措施，能够降低人员受伤、误操作或事故扩大的风险。';if(tags.includes('质量管理'))return '本题判“对”。题干做法能够明确产品状态、保留过程证据或阻止不合格品继续流转，符合现场质量控制逻辑。';if(tags.includes('设备管理'))return '本题判“对”。按规定点检、停机、保养或确认设备状态，可以预防故障扩大并保证设备处于可用状态。';if(tags.includes('工具与装配'))return '本题判“对”。题干做法能够保护工具精度、保证装配一致性，并减少误用、磕碰或失效风险。';if(tags.includes('精益生产'))return '本题判“对”。题干做法围绕稳定流程、暴露问题和减少浪费展开，符合精益现场管理的基本逻辑。';if(tags.includes('生产与物流'))return '本题判“对”。题干要求能够保持生产与物料流转受控，使数量、状态和流向可识别、可追溯。';return '本题判“对”。题干中的对象、条件和动作能够完整对应，没有把适用范围扩大、缩小或省略关键步骤。'}
function optionReason(q,o,isCorrect,summary){let manual=OPTION_NOTES[q.id]?.[o];if(manual)return manual;let text=displayText(o);if(isCorrect)return `符合题干的关键条件。${fillEntry(q)?.why||summary}`;if(/以上都对|以上都是|全部正确/.test(text))return '只有在其余列项全部成立时才能选择该项；本题并不满足“全部成立”的条件。';if(/以上都不|都不正确|全部错误/.test(text))return '题目中存在符合要求的具体选项，因此不能作出“全部不正确”的判断。';if(/不用管|无所谓|随意|直接装|继续作业|继续生产|无需|不需要|大声咒骂|弄丢/.test(text))return '该做法绕过了标准作业、异常反馈或风险控制，可能让安全、质量或设备问题继续扩大。';if(/主任|班组长|质量|技术|部门|车间|个人|小组/.test(text)&&/(负责|反馈|报告|单位|人员|由|向)/.test(q.stem))return '责任主体与题目所述管理层级不匹配，不能替代规定的报告或处置责任人。';if(/[0-9]|每周|每天|每月|半年|黄色|红色|蓝色|白色/.test(text)&&/(日期|频次|间隔|代号|颜色|期限|mm|T)/i.test(q.stem))return '该数值、频次或标识与本题采用的工艺和管理标准不符。';if(/不属于|不包括|不正确|错误|不合适|不宜/.test(q.stem))return '该项正是题干要求识别的例外或错误做法，不能把它与其余合规项目混为一类。';return `该项与题干所限定的对象、条件或目的不完全一致，不能替代正确项“${questionAnswers(q).join('、')}”。`}
function objectiveAnalysis(q){return q.analysis||((!q.bankId||q.bankId==='hos_2026')?window.HOS_ANALYSIS?.[q.sourceQuestionId||q.id]:null)||null}
// Source verification and ability to grade the original answer are separate policies.
function objectiveNeedsReview(q){const a=objectiveAnalysis(q);return !!window.EXPLANATION_CORE&&a?.status!=='ready'||!!a&&a.status!=='ready'}
function sourceAnswerNeedsReview(q){
 if(q.type==='fill')return !!q.analysis&&q.analysis.status!=='ready';
 return objectiveNeedsReview(q);
}
function itemNeedsReview(item){
 if(item.paperNote?.status)return item.paperNote.status!=='ready';
 if(item.renderType==='fill'&&item.q.type!=='fill'){
  const entry=resolveFillEntry(item.q,item.fillLevel,item.fillVariantKey),saved=item.presentationSnapshot;
  if(entry?.answers||entry?.gradeSpec||saved?.blankConfig?.gradeSpec)return false;
  // A legacy snapshot may contain an independent key or evidence no longer in the bank.
  if(saved?.why&&saved.why!==entry?.why)return false;
  const answers=itemAnswers(item);
  if(!answers.length||answers.length!==item.q.answers.length||answers.some((a,i)=>a!==displayText(item.q.answers[i])))return false;
 }
 return sourceAnswerNeedsReview(item.q);
}
function questionAnswerNotice(item){
 const archived=item.q.archivedEdition?'本题已修订，保留本场旧题与答案。':'';
 if(!itemNeedsReview(item))return archived?`<div class="notice">${archived}</div>`:'';
 const canGrade=item.renderType==='fill'?itemAnswers(item).length>0:objectiveReady(item.q);
 const policy=canGrade?'按原题答案判分，正常记录学习与复习进度。':'缺少有效原答案，暂时无法判分。';
 return `<div class="notice danger-notice answer-review-notice"><b>答案待核验</b> · ${policy}${archived}</div>`;
}
function keyedOptionLabel(item){return itemNeedsReview(item)?'原题标注':'正确选项'}
function objectiveReady(q){return !!q&&['single','multiple','judge'].includes(q.type)&&Array.isArray(q.answers)&&q.answers.length>0&&Array.isArray(q.options)&&q.answers.every(a=>typeof a==='string'&&a.trim()&&q.options.some(o=>cleanAns(o)===cleanAns(a)))}
function structuredExplanation(q,renderType){let a=objectiveAnalysis(q);return {analysis:a||{topic:'解析尚未完成',why:'该旧题库未提供逐题核准的解释。请补充原始依据后再学习，系统不会以套话补造错因。',status:'missing'},summary:a?.why||'',correction:a?.correction||'',answers:[...q.answers],opts:q.type==='judge'?[]:q.options.map(o=>({text:o,ok:q.answers.includes(o),reason:a?.optionReasons?.[o]||'该选项的具体理由尚未提供。'})),know:[],memory:'',renderType}}
function explain(q,renderType=q.type,fillLevel='standard',fillVariantKey=''){if(renderType!=='fill'&&(window.EXPLANATION_CORE||BANK_RUNTIME))return structuredExplanation(q,renderType);if(BANK_RUNTIME&&!BANK_RUNTIME.isHOS(q)){let answers=questionAnswers(q,renderType,fillLevel,fillVariantKey),entry=renderType==='fill'?resolveFillEntry(q,fillLevel,fillVariantKey):null;let insight=q.bankId==='sinotruk_culture_2026'?window.CULTURE_INSIGHTS?.[q.sourceQuestionId]:null;return {summary:insight?insight[0]+'：'+insight[1]:entry?.why||q.explanation||SELECTION_REASONS[q.id]||'本题尚未提供核验解析，请以题库标准答案及原始资料为准。',correction:JUDGE_CORRECTIONS[q.id]||'',opts:renderType==='fill'||q.type==='judge'?[]:q.options.map(o=>({ok:q.answers.includes(o),text:o,reason:OPTION_NOTES[q.id]?.[o]||''})),know:[],memory:'先独立作答，再核对题库标准答案。',answers,renderType}};let know=matchedKnowledge(q),answers=questionAnswers(q,renderType,fillLevel,fillVariantKey),entry=renderType==='fill'?resolveFillEntry(q,fillLevel,fillVariantKey):null,summary='',correction='';if(q.type==='judge'&&renderType!=='fill'){if(q.answers[0]==='错'){correction=JUDGE_CORRECTIONS[q.id]||'题干存在不符合规定的表述，应去掉绝对化或省略关键条件的部分，并按现场标准改写。';summary=JUDGE_REASONS[q.id]||'本题判“错”。题干至少有一处做法、定义或适用条件与正确要求不一致；具体错误点和改正方法见下方。'}else summary=trueJudgeReason(q,know)}else summary=entry?.why||genericSelectionReason(q,answers,know);let opts=q.type==='judge'||renderType==='fill'?[]:q.options.map(o=>{let ok=q.answers.some(a=>cleanAns(a)===cleanAns(o));return {ok,text:displayText(o),reason:optionReason(q,o,ok,summary)}});let memory=renderType==='fill'?'遮住答案，按空格顺序完整写出关键词，再回看原题确认语境。':q.type==='multiple'?'把正确项按作业先后或检查对象整理成关键词组，复习时脱离选项完整说出。':q.type==='judge'?(q.answers[0]==='错'?'记住改正后的完整说法和错误原因，不要只背一个“错”字。':'把题干中的对象、条件和动作作为一条完整规则记忆。'):'把题干和答案连成一条完整规则，再到填空模式中主动回忆。';return {summary,correction,opts,know,memory,answers,renderType}}

function updateWatermark(){let e=$('#watermark');if(!e)return;let m=S.settings.watermark,text=m==='cn'?'神人刘':m==='en'?'SHENREN LIU':m==='off'?'':'神人刘 · SHENREN LIU',theme=S.settings.theme||'light';if(e.textContent!==text)e.textContent=text;if(document.documentElement.dataset.theme!==theme)document.documentElement.dataset.theme=theme}
const overviewCategories = {
 all: {label:'题库', description:'当前所选范围内的全部原题。', empty:'当前范围没有题目。'},
 seen: {label:'已练习', description:'进入过答题或背诵页面的题目都算已练习。每题只计一次。', empty:'当前范围还没有看过的题目。'},
 unseen: {label:'未覆盖', description:'当前范围内，还没有进入过答题或背诵页面的题目。', empty:'当前范围的题目都已看过。'},
 wrong: {label:'错题', description:'目前仍在错题本中的题目。', empty:'当前范围没有待纠正的错题。'},
 fav: {label:'收藏', description:'你在当前范围内收藏的题目。', empty:'当前范围还没有收藏。'},
 due: {label:'到期复习', description:'已到复习时间的题目，最早到期的排在前面。', empty:'当前范围暂无到期题目。'}
};
let overviewPosition = {key:'all', page:0};
function overviewLists(now=Date.now()){
 const lists={all:Q,seen:[],unseen:[],wrong:[],fav:[],due:[]};
 const favorites=new Set(S.favorites);
 for(const q of Q){
  lists[S.seen[q.id]?'seen':'unseen'].push(q);
  if(S.wrong[q.id]?.count>0)lists.wrong.push(q);
  if(favorites.has(q.id))lists.fav.push(q);
  const due=S.learning[q.id]?.due;
  if(due>0&&due<=now)lists.due.push(q);
 }
 return lists;
}
function overviewButtons(){
 const lists=overviewLists();
 return Object.entries(overviewCategories).map(([key,{label}])=>
  `<button type="button" data-status-key="${key}" onclick="openStatusDetail('${key}')" aria-label="${label}，${lists[key].length}题，查看明细">${label}<strong>${lists[key].length}</strong></button>`
 ).join('');
}
function overviewTime(time){
 return window.BEIJING_CLOCK?.format(time)||new Date(time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
}
function overviewRow(q,key){
 const l=S.learning[q.id]||{};
 const parts=[typeName(q.type)];
 if(key==='due')parts.push('到期 '+overviewTime(l.due));
 if(key==='seen'&&S.seen[q.id])parts.push('最近查看 '+overviewTime(S.seen[q.id]));
 if(l.attempts)parts.push('作答 '+l.attempts+' 次，答对 '+(l.correct||0)+' 次');
 else if(key==='seen')parts.push('尚无判分记录');
 if(key==='wrong'&&S.wrong[q.id]?.wrongTotal)parts.push('累计答错 '+S.wrong[q.id].wrongTotal+' 次');
 return `<li><div><small>${esc(BANK_RUNTIME?BANK_RUNTIME.label(q):'#'+q.id)} · ${esc(parts.join(' · '))}</small><p>${esc(displayText(q.stem))}</p></div><button class="btn small" type="button" onclick="reviewOne(${q.id})">练这道题</button></li>`;
}
function openStatusDetail(key,page=0){
 if(!Object.prototype.hasOwnProperty.call(overviewCategories,key))return;
 const now=Date.now(),lists=overviewLists(now),rows=lists[key],info=overviewCategories[key];
 if(key==='due')rows.sort((a,b)=>S.learning[a.id].due-S.learning[b.id].due);
 const size=20,pages=Math.max(1,Math.ceil(rows.length/size));
 page=Math.min(pages-1,Math.max(0,Math.floor(Number(page)||0)));
 overviewPosition={key,page};
 view='statusDetail';enterPage(view,()=>openStatusDetail(key,page));
 const pager=pages>1?`<nav class="search-pager" aria-label="题目列表翻页"><button class="btn" ${page?'':'disabled'} onclick="openStatusDetail('${key}',${page-1})">上一页</button><span>${page+1} / ${pages}</span><button class="btn" ${page+1<pages?'':'disabled'} onclick="openStatusDetail('${key}',${page+1})">下一页</button></nav>`:'';
 let rules='',next='';
 if(key==='due'){
  rules='<details class="notice"><summary>复习时间怎么算？</summary><p>从本次判分时刻起算。连续独立答对同一道题，第 1 至 6 次分别间隔 1、2、4、8、16、30 天，以后每次间隔 30 天。答错或看提示后答对，连续次数归零，24 小时后复习。答题前标记“犹豫”或“猜测”并独立答对，本次间隔最多 24 小时。</p><p>浏览、收藏和整题未答都不会安排新的复习时间。定制计划另有每日安排。</p></details>';
  if(!rows.length){
   const first=Q.reduce((min,q)=>{const time=S.learning[q.id]?.due;return time>now?Math.min(min,time):min},Infinity);
   next=Number.isFinite(first)?' 下一题到期时间（北京时间）为 '+overviewTime(first)+'。':' 完成一次判分作答后，这里会显示下次到期时间。';
  }
 }
 const scope=[BANK_RUNTIME?.exportBankSummary()||'HOS 应知应会',contentTopicName()].join(' · ');
 const list=rows.length?`<ul class="overview-rows panel">${rows.slice(page*size,(page+1)*size).map(q=>overviewRow(q,key)).join('')}</ul>`:`<p class="panel pad">${esc(info.empty+next)}</p>`;
 app(`<div class="section-title"><div><h2>${info.label} · ${rows.length} 题</h2><p>${esc(scope)}</p></div>${pageBackButton("返回首页")}</div><p class="muted">${info.description}</p>${rules}${list}${pager}`);
}
function backupMetrics(){let ag=S.aggregateStats||emptyAggregate();return {answers:num(ag.totalAnswers,0),exams:num(ag.totalExams,0),examsSchema:2,wrong:Object.values(S.wrong||{}).filter(x=>x&&((x.count||0)>0||(x.wrongTotal||0)>0)).length,favorites:(S.favorites||[]).length}}
function backupReminder(){if(window.QBANK_CLOUD_CONFIG?.enabled)return '';let now=Date.now(),m=backupMetrics(),last=S.settings.lastBackup||0,b=S.settings.lastBackupMetrics||{},active=m.answers>=20||m.exams>=2||m.wrong>=5||m.favorites>=5;if(!active||now<(S.settings.backupDismissedUntil||0))return '';let overdue=last&&now-last>7*86400000,changed=(m.exams-(b.exams||0)>=3)||(m.wrong-(b.wrong||0)>=5)||(m.favorites-(b.favorites||0)>=5);if(last&&!overdue&&!changed)return '';let message=last?'你的学习记录已有较多新增内容，建议导出一次，避免浏览器数据丢失。':'你已经产生了较多学习记录，但还没有备份，建议现在导出一次。';return `<div class="panel backup-reminder"><div><b>💾 数据备份提醒</b><span>${message}</span></div><div><button class="btn primary" onclick="${BANK_RUNTIME?'BANK_RUNTIME.openBackup()':'exportData()'}">立即备份</button><button class="btn" onclick="dismissBackupReminder()">稍后提醒</button></div></div>`}
function backupStatusText(){return S.settings.lastBackup?`上次备份：${new Date(S.settings.lastBackup).toLocaleDateString()}`:'从未备份：尚未备份'}
let renderScrollTicket=0;
// Answer-card position is owned by the current paper, independently of page scrolling.
function rememberSheetPosition(element){if(!element?.isConnected||!session||element?.closest?.('#answerPanel')?.dataset.paper!==session.paperId)return;session.sheetScrollTop=element.scrollTop;session.sheetPositionSaved=true;}
function captureSheetPosition(){const panel=$('#answerPanel'),sheet=panel?.querySelector?.('.answer-sheet');if(panel?.dataset.paper===session?.paperId&&sheet){rememberSheetPosition(sheet);return panel.classList.contains('open');}return false;}
function restoreSheetPosition(open=false){const owner=session,ticket=renderScrollTicket;requestAnimationFrame(()=>{if(owner!==session||ticket!==renderScrollTicket||view!=='question')return;const panel=$('#answerPanel'),sheet=panel?.querySelector?.('.answer-sheet');if(!sheet)return;if(owner.sheetPositionSaved)sheet.scrollTop=owner.sheetScrollTop||0;else if(owner.items.length>100&&sheet.clientHeight)locateCurrentSheetQuestion();if(open&&window.matchMedia('(max-width:600px)').matches){panel.classList.add('open');$('.sheet-backdrop')?.classList.add('open');document.body.classList.add('sheet-open');}});}
const SHEET_GROUP_SIZE=50;
let sheetWindow={};
function currentSheetGroup(){return Math.floor(current/SHEET_GROUP_SIZE)}
function sheetCells(group){
 const first=session.items.length>100?group*SHEET_GROUP_SIZE:0;
 const items=session.items.length>100?session.items.slice(first,first+SHEET_GROUP_SIZE):session.items;
 return items.map((item,i)=>sheetItemMarkup(item,first+i,session.kind==='fillStudy')).join('');
}
function answerSheetMarkup(){
 if(sheetWindow.items!==session.items||sheetWindow.current!==current){
  const group=currentSheetGroup();
  if(sheetWindow.items===session.items&&session.items.length>100&&group!==sheetWindow.group){
   session.sheetPositionSaved=false;session.sheetScrollTop=0;
  }
  sheetWindow={items:session.items,current,group};
 }
 const groups=Math.ceil(session.items.length/SHEET_GROUP_SIZE);
 const selector=session.items.length>100?`<label class="sheet-range">题号范围<select onchange="changeSheetGroup(Number(this.value))">${Array.from({length:groups},(_,i)=>`<option value="${i}" ${i===sheetWindow.group?'selected':''}>${i*SHEET_GROUP_SIZE+1}–${Math.min((i+1)*SHEET_GROUP_SIZE,session.items.length)} 题</option>`).join('')}</select></label>`:'';
 return selector+`<div class="answer-sheet" onscroll="rememberSheetPosition(this)">${sheetCells(sheetWindow.group)}</div>`;
}
function changeSheetGroup(group){
 const sheet=$('#answerPanel .answer-sheet'),select=$('#answerPanel .sheet-range select');
 if(!sheet||!select||!Number.isInteger(group)||group<0||group*SHEET_GROUP_SIZE>=session.items.length)return;
 sheetWindow.group=group;select.value=String(group);sheet.innerHTML=sheetCells(group);sheet.scrollTop=0;rememberSheetPosition(sheet);
}
function locateCurrentSheetQuestion(){if(session?.items.length>100&&sheetWindow.group!==currentSheetGroup())changeSheetGroup(currentSheetGroup());const sheet=$('#answerPanel .answer-sheet'),item=sheet?.querySelector?.('.sheet-item.current');if(!sheet||!item)return;const a=sheet.getBoundingClientRect(),b=item.getBoundingClientRect();sheet.scrollTop=Math.max(0,sheet.scrollTop+b.top-a.top-(sheet.clientHeight-b.height)/2);rememberSheetPosition(sheet);}
function sheetItemMarkup(item,index,isFillStudy){const m=S.mastery[item.q.id],mastered=m==='mastered',completed=isFillStudy?!!item.viewed:isQuestionComplete(item),graded=item.checked&&typeof item.correct==='boolean',state=graded?(item.correct?'correct':'wrong'):completed?'answered':'unanswered',labels={correct:'答对',wrong:'答错',answered:isFillStudy?'已看':'已答待判',unanswered:isFillStudy?'未看':'未答'},mastery=mastered?'已掌握':m==='fuzzy'?'不熟，仍属未掌握':m==='new'?'未掌握':'未标记，仍属未掌握';return `<button class="sheet-item ${index===current?'current':''} ${completed?'done':'unanswered'} ${graded?state:''}" data-answer-state="${state}" data-mastery="${mastered?'mastered':'unmastered'}" aria-label="第${index+1}题，${labels[state]}，${mastery}${index===current?'，当前题':''}" ${index===current?'aria-current="step"':''} onclick="jumpQ(${index})"><span>${index+1}</span>${state==='answered'?'<i class="sheet-answer-mark" aria-hidden="true">•</i>':''}</button>`;}
function sheetLegend(){return '<div class="sheet-legend"><span><i class="legend-mastered" aria-hidden="true"></i> 浅绿底：已掌握</span><span><i class="legend-unmastered"></i> 白底：未掌握</span><span class="legend-correct">绿边：答对</span><span class="legend-wrong">红边：答错</span><span>• 已答／已看，未判对错</span><span>蓝色外框：当前题</span></div><details class="sheet-help"><summary>掌握状态说明</summary><p>掌握由你手动标记；未标记、不熟、未掌握都算未掌握。答对不自动等于已掌握。底色只表示掌握，边框只表示本轮判分。</p></details>';}
function masteryControl(q){const value=S.mastery[q.id]||'';return `<label class="mastery-control"><span>掌握状态</span><select class="btn" aria-label="本题掌握状态" onchange="setMastery(${q.id},this.value)"><option value="" ${!value?'selected':''}>未标记</option><option value="mastered" ${value==='mastered'?'selected':''}>已掌握</option><option value="fuzzy" ${value==='fuzzy'?'selected':''}>不熟</option><option value="new" ${value==='new'?'selected':''}>未掌握</option></select></label>`;}
let pendingPracticeScope=null;
function offerPracticeScope(pool,title,start,withCount=false){if(isActiveExam())return toast('请先保存退出或结束当前考试');if(!pool.length)return toast('当前范围没有可练习题目');pendingPracticeScope={start,withCount,max:pool.length};let dialog=$('#practiceScopeDialog');if(!dialog){dialog=document.createElement('dialog');dialog.id='practiceScopeDialog';dialog.className='feedback-dialog practice-scope-dialog';document.body.append(dialog);}const remaining=filterMastery(pool,'unmastered').length;dialog.innerHTML=`<h2>开始前，选一下本轮范围</h2><p>${esc(title)}</p>${withCount?countPicker('scopeCount',pool.length,Math.min(20,pool.length)):''}<div class="practice-scope-options"><button class="btn primary" onclick="confirmPracticeScope('all')"><b>全部题目</b><span>${pool.length}题 · 包含已掌握题目</span></button><button class="btn" ${remaining?'':'disabled'} onclick="confirmPracticeScope('unmastered')"><b>未掌握题目</b><span>${remaining}题 · 仅跳过已掌握</span></button></div><p class="muted">未标记和不熟也算未掌握。开始后仍可在“本轮设置”中切换。</p><button class="btn" onclick="cancelPracticeScope()">取消</button>`;dialog.showModal();}
function confirmPracticeScope(scope){if(!['all','unmastered'].includes(scope)||!pendingPracticeScope)return;const {start,withCount,max}=pendingPracticeScope,n=withCount?selectedCount('scopeCount',max):0;if(withCount&&!n)return;pendingPracticeScope=null;$('#practiceScopeDialog')?.close();start(scope,n);}
function cancelPracticeScope(){pendingPracticeScope=null;$('#practiceScopeDialog')?.close();}
function countPicker(id,max,initial=max){
 const choices=[...new Set([20,30,40,50,max])].filter(n=>n>0&&n<=max);
 return `<div class="count-picker"><label for="${id}">本轮题数 <input id="${id}" type="number" inputmode="numeric" min="1" max="${max}" step="1" value="${Math.min(initial,max)}"> / ${max}</label><div class="count-buttons">${choices.map(n=>`<button type="button" class="btn small" onclick="setBatchCount('${id}',${n})">${n===max?'全部 ':''}${n}题</button>`).join('')}</div></div>`;
}
function setBatchCount(id,n){const input=document.getElementById(id);if(input){input.value=n;input.dispatchEvent(new Event('input',{bubbles:true}))}}
function selectedCount(id,max){
 const input=$('#'+id),n=Number(input?.value);
 if(Number.isInteger(n)&&n>0&&n<=max)return n;
 toast(`请输入 1 至 ${max} 之间的整数`);input?.focus();return 0;
}
const drawnRounds=new Map();
function drawBatch(pool,n,mode,random=false){
 if(!pool.length||!n)return [];
 n=Math.min(n,pool.length);
 const key='sr_draw_round_v1/'+(BANK_RUNTIME?.ctx?.scopeKey||'hos')+'/'+contentTopicId()+'/'+mode;
 let saved=drawnRounds.get(key)||{};
 try{saved=JSON.parse(localStorage.getItem(key))||saved}catch{}
 const valid=new Set(pool.map(q=>q.id));
 let used=new Set((Array.isArray(saved.used)?saved.used:[]).filter(id=>valid.has(id)));
 const last=new Set(Array.isArray(saved.last)?saved.last:[]);
 const picked=[],inBatch=new Set();
 while(picked.length<n){
   const fresh=used.size===valid.size;if(fresh)used.clear();
   let choices=pool.filter(q=>!used.has(q.id)&&!inBatch.has(q.id));
   if(random){choices=shuffle(choices);if(fresh)choices.sort((a,b)=>Number(last.has(a.id))-Number(last.has(b.id)))}
   for(const q of choices.slice(0,n-picked.length)){picked.push(q);used.add(q.id);inBatch.add(q.id)}
 }
 const next={used:[...used],last:[...inBatch]};drawnRounds.set(key,next);
 try{localStorage.setItem(key,JSON.stringify(next))}catch{toast('本机存储暂不可用，抽题进度仅在本次打开期间保留')}
 return picked;
}
function collectionOptions(kind,category='all',mode='choose'){
 const max=collectionIds(kind,category).length;if(!max)return toast('这个范围还没有题目');
 let dialog=$('#collectionOptions');if(!dialog){dialog=document.createElement('dialog');dialog.id='collectionOptions';dialog.className='feedback-dialog';document.body.append(dialog)}
 const label=kind==='fav'?'收藏题':wrongCategoryName(category);
 dialog.innerHTML=`<h2>${label}</h2>${countPicker('memberCount',max,Math.min(20,max))}<div class="collection-actions"><button class="btn primary" onclick="launchCollection('${kind}','${category}','study')">${kind==='fav'?'开始练习':'开始背诵'}</button>${mode==='choose'?`<button class="btn" onclick="launchCollection('${kind}','${category}','exam')">开始测试</button>`:''}<button class="btn" onclick="this.closest('dialog').close()">取消</button></div>`;
 dialog.showModal();
}
function launchCollection(kind,category,mode){
 const n=selectedCount('memberCount',collectionIds(kind,category).length);if(!n)return;
 $('#collectionOptions')?.close();
 if(mode==='exam'){renderCollectionExamSetup(kind,category);$('#collectionCount').value=n;beginCollectionExam(kind);return}
 if(kind==='fav')startFavoriteStudy('all',n);else startWrongCategory(category,'all',n);
}
function requestStudyStart(order='sequence'){renderPracticeSetup(order)}
function requestPracticeBatch(n){offerPracticeScope(Q,`乱序背题 · 最多${n}题`,scope=>startPracticeBatch(n,scope));}
function requestTodayReview(n){const count=Math.max(1,Math.min(Q.length,Number(n)||50));offerPracticeScope(Q,'今日复习 · 最多'+count+'题',scope=>startStudySession(filterMastery(todayReviewQuestions(Q.length),scope).slice(0,count),'今日复习',scope));}
function requestSpecialRecite(){return startSpecialRecite();}
function requestFillStart(order='sequence',level='enhanced',scope='all',batch=0){offerPracticeScope(trainingFillPool(level),'填空专项背题',selected=>startFillStudy(order,level,selected,batch));}
function requestFavoriteStart(){offerPracticeScope(collectionPool('fav').filter(q=>S.favorites.includes(q.id)),'收藏题练习',scope=>startFavoriteStudy(scope));}
function requestWrongStart(category='all'){const ids=new Set(wrongIds(category));offerPracticeScope(collectionPool('wrong').filter(q=>ids.has(q.id)),`错题练习 · ${wrongCategoryName(category)}`,scope=>startWrongCategory(category,scope));}

function collectionBankIds(kind){const available=BANK_RUNTIME?[...BANK_RUNTIME.ctx.metas.keys()]:[];const saved=S.settings.collectionBanks?.[kind];return Array.isArray(saved)?saved.filter(id=>available.includes(id)):available;}
function collectionPool(kind){if(!BANK_RUNTIME)return ALL_Q;const banks=new Set(collectionBankIds(kind));return ALL_Q.filter(q=>banks.has(q.bankId));}
function sanitizeCollectionBanks(value){const out={};for(const kind of ['fav','wrong'])if(Array.isArray(value?.[kind]))out[kind]=[...new Set(value[kind].filter(id=>typeof id==='string'&&BANK_RUNTIME?.ctx.metas.has(id)))];return out;}
function collectionBankPicker(kind){if(!BANK_RUNTIME)return '';const chosen=collectionBankIds(kind),has=q=>kind==='fav'?S.favorites.includes(q.id):(S.wrong[q.id]?.count>0);return `<fieldset class="panel collection-bank-picker"><legend>按题库整理 · 可多选</legend><div class="collection-bank-options">${[...BANK_RUNTIME.ctx.metas].map(([id,meta])=>{const count=ALL_Q.filter(q=>q.bankId===id&&has(q)).length;return `<label><input type="checkbox" data-collection-bank="${kind}" value="${id}" ${chosen.includes(id)?'checked':''} onchange="setCollectionBank('${kind}','${id}',this.checked)"><span>${esc(meta.name)}<small>${count}题</small></span></label>`}).join('')}</div><div class="q-actions"><button class="btn small" onclick="setAllCollectionBanks('${kind}',true)">全部题库</button><button class="btn small" onclick="setAllCollectionBanks('${kind}',false)">取消全选</button></div><p class="muted">可跨题库练习，切换范围会保留记录。</p></fieldset>`;}
function setCollectionBank(kind,id,checked){if(!['fav','wrong'].includes(kind)||!BANK_RUNTIME?.ctx.metas.has(id))return;const ids=new Set(collectionBankIds(kind));checked?ids.add(id):ids.delete(id);const previous=S.settings.collectionBanks;S.settings.collectionBanks={...previous,[kind]:[...ids]};if(!saveStore()){S.settings.collectionBanks=previous;return;}kind==='fav'?renderFavoriteBook('preserve'):renderWrongBook('preserve');}
function setAllCollectionBanks(kind,checked){if(!['fav','wrong'].includes(kind))return;const previous=S.settings.collectionBanks;S.settings.collectionBanks={...previous,[kind]:checked?[...BANK_RUNTIME.ctx.metas.keys()]:[]};if(!saveStore()){S.settings.collectionBanks=previous;return;}kind==='fav'?renderFavoriteBook('preserve'):renderWrongBook('preserve');}
function ensureCollectionScope(kind,action,extra={}){if(!BANK_RUNTIME)return false;const ids=collectionBankIds(kind);if(!ids.length)return false;if([...ids].sort().join('|')===BANK_RUNTIME.scopeBankIds().slice().sort().join('|'))return false;if(!prepareRequiredPwaUpdate())return true;BANK_RUNTIME.applySelection(ids,{collectionStart:kind,collectionAction:action,...extra});return true;}
function restoreCollectionRoute(){if(!BANK_RUNTIME||typeof URL!=='function')return;const url=new URL(location.href),kind=url.searchParams.get('collectionStart'),action=url.searchParams.get('collectionAction');if(!['fav','wrong'].includes(kind)||!['study','exam'].includes(action))return;const scope=url.searchParams.get('collectionScope')==='unmastered'?'unmastered':'all',category=['all','guessed','recent','repeated','assisted','slow','corrected'].includes(url.searchParams.get('collectionCategory'))?url.searchParams.get('collectionCategory'):'all',count=Number(url.searchParams.get('collectionCount')),all=url.searchParams.get('collectionAll')==='1',strict=url.searchParams.get('collectionStrict')==='1';for(const key of [...url.searchParams.keys()])if(key.startsWith('collection'))url.searchParams.delete(key);history.replaceState(history.state,'',url.href);if(action==='study'){kind==='fav'?renderFavoriteBook():renderWrongBook();kind==='fav'?startFavoriteStudy(scope,count):startWrongCategory(category,scope,count);}else{renderCollectionExamSetup(kind,category);if($('#collectionCount'))$('#collectionCount').value=String(count);if($('#collectionRule'))$('#collectionRule').value=strict?'strict':'normal';beginCollectionExam(kind,all);}}
function decoratePracticeEntries(html){const names={startStudy:'requestStudyStart',startPracticeBatch:'requestPracticeBatch',startTodayReview:'requestTodayReview',startSpecialRecite:'requestSpecialRecite',startFillStudy:'requestFillStart',startFavoriteStudy:'requestFavoriteStart',startWrongCategory:'requestWrongStart',startWeakFill:'requestWeakFill',startPendingPractice:'requestPendingPractice',startTagStudy:'requestTagStudy'};return html.replace(/onclick="(startStudy|startPracticeBatch|startTodayReview|startSpecialRecite|startFillStudy|startFavoriteStudy|startWrongCategory|startWeakFill|startPendingPractice|startTagStudy)\(([^"\n]*)\)"/g,(_,name,args)=>`onclick="${names[name]}(${args})"`);}
function requestWeakFill(level='enhanced'){const pool=trainingFillPool(level).filter(q=>S.difficultyProgress?.[q.id]?.review||num(S.wrong[q.id]?.count,0)>0);offerPracticeScope(pool,'薄弱填空复习',(scope,n)=>startWeakFill(level,scope,n),true);}
function requestPendingPractice(fromPaper=false){const source=fromPaper&&session?.finished?session:null,pool=source?source.items.filter(i=>!hasAnsweredValue(i.answer)).map(i=>i.q):Q.filter(q=>S.pendingPractice[q.id]);offerPracticeScope(pool,'待练清单',(scope,n)=>startPendingPractice(fromPaper,scope,n),true);}
function requestTagStudy(tag,bankScope='current'){offerPracticeScope((bankScope==='all'?ALL_Q:Q).filter(q=>q.tags?.includes(tag)),`专项：${tag}`,(scope,n)=>startTagStudy(tag,bankScope,scope,n),true);}

function pageHeaderHeight(){const header=$('.topbar');return header?.hidden?0:(header?.getBoundingClientRect?.().height??64)}
function app(html,scrollMode='top'){
 const home=view==='home';
 if(renderedHome)rememberHomePosition();
 renderedHome=home;
 html=decoratePracticeEntries(html);if(backGuardReady&&view!=='home')syncBackGuard();if(view!=='question'){sheetWindow={};document.body.classList.remove('sheet-open')}const header=$('.topbar');if(header)header.hidden=view!=='home';window.LULU?.stop();let y=window.scrollY,ticket=++renderScrollTicket;$('#main').innerHTML=html;
 if(home&&homePosition?.recentOpen===false){const recent=document.querySelector('.recent-activities');if(recent)recent.open=false;}
 window.LULU?.loadImages();window.BEIJING_CLOCK?.render();window.ROUTINE_EGGS?.onView({home:view==='home',muted:!!S.settings.eggMuted});window.CLOUD_SYNC?.onView(view==='home');updateWatermark();updatePwaNotice();scheduleViewScroll(ticket,scrollMode,y,home);
}
function scheduleViewScroll(ticket,scrollMode,y,home=false){
 requestAnimationFrame(()=>{if(ticket!==renderScrollTicket)return;if(home&&homePosition){restoreHomePosition();const restoredY=window.scrollY;requestAnimationFrame(()=>{if(ticket===renderScrollTicket&&view==='home'&&window.scrollY===restoredY)restoreHomePosition()});return}if(scrollMode==='preserve')window.scrollTo({top:y,behavior:'instant'});else if(scrollMode==='question'){let q=window.matchMedia('(min-width:1001px)').matches?$('.question-session-header'):$('.question-focus')||$('.q-stem')||$('.section-title')||$('.question-card');if(q){let height=pageHeaderHeight();if(q.style)q.style.scrollMarginTop=(height+10)+'px';q.scrollIntoView({block:'start',behavior:'instant'})}else window.scrollTo({top:0,behavior:'instant'})}else window.scrollTo({top:0,behavior:'instant'})})}
function navHome(force=false){if(view==='gradedPaper')saveReadingPlace();gradedReturn=null;if(session&&session.kind!=='exam')persistPractice();closeEasterEgg();if(!force&&isActiveExam()&&!confirm('确定放弃当前考试吗？本卷进度将被清除。'))return;if(isTimedSession())pauseExamTimer();if(isActiveExam()){cancelQueuedExamSave();forgetExamChoice(session.paperId);forgetActivity(session.paperId);S.lastSession=null;saveStore()}stopTimerTicker();document.body.classList.remove('sheet-open');view='home';session=null;current=0;renderHome()}

function shortcutCards(){return normalizeShortcuts(S.settings.homeShortcuts).map(id=>{let x=SHORTCUT_MAP[id];return modeCard(x.icon,x.title,x.desc,x.action,'core')}).join('')}
function renderShortcutEditor(){let box=$('#shortcutSettings');if(!box)return;shortcutEditorChanged=false;shortcutEditorReset=false;let current=normalizeShortcuts(S.settings.homeShortcuts),options=SHORTCUTS.map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join('');box.innerHTML=`<div class="shortcut-editor-title"><div><b>首页快捷入口</b><span>自由选择 4 个，保存后立即生效</span></div><button class="btn small" type="button" onclick="restoreDefaultShortcuts()">恢复默认</button></div><div class="shortcut-editor-grid">${current.map((id,i)=>`<label><span>快捷入口 ${i+1}</span><select class="btn shortcutSetting" data-slot="${i}" onchange="markShortcutsCustomized()">${options}</select></label>`).join('')}</div>`;$$('.shortcutSetting',box).forEach((el,i)=>el.value=current[i])}
function markShortcutsCustomized(){shortcutEditorChanged=true;shortcutEditorReset=false}
function restoreDefaultShortcuts(){shortcutEditorChanged=false;shortcutEditorReset=true;$$('.shortcutSetting').forEach((el,i)=>el.value=DEFAULT_SHORTCUTS[i]);toast('已恢复默认选择，请点保存快捷入口')}
function openShortcutSettings(){renderShortcutEditor();$('#shortcutModal').classList.remove('hidden')}
// A short original-question sampler: fresh questions first, then coverage across banks, topics and types.
// Only actual viewing/answer records determine recency; drawing a question never marks it as learned.
function representativePracticePick(pool,n,store=S,random=Math.random){
 const unique=[...new Map(pool.map(q=>[q.id,q])).values()],count=Math.min(Math.max(0,Math.floor(Number(n)||0)),new Set(unique.map(q=>duplicateKey(q.id))).size);
 if(!count)return [];
 const last=q=>Math.max(Number(store.seen?.[q.id])||0,Number(store.learning?.[q.id]?.last)||0);
 const recent=new Set(unique.filter(q=>last(q)>0).sort((a,b)=>last(b)-last(a)).slice(0,Math.min(count*2,Math.max(0,unique.length-count))).map(q=>q.id));
 const rows=unique.map(q=>({q,bank:q.bankId||'hos_2026',topic:(q.bankId||'hos_2026')+'/'+(q.contentGroup||'all'),group:duplicateKey(q.id),last:last(q),tier:!last(q)?0:recent.has(q.id)?2:1,random:random()}));
 const typeTotals={},bankCounts={},topicCounts={},typeCounts={},groups=new Set(),out=[];
 for(const row of rows)typeTotals[row.q.type]=(typeTotals[row.q.type]||0)+1;
 const score=row=>{
  const b=bankCounts[row.bank]||0,t=topicCounts[row.topic]||0,k=typeCounts[row.q.type]||0,target=Math.max(1,count*typeTotals[row.q.type]/rows.length);
  return (b===0?1000:0)+(t===0?100:0)+(k===0?80:0)-b*30-t*12+6*(target-k)/target;
 };
 while(out.length<count){
  const candidates=rows.filter(row=>!groups.has(row.group));if(!candidates.length)break;
  candidates.sort((a,b)=>a.tier-b.tier||score(b)-score(a)||a.last-b.last||a.random-b.random);
  const row=candidates[0];out.push(row.q);groups.add(row.group);
  bankCounts[row.bank]=(bankCounts[row.bank]||0)+1;topicCounts[row.topic]=(topicCounts[row.topic]||0)+1;typeCounts[row.q.type]=(typeCounts[row.q.type]||0)+1;
 }
 return out;
}
function homeStudyActions(rows){
 const planButton=`<button type="button" class="btn ${rows.length?'':'primary '}plan-express" onclick="STUDY_PLANS.startToday()">今日计划</button>`;
 if(!rows.length)return planButton;
 return `<div class="home-study-actions">
   <button type="button" class="btn primary home-resume" aria-haspopup="dialog" aria-controls="recentActivityPicker" onclick="document.getElementById('recentActivityPicker').showModal()">继续上次练习</button>
   ${planButton}
 </div>`;
}
function renderHome(){enterPage('home',()=>renderHome());view='home';migrateRecentSessions();
 const choosing=$('#recentActivityPicker')?.open===true;
 const scope=BANK_RUNTIME?.ctx?.scopeKey||'hos_2026', rows=(S.recentSessions||[]).filter(row=>row.scopeKey===scope);
 app(`<div class="home-content">
<section class="hero compact-hero"><div class="panel hero-main lulu-hero"><div class="hero-copy"><div class="hero-heading"><h1><span>神人刘题库</span><span>训练站</span></h1></div><div class="hero-caption"><button class="hero-bank-picker" type="button" onclick="window.BANK_RUNTIME?.openSelector()" aria-haspopup="dialog"><span class="hero-bank-label">选择题库<span class="hero-bank-arrow" aria-hidden="true">›</span></span><span class="hero-bank-current">${BANK_RUNTIME?esc(BANK_RUNTIME.exportBankSummary()):'HOS 应知应会'}</span>${BANK_RUNTIME?.errors.length?'<span class="hero-bank-error">部分题库未加载，点击查看</span>':''}</button><button type="button" class="home-topic-trigger" onclick="openContentTopicPicker()" aria-haspopup="dialog">内容：${esc(contentTopicName())}<span aria-hidden="true"> ›</span></button><button type="button" id="luluMotionButton" class="btn" hidden aria-label="噜噜体感互动" aria-pressed="false">开启体感</button></div></div><div class="lulu-mascot"><span id="luluSpeech" class="lulu-speech" aria-hidden="true">点击我试试吧～</span><button id="luluHomeButton" class="lulu-button" type="button" onclick="if(event.detail===0)openLuluRoom()" aria-label="水豚噜噜，点按或拖动头像互动，键盘激活进入学习小屋" title="点按或拖动噜噜的脸颊、帽子和水面">${window.LULU?.imageMarkup(512,512)||'<img src="lulu-mascot.png" width="512" height="512" alt="" draggable="false">' }</button><span id="luluTouchHint" class="lulu-label">点按或拖动头像</span><div class="lulu-controls"><button id="luluRoomButton" class="lulu-play-button" type="button" onclick="openLuluRoom()" aria-label="进小屋，查看学习记录和掌握地图">进小屋</button><button id="luluPlayButton" class="lulu-play-button" type="button" onclick="window.LULU_PORTRAIT?.play()">逗逗噜噜</button></div><span id="luluActionStatus" role="status" aria-atomic="true"></span></div>${homeStudyActions(rows)}</div></section>
${DATA_WARNINGS.length?`<div class="notice danger-notice"><b>数据安全提示：</b>${esc([...new Set(DATA_WARNINGS)].join('；'))}</div>`:''}
${BANK_AUDIT_ERRORS.length?`<div class="notice danger-notice"><b>题库数据自检未通过：</b>${esc(BANK_AUDIT_ERRORS.slice(0,5).join('；'))}</div>`:''}
<div class="section-title shortcut-title"><div><h2>我的快捷入口</h2></div><button class="btn small" onclick="openShortcutSettings()">编辑快捷入口</button></div><section class="mode-grid core-mode-grid">
${shortcutCards()}
</section><button class="panel personal-entry notebook-entry" onclick="renderWrongBook()"><span aria-hidden="true">📕</span><strong>错题本</strong><span>错题 ${wrongIds().length} · 收藏 ${collectionIds('fav').length}</span><b aria-hidden="true">›</b></button>
<details class="more-modes panel" ${S.settings.allModesOpen?'open':''} ontoggle="rememberModesOpen(this.open)"><summary>所有训练模式</summary><section class="mode-grid">
${MODE_REGISTRY.filter(x=>x.showInAllModes!==false&&(x.id!=='openConcept'||OPEN_CANDIDATES.length)&&!normalizeShortcuts(S.settings.homeShortcuts).includes(x.id)).map(x=>modeCard(x.icon,x.title,x.desc,x.action)).join('')}
</section></details>

<section class="panel status-overview" aria-label="学习状态概览"><b>学习状态概览</b><div>${overviewButtons()}</div></section>
${backupReminder()}
<footer class="home-updates" aria-label="本次更新"><aside class="notice" id="homeReleaseNote" aria-label="本次更新" hidden></aside></footer>
</div>${recentSessionsMarkup(rows)}`);window.LULU?.mount();
 if(choosing){if(rows.length)$('#recentActivityPicker').showModal();else $('.plan-express')?.focus()}
}
let lastLuluOrange=-1;
function luluOrangeLine(){return window.LULU_FORTUNES?.draw?.()||'慢慢学，噜噜陪你。'}
function drawLuluOrangeNote(){const note=$('#luluOrangeNote');if(note)note.textContent=luluOrangeLine()}
function openLuluRoom(){if(isActiveExam())return toast('请先结束当前考试，再找噜噜玩');enterPage('luluRoom',()=>openLuluRoom());if(isTimedSession())pauseExamTimer();stopTimerTicker();view='luluRoom';session=null;document.body.classList.remove('sheet-open');app(`<div class="section-title"><div><h2>噜噜的学习小屋</h2><p>水豚噜噜：随便坐，进步都帮你记着呢。</p></div>${pageBackButton("返回题库")}</div><div class="panel lulu-room-welcome">${window.LULU?.imageMarkup(112,112,'戴橘子帽的水豚噜噜')||'<img src="lulu-mascot.png" width="112" height="112" alt="戴橘子帽的水豚噜噜">' }<div><b>被你发现啦！</b><p>想回看考试，还是看看哪些题已经拿下？</p><small class="muted">这里只打开已有学习记录，不会改动你的数据。</small></div></div><section class="mode-grid lulu-room-entries">${modeCard('📊','学习记录','查看考试记录、累计成绩与薄弱知识点',"openLuluPage('history')")}${modeCard('🗺️','当前范围掌握地图','查看全库掌握状态和待复习题',"openLuluPage('mastery')")}</section><section class="panel lulu-orange-note"><div><b>🍊 噜噜橘子签</b><p id="luluOrangeNote" role="status" aria-live="polite">${esc(luluOrangeLine())}</p></div><button class="btn small" onclick="drawLuluOrangeNote()">再抽一句</button></section>`)}
function openLuluPage(page){if(isActiveExam())return toast('请先结束当前考试');if(page==='history')renderHistory('all','lulu');else if(page==='mastery')renderMasteryMap();else return;let header=$('.section-title');if(header){let back=header.querySelector('button');if(back){back.textContent='返回噜噜小屋';back.setAttribute('onclick','openLuluRoom()')}}}

function modeCard(icon,title,desc,onclick,level=''){if(!usesOriginalPaper()&&contentTopicId()!=='all'&&onclick.includes('renderRealExamSetup')){title='分类专项测试';desc='只从当前内容分类选题，按题型和题量集中测试'}if(onlyFormingBanks()&&onclick.includes('renderOpenStudy'))return '';if(Q.length&&Q.every(q=>q.type==='fill')&&onclick.includes('renderRealExamSetup')){title='填空专项测试';desc='当前为纯填空题库，最多 '+Q.length+'题，逐空核对答案'}if(onclick==="startStudy('random')")onclick="renderPracticeSetup()";return `<div class="panel mode-card ${level?'mode-'+level:''}"><div class="mode-icon">${icon}</div><h3>${esc(title)}</h3><p>${desc}</p><button class="btn${view==='home'?'':' primary'} small" onclick="${onclick}">进入</button></div>`}

function todayReviewQuestions(limit=50){let now=Date.now();return Q.map(q=>{let l=S.learning[q.id]||{},wrong=S.wrong[q.id]?.count||0,mastery=S.mastery[q.id]||'',seen=S.seen[q.id]||0,avg=l.attempts?l.totalMs/l.attempts:0,score=wrong*100+(mastery==='fuzzy'?70:mastery==='new'?40:0)+(l.due&&l.due<=now?35:0)+(avg>=30000?25:0)+(seen?Math.min(20,(now-seen)/86400000):30);return {q,score}}).sort((a,b)=>b.score-a.score||a.q.id-b.q.id).slice(0,limit).map(x=>x.q)}
function startTodayReview(limit=50){startStudySession(todayReviewQuestions(Math.max(1,Math.min(Q.length,Number(limit)||50))),'今日复习')}

function buildItems(list,mode='study',fillRatio=0,fillLevel='standard'){let arr=list.map(q=>({q,renderType:q.type,fillLevel:'standard',answer:null,checked:false,correct:null,showExplanation:false,assisted:false,revealed:false,attemptRecorded:false,confidence:'',timeMs:0,optionOrder:[...q.options],fillVariantKey:''}));if(mode==='fill'){arr=arr.filter(x=>isFillEligible(x.q,fillLevel)).map(x=>({...x,renderType:'fill',fillLevel}))}else if(mode==='mixed'&&fillRatio>0){let eligible=shuffle(arr.filter(x=>isFillEligible(x.q)));let n=Math.min(eligible.length,Math.round(arr.length*fillRatio/100));let ids=new Set(eligible.slice(0,n).map(x=>x.q.id));arr=arr.map(x=>ids.has(x.q.id)?{...x,renderType:'fill'}:x)}return arr}
function filterMastery(list,scope='all'){return scope==='unmastered'?list.filter(q=>S.mastery[q.id]!=='mastered'):list}
function enableStudyScope(scope='all'){session.masteryPool=[...session.items];session.masteryScope=scope==='unmastered'?'unmastered':'all';session.items=session.masteryScope==='unmastered'?session.masteryPool.filter(i=>S.mastery[i.q.id]!=='mastered'):[...session.masteryPool]}
function thinkBeforeSelectActive(item){return !!((!session?.planId&&S.settings.thinkBeforeSelect&&session?.masteryPool)&&session.kind!=='exam'&&!session.reviewMode&&['single','multiple'].includes(item?.renderType))}
function hideStudyOptions(item){return (session?.planId?item.optionsCollapsed===true:thinkBeforeSelectActive(item)&&!item.optionsRevealed)&&!item.checked&&!item.revealed&&!item.showExplanation&&!hasAnsweredValue(item.answer)}
function thinkBeforeSelectControl(){return `<label class="think-select-toggle"><input type="checkbox" ${S.settings.thinkBeforeSelect?'checked':''} onchange="setThinkBeforeSelect(this.checked)"><span>先想再选</span><small>单选、多选先隐藏选项，想好再展开</small></label>`}
function setThinkBeforeSelect(enabled){if(isActiveExam())return;S.settings.thinkBeforeSelect=enabled===true;saveStore();if(view==='question'&&session)renderQuestion('preserve')}
function revealStudyOptions(){let item=session?.items?.[current];if(!item||(!session?.planId&&!thinkBeforeSelectActive(item)))return;item.optionsCollapsed=false;item.optionsRevealed=true;renderQuestion('preserve',true)}
function togglePlanOptions(){const item=session?.items?.[current];if(!session?.planId||!item||item.checked||item.showExplanation||item.revealed)return;item.optionsCollapsed=!item.optionsCollapsed;renderQuestion('preserve',true)}
function studyScopeControls(){if(!session?.masteryPool||session.kind==='exam'||session.reviewMode)return '';let all=session.masteryPool.length,pending=session.masteryPool.filter(i=>S.mastery[i.q.id]!=='mastered').length;return `<div class="notice study-scope"><div class="q-actions" role="group" aria-label="学习范围"><button class="btn ${session.masteryScope==='all'?'primary':''}" aria-pressed="${session.masteryScope==='all'}" onclick="setStudyScope('all')">全部题目（${all}）</button><button class="btn ${session.masteryScope==='unmastered'?'primary':''}" aria-pressed="${session.masteryScope==='unmastered'}" onclick="setStudyScope('unmastered')">未掌握题目（${pending}）</button></div>${session.masteryPool.some(i=>['single','multiple'].includes(i.renderType))?thinkBeforeSelectControl():''}<p>未掌握包括未标记、不熟和未掌握；仅跳过你明确标为“已掌握”的题。${session.masteryScope==='unmastered'?'标为已掌握后自动移出本轮。':''}</p></div>`}
function setStudyScope(scope){if(!session?.masteryPool||session.kind==='exam'||session.reviewMode||!['all','unmastered'].includes(scope))return;let active=session.items[current];if(isTimedSession())flushExamTimer();session.masteryScope=scope;session.items=scope==='unmastered'?session.masteryPool.filter(i=>S.mastery[i.q.id]!=='mastered'):[...session.masteryPool];let found=session.items.indexOf(active);current=found>=0?found:Math.max(0,Math.min(current,session.items.length-1));if(isTimedSession()){session._activeIndex=current;session._activeSince=session.items.length&&!document.hidden?performance.now():null}renderQuestion(active&&session.items[current]!==active?'question':'preserve')}
function startStudySession(list,title,scope=null,reciteMode=false,collectionKind=null){title=contentTopicTitle(title,list);let origin=['search','masteryMap','history','review','favorites','wrongBook'].includes(view)?capturePracticeFrame():null;view='question';let paperId=makePaperId(),items=applyOptionOrders(buildItems(list,'study'),paperId);session={kind:'study',items,started:Date.now(),title,paperId,finished:false,reciteMode,...(collectionKind?{collectionKind}:{}),...(origin?{parentFrame:origin}:{})};if(scope!==null)enableStudyScope(scope);current=0;initExamTimer();renderQuestion()}
function startStudy(order='sequence',list=null,scope='all'){let qs=list||Q;if(order==='random')qs=shuffle(qs);startStudySession(qs,order==='random'?'乱序背题':'顺序背题',list===null?scope:null,true)}
function rememberModesOpen(open){if(S.settings.allModesOpen===!!open)return;S.settings.allModesOpen=!!open;saveStore()}
function rememberQuestionPreferences(open){if(session)session.questionPreferencesOpen=!!open}
function questionPreferences(recite){let scope=studyScopeControls();if(!scope&&!recite)return '';return `<details class="question-preferences" ${session.questionPreferencesOpen?'open':''} ontoggle="if(this.isConnected)rememberQuestionPreferences(this.open)"><summary>本轮设置<span>${session.masteryPool?(session.masteryScope==='unmastered'?'未掌握题目':'全部题目'):''}${recite?' · 背诵偏好':''}</span></summary><div class="question-preferences-body">${scope}${recite?reciteControls():''}</div></details>`}
function reciteControls(){if(thinkBeforeSelectActive(session?.items?.[current]))return '<p class="muted">先想再选已开启，提交后可核对答案；直接看答案仍记为辅助学习。</p>';return `<div class="notice recite-controls"><label>背诵答案 <select class="btn" onchange="setReciteAnswerMode(this.value)"><option value="manual" ${S.settings.reciteAnswers!=='always'?'selected':''}>逐题点击查看（默认）</option><option value="always" ${S.settings.reciteAnswers==='always'?'selected':''}>一直显示答案</option></select></label></div>`}
function setReciteAnswerMode(mode){if(isActiveExam())return;S.settings.reciteAnswers=mode==='always'?'always':'manual';if(session)for(const item of session.items){item.reciteRevealed=false;item.reciteHidden=false;if(!item.checked){item.showExplanation=false;if(item.revealed)item.revealed=false}}queueSave();queuePracticeSave();renderQuestion('preserve')}
function revealReciteAnswer(){
 if(!session||isActiveExam())return;
 const item=session.items[current];
 const automatic=S.settings.reciteAnswers==='always'&&!thinkBeforeSelectActive(item);
 const visible=(automatic&&!item.reciteHidden)||item.reciteRevealed||item.showExplanation;
 item.reciteHidden=!!visible;item.reciteRevealed=!visible;
 if(!item.checked){
  item.showExplanation=false;item.revealed=!visible;
  if(!visible)item.assisted=true;
 }
 queuePracticeSave();renderQuestion('preserve',true);
 if(!visible)exposeSubmittedFeedback();
}
function collectionIds(kind,category='all'){
 if(kind!=='fav')return wrongIds(category);
 const favorites=new Set(S.favorites);
 return collectionPool('fav').filter(q=>favorites.has(q.id)).map(q=>q.id)
}
let favoritePage=0;
function renderFavoriteBook(scrollMode='top',page=0){renderWrongBook(scrollMode,'fav',page)}
function favoriteQuestions(ids){
 const rows=ids.slice(favoritePage*6,favoritePage*6+6).map(id=>{
  const q=questionIndex.get(id);
  return `<button class="map-question" onclick="reviewOne(${id})"><span>${esc(q.bankName||'')} · ${esc(q.originalLabel||'#'+(q.sourceQuestionId||id))}</span><b>练习 ›</b><span class="map-stem">${esc(displayText(q.stem))}</span></button>`;
 });
 const pages=Math.ceil(ids.length/6);
 return `<section class="panel favorite-questions" aria-label="收藏题列表"><div class="map-list">${rows.join('')}</div>
 ${pages>1?`<div class="map-pages"><button class="btn" onclick="renderFavoriteBook('preserve',${favoritePage-1})" ${favoritePage?'':'disabled'}>上一页</button>${favoritePage+1} / ${pages}<button class="btn" onclick="renderFavoriteBook('preserve',${favoritePage+1})" ${favoritePage+1<pages?'':'disabled'}>下一页</button></div>`:''}</section>`;
}
function startFavoriteStudy(scope='all',n=0){let list=collectionPool('fav').filter(q=>S.favorites.includes(q.id));if(!list.length)return toast('收藏题还是空的');if(ensureCollectionScope('fav','study',{collectionScope:scope,collectionCount:n}))return;startStudySession(n?drawBatch(list,n,'fav'):list,'收藏题',scope)}
function renderCollectionExamSetup(kind,category='all'){if(isActiveExam())return toast('请先结束当前考试');enterPage('collectionSetup',()=>renderCollectionExamSetup(kind,category));kind=kind==='fav'?'fav':'wrong';let ids=collectionIds(kind,category),max=ids.length;view='examSetup';app(`<div class="panel exam-setup"><div class="section-title"><div><h2>${kind==='fav'?'收藏题':'错题本'}测试</h2>${examHistoryEntry(kind==='fav'?'favorites':'wrong')}<p>按本轮范围出题；可选全部，考试中隐藏答案和解析</p></div><button class="btn" onclick="${kind==='fav'?'renderFavoriteBook()':'renderWrongBook()'}">返回</button></div>${kind==='wrong'?`<div class="field"><label>错题范围</label><select class="btn" id="collectionCategory" onchange="renderCollectionExamSetup('wrong',this.value)">${['all','guessed','repeated','slow'].map(k=>`<option value="${k}" ${category===k?'selected':''}>${wrongCategoryName(k)}（${wrongIds(k).length}题）</option>`).join('')}</select></div>`:''}${countPicker('collectionCount',max,Math.min(20,max))}<div class="field"><label>交卷规则</label><select id="collectionRule" class="btn"><option value="normal">普通模式（未答可交卷）</option><option value="strict">严格模式（必须全部作答）</option></select></div><p class="muted">收藏题使用原题型；错题保留可用的原练习题型，新导入题库按原题型测试。全部测试保留每个原题号。</p><div class="backup-actions"><button class="btn primary" onclick="beginCollectionExam('${kind}',false)" ${max?'':'disabled'}>开始抽题测试</button><button class="btn" onclick="beginCollectionExam('${kind}',true)" ${max?'':'disabled'}>全部测试 ${max} 题</button></div></div>`)}
function beginCollectionExam(kind,all=false){if(isActiveExam())return toast('请先结束当前考试');kind=kind==='fav'?'fav':'wrong';let category=kind==='wrong'&&view==='examSetup'?($('#collectionCategory')?.value||'all'):'all',ids=collectionIds(kind,category),n=all?ids.length:Number($('#collectionCount')?.value);if(!Number.isInteger(n)||n<1||n>ids.length)return toast(`题量须为1～${ids.length}之间的整数`);if(ensureCollectionScope(kind,'exam',{collectionCategory:category,collectionCount:String(n),collectionAll:all?'1':'0',collectionStrict:view==='examSetup'&&$('#collectionRule')?.value==='strict'?'1':'0'}))return;let chosen=drawBatch(collectionPool(kind).filter(q=>ids.includes(q.id)),n,'collection-test/'+kind+'/'+category).map(q=>q.id),paperId=makePaperId(),items=kind==='wrong'?wrongReviewRecords(chosen).map(restoredReviewItem).filter(Boolean).map(i=>i.renderType==='fill'&&!isFillEligible(i.q,i.fillLevel)?applyOptionOrders(buildItems([i.q]),paperId)[0]:i):applyOptionOrders(buildItems(chosen.map(id=>ALL_Q.find(q=>q.id===id)),'study'),paperId);for(const item of items){delete item.reviewSource;item.answer=null;item.checked=false;item.correct=null;item.showExplanation=false;item.assisted=false;item.revealed=false;item.attemptRecorded=false;item.timeMs=0;capturePresentation(item)}if(items.some(i=>i.renderType!=='fill'&&!objectiveReady(i.q)))return toast('所选记录中有题目缺少有效原答案，暂时无法创建测试');if(items.length!==n)return toast('题目记录异常，已阻止测试');session={kind:'exam',mode:'collection_exam',collectionKind:kind,items,started:Date.now(),title:kind==='fav'?'收藏题测试':'错题本测试',strict:view==='examSetup'&&$('#collectionRule')?.value==='strict',finished:false,rotationRecorded:false,paperId};current=0;initExamTimer();saveSession();renderQuestion()}

function renderFillStudySetup(){renderSpecialSetup('recite','fill')}
function startFillStudy(order='sequence',level='enhanced',scope='all',batch=0){let choice=['multi','concept'].includes(level)?level:'enhanced';level=choice==='enhanced'?'enhanced':'ultra';view='question';let qs=trainingFillPool(choice);if(!qs.length)return toast('已审核候选不足，暂无可练习题');if(order==='random')qs=shuffle(qs);if(batch)qs=drawBatch(filterMastery(qs,scope),batch,'fill/'+choice+'/'+scope,order==='random');let items=assignFillVariantKeys(buildItems(qs,'fill',0,level));items.forEach(capturePresentation);session={kind:'fillStudy',mode:'special_recite',questionType:'fill',fillLevel:level,items,started:Date.now(),title:contentTopicTitle(`填空专项背题 · ${choice==='concept'?'概念客观填空':choice==='multi'?'高难多空':'基础填空'}`,qs)};enableStudyScope(scope);current=0;renderQuestion()}
function startBalancedReview(){startTodayReview()}
function sprintPriority(q){let now=Date.now(),l=S.learning[q.id]||{},w=S.wrong[q.id]||{},attempts=l.attempts||0,accuracy=attempts?(l.correct||0)/attempts:0,avg=l.timedAttempts?l.totalMs/l.timedAttempts:0,last=l.last||S.seen[q.id]||0,days=last?Math.min(60,(now-last)/86400000):60,usage=num(S.examRotation?.usage?.[q.id],0),recent=(S.examRotation?.recent||[]).slice(-3).some(ids=>ids.includes(q.id));return (w.wrongTotal||w.count||0)*30+(w.wrongStreak||0)*45+(w.lastWrong&&now-w.lastWrong<7*86400000?35:0)+(l.lowConfidenceCorrect||0)*18+(l.assistedCorrect||0)*15+(avg>=30000?25:avg>=20000?12:0)+(l.due&&l.due<=now?30:0)+(1-accuracy)*20+days*.7-Math.min(30,usage*3)-(recent?28:0)}
function sprintQuestions(n=30){let usedGroups=new Set(),tagCounts={},ranked=Q.map(q=>({q,score:sprintPriority(q)+Math.random()*5})).sort((a,b)=>b.score-a.score),out=[];for(const x of ranked){let group=duplicateKey(x.q.id),tags=x.q.tags||[],crowded=tags.length&&tags.every(t=>(tagCounts[t]||0)>=Math.max(2,Math.ceil(n/8)));if(usedGroups.has(group)||crowded)continue;out.push(x.q);usedGroups.add(group);for(const tag of tags)tagCounts[tag]=(tagCounts[tag]||0)+1;if(out.length>=n)break}if(out.length<n)for(const x of ranked){if(out.includes(x.q)||usedGroups.has(duplicateKey(x.q.id)))continue;out.push(x.q);usedGroups.add(duplicateKey(x.q.id));if(out.length>=n)break}return out}
function startSprint(){let n=Number($('#sprintCountBtns .active')?.dataset.n||30),picked=sprintQuestions(n);if(picked.length!==n)return toast('冲刺题量生成异常，请重试');let paperId=makePaperId(),items=applyOptionOrders(buildItems(picked,'study'),paperId);if(items.some(i=>i.renderType!=='fill'&&!objectiveReady(i.q)))return toast('题目缺少有效原答案，暂时无法创建测试');session={kind:'exam',mode:'sprint',fillLevel:'standard',strict:false,items,started:Date.now(),title:'考前冲刺',finished:false,rotationRecorded:false,paperId};current=0;initExamTimer();saveSession();renderQuestion()}
function openCollection(kind){return kind==='fav'?renderFavoriteBook():renderWrongBook()}
function wrongCategory(id){let w=S.wrong[id]||{},l=S.learning[id]||{},avg=l.timedAttempts?l.totalMs/l.timedAttempts:0;if(w.corrected)return 'corrected';if(w.guessedPapers?.length&&w.count>0&&w.recentResult!=='wrong')return 'guessed';if((w.wrongStreak||0)>=2||(w.wrongTotal||0)>=3)return 'repeated';if(w.recentResult==='assistedCorrect')return 'assisted';if(avg>=30000)return 'slow';return 'recent'}
function wrongCategoryName(k){return {all:'全部错题',guessed:'蒙对的',repeated:'反复错的',slow:'高耗时'}[k]||'全部错题'}
function wrongIds(category='all'){
 return collectionPool('wrong').filter(q=>{
  const w=S.wrong[q.id],l=S.learning[q.id];if(!(w?.count>0))return false;
  if(category==='guessed')return !!w.guessedPapers?.length||w.recentResult==='guessedCorrect';
  if(category==='repeated')return w.wrongTotal>=2;
  if(category==='slow')return l?.timedAttempts>0&&l.totalMs/l.timedAttempts>=30000;
  return category==='all';
 }).map(q=>q.id);
}
function renderWrongBook(scrollMode='top',kind='wrong',page=0){
 const fav=kind==='fav';
 const ids=collectionIds('fav');
 favoritePage=Math.max(0,Math.min(page,Math.ceil(ids.length/6)-1));
 enterPage('wrongBook',()=>renderWrongBook('top',kind,page));
 view=fav?'favorites':'wrongBook';
 const counts=Object.fromEntries(['all','guessed','repeated','slow'].map(k=>[k,wrongIds(k).length]));
 const saved=ids.length,disabled=(fav?saved:counts.all)?'':'disabled';
 app(`<div class="section-title notebook-title"><h2>错题本</h2>${pageBackButton("返回")}</div>
 <div class="book-tabs" role="group" aria-label="错题本分类">
   <button class="btn" aria-pressed="${!fav}" onclick="renderWrongBook()">错题 <b>${counts.all}</b></button>
   <button class="btn" aria-pressed="${fav}" onclick="renderFavoriteBook()">收藏的题目 <b>${saved}</b></button>
 </div>
 <div class="book-help"><p>${fav?'收藏不计入答错次数。':'独立答对 1 次移出。在错题本里每多错 1 次，就需多答对 1 次。'}</p>${examHistoryEntry(fav?'favorites':'wrong')}</div>
 ${collectionBankPicker(kind)}
 <div class="collection-actions"><button class="btn primary" onclick="renderCollectionExamSetup('${kind}')" ${disabled}>抽题测试</button><button class="btn" onclick="beginCollectionExam('${kind}',true)" ${disabled}>全部测试</button><button class="btn" onclick="collectionOptions('${kind}','all','study')" ${disabled}>${fav?'练习':'背诵'}</button></div>
 ${fav?(saved?favoriteQuestions(ids):'<p class="muted">所选题库暂无收藏。答题时点「收藏至错题本」即可添加。</p>'):`<div class="setup-grid">${Object.entries(counts).map(([k,n])=>`<button class="panel mode-card" onclick="collectionOptions('wrong','${k}')" ${n?'':'disabled'}><h3>${wrongCategoryName(k)}</h3><p>${n}题</p></button>`).join('')}</div>`}`,scrollMode)
}
function startWrongCategory(category,scope='all',n=0){let ids=wrongIds(category),list=filterMastery(collectionPool('wrong').filter(q=>ids.includes(q.id)),scope);if(!list.length)return toast('该范围暂无待练错题');if(ensureCollectionScope('wrong','study',{collectionScope:scope,collectionCategory:category,collectionCount:n}))return;startStudySession(n?drawBatch(list,n,'wrong/'+category):list,'错题背诵 · '+wrongCategoryName(category),null,true,'wrong')}

function getSourcePages(q){if(BANK_RUNTIME)return BANK_RUNTIME.sourcePages(q);return (q?.sourceImages||[q?.sourceImage||1]).map(Number)}
function questionSourceLocation(q){if(q.sourceSheet&&Number.isInteger(q.sourceRow))return q.sourceSheet+' · Excel 第'+q.sourceRow+'行';if(q.bankId==='sinotruk_culture_2025_official')return '正式文档 · 原文段落P'+q.sourceParagraphs[0]+'—P'+q.sourceParagraphs[q.sourceParagraphs.length-1];let pages=getSourcePages(q);return pages.length?'原题第'+pages.join('、')+'页':'资料出处'}
function openBugFeedback(id){const q=Q.find(x=>x.id===id);window.BUG_FEEDBACK?.open({page:({home:'首页',question:session?.kind==='exam'?'模拟考试':'刷题练习',history:'学习记录'})[view]||view,bank:q?.bankId||BANK_RUNTIME?.exportBankSummary()||'HOS 应知应会',question:q?String(q.sourceQuestionId||q.id):''})}

function examSetupPool(mode){let type=$('#typeFilter')?.value||'all',level='enhanced';let pool=Q.filter(q=>type==='all'||q.type===type);return mode==='fill'?pool.filter(q=>isFillEligible(q,level)):pool}
function refreshExamCounts(mode,notify=false){let max=examSetupPool(mode).length,buttons=$$('#countBtns button'),active=buttons.find(b=>b.classList.contains('active'));for(const b of buttons)b.disabled=Number(b.dataset.n)>max;if(!active||active.disabled){let next=[...buttons].filter(b=>!b.disabled).sort((a,b)=>Number(b.dataset.n)-Number(a.dataset.n))[0];buttons.forEach(b=>b.classList.remove('active'));if(next)next.classList.add('active');if(notify)toast(`当前题池最多 ${max} 题，已自动调整题量`)}let info=$('#poolMax');if(info)info.textContent=`当前最多 ${max} 题`}
function renderExamSetup(mode,presetFillLevel='standard'){if(mode!=='fill')return toast('该模式已移除，请使用专项测试或真实模拟');renderSpecialSetup('exam','fill',presetFillLevel)}

const SPECIAL_TYPES=['single','multiple','judge','fill'];
function trainingFillPool(choice='enhanced'){return Q.filter(q=>choice==='multi'||choice==='concept'?allowsDerivedFill(q.bankId)&&!!(choice==='multi'?ULTRA_MULTI_BY_ID:ULTRA_CONCEPT_BY_ID)[q.id]:isFillEligible(q,'enhanced'))}
function specialPool(type,level='standard'){return type==='fill'?trainingFillPool(level):Q.filter(q=>q.type===type&&objectiveReady(q))}
function renderSpecialSetup(kind='recite',type='',level='standard',scope='all'){enterPage('specialSetup',()=>renderSpecialSetup(kind,type,level,scope));
kind=kind==='exam'?'exam':'recite';type=SPECIAL_TYPES.includes(type)?type:'';level=['multi','concept'].includes(level)?level:'enhanced';scope=scope==='unmastered'?'unmastered':'all';view='examSetup';
let isExam=kind==='exam',title=isExam?'专项测试':'专项背题',max=type?filterMastery(specialPool(type,level),isExam?'all':scope).length:0,counts=[20,30,40,50,max],unique=[...new Set(counts)].filter(n=>n>0),defaultCount=Math.min(max,type==='fill'?50:20);
app(`<div class="panel exam-setup"><div class="section-title" style="margin-top:0"><div><h2>${title}</h2>${isExam?examHistoryEntry(type?'special-'+type:'special'): ''}<p>${contentTopicId()!=='all'?esc(contentTopicName())+' · ':''}选择一种题型进行集中${isExam?'测试':'背诵'}</p></div>${pageBackButton("返回")}</div>
${!isExam?`<input type="hidden" id="studyMasteryScope" value="${scope}"><div class="notice"><div class="q-actions" role="group" aria-label="背诵范围">${[['all','全部题目'],['unmastered','未掌握题目']].map(([v,t])=>`<button class="btn ${scope===v?'primary':''}" aria-pressed="${scope===v}" onclick="renderSpecialSetup('recite','${type}','${level}','${v}')">${t}${type?'（'+filterMastery(specialPool(type,level),v).length+'）':''}</button>`).join('')}</div><p>未掌握包含未标记、不熟和未掌握；仅跳过已掌握。</p></div>`:''}${!isExam&&(!type||['single','multiple'].includes(type))?thinkBeforeSelectControl():''}<input type="hidden" id="specialType" value="${type}"><div class="field"><label>题型（一次仅选一种）</label><div class="special-type-grid" role="group" aria-label="专项题型">${SPECIAL_TYPES.filter(t=>t!=='fill'||trainingFillPool('enhanced').length).map(t=>`<button class="btn ${type===t?'active':''}" ${specialPool(t,'enhanced').length?'':'disabled'} aria-pressed="${type===t}" onclick="renderSpecialSetup('${kind}','${t}','${level}','${scope}')">${typeName(t)}</button>`).join('')}</div></div>
${type?`<div class="setup-grid" style="margin-top:18px">${type==='fill'?`<input type="hidden" id="fillLevel" value="${level}"><div class="notice">当前范围基础填空 ${trainingFillPool('enhanced').length}题；高难训练仅使用已审核候选。连续独立答对2次推荐下一级，错答回退一级；查看答案不升级，可自由选择。</div><div class="q-actions">${[['enhanced','基础填空'],['multi','高难多空'],['concept','概念客观填空']].filter(([v])=>trainingFillPool(v).length).map(([v,t])=>`<button class="btn ${level===v?'primary':''}" onclick="renderSpecialSetup('${kind}','fill','${v}','${scope}')">${t} · ${trainingFillPool(v).length}题</button>`).join('')}</div><div class="notice">本级建议复习 ${trainingFillPool(level).filter(q=>S.difficultyProgress?.[q.id]?.review||num(S.wrong[q.id]?.count,0)>0).length}题；等级建议仅供参考，不锁题。</div><button class="btn" onclick="startWeakFill('${level}')">单独复习薄弱题</button>`:''}
${isExam?`<div class="field"><label>题目数量 <span id="poolMax" class="muted">当前最多 ${max} 题</span></label>${countPicker('specialCount',max,defaultCount)}</div><div class="field"><label>考试规则</label><select id="examRule"><option value="normal">普通模式（未答可交卷）</option><option value="strict">严格模式（必须全部作答）</option></select></div>`:`${countPicker('reciteBatch',max,Math.min(max,20))}`}</div>`:'<div class="notice" style="margin-top:18px">请先选择一种题型。</div>'}
<div style="margin-top:18px"><button class="btn primary" ${!type||!max?'disabled':''} onclick="${isExam?'beginSpecialExam()':'startSpecialRecite()'}">开始${title}</button></div></div>`);
$$('#countBtns button').forEach(b=>b.onclick=()=>{if(b.disabled)return;$$('#countBtns button').forEach(x=>x.classList.remove('active'));b.classList.add('active')});
if(isExam&&type&&!$('#countBtns .active:not(:disabled)')){let next=$$('#countBtns button').filter(b=>!b.disabled)[0];next?.classList.add('active')}
}
function startWeakFill(level='enhanced',scope='all',n=0){if(!trainingFillPool(level).some(q=>S.difficultyProgress?.[q.id]?.review||S.wrong[q.id]))return toast('本级暂无薄弱题');startFillStudy('sequence',level,scope);if(!session||session.kind!=='fillStudy')return;let items=session.items.filter(i=>S.difficultyProgress?.[i.q.id]?.review||num(S.wrong[i.q.id]?.count,0)>0);if(!items.length)return toast('本级暂无薄弱题');if(n){const byId=new Map(items.map(i=>[i.q.id,i]));items=drawBatch(items.map(i=>i.q),n,'weak-fill/'+level+'/'+scope).map(q=>byId.get(q.id))}session.items=items;session.masteryPool=[...items];current=0;renderQuestion()}
function startSpecialRecite(chosenScope){
let type=$('#specialType')?.value,level=$('#fillLevel')?.value||'enhanced',scope=chosenScope==='unmastered'?'unmastered':chosenScope==='all'?'all':$('#studyMasteryScope')?.value==='unmastered'?'unmastered':'all';if(!SPECIAL_TYPES.includes(type))return toast('请先选择一种题型');
const field=$('#reciteBatch'),hasCount=field?.type==='number'||Number(field?.value)>0;
let batch=hasCount?selectedCount('reciteBatch',specialPool(type,level).length):0;if(hasCount&&!batch)return;if(type==='fill'){startFillStudy('sequence',level,scope,batch);return}
let pool=specialPool(type);startStudySession(batch?drawBatch(filterMastery(pool,scope),batch,'special/'+type+'/'+scope):pool,typeName(type).replace('题','')+'专项背题',scope,true);session.mode='special_recite';session.questionType=type;renderQuestion();
}
function beginSpecialExam(presetType=''){
let type=presetType||$('#specialType')?.value,level=type==='fill'?'enhanced':'standard';if(!SPECIAL_TYPES.includes(type))return toast('请先选择一种题型');
if(type==='fill'){beginExam('fill');return}
let pool=specialPool(type),n=Number($('#specialCount')?.value||$('#countBtns .active')?.dataset.n||0);if(!Number.isInteger(n)||n<1||n>pool.length)return toast(`当前题池最多 ${pool.length} 题，不能生成所选题量`);
// Whole-bank type practice keeps every original ID, including known duplicate groups.
// Smaller papers retain the shared coverage and duplicate-group avoidance strategy.
let picked=drawBatch(pool,n,'special-test/'+type),used=new Set(picked.map(q=>q.id));
if(picked.length<n)picked.push(...shuffle(pool.filter(q=>!used.has(q.id))).slice(0,n-picked.length));
if(picked.length!==n)return toast('组卷题量异常，已阻止进入考试');
let paperId=makePaperId(),items=applyOptionOrders(buildItems(picked,'study'),paperId);
session={kind:'exam',mode:'special_exam',questionType:type,fillLevel:level,strict:$('#examRule').value==='strict',items,started:Date.now(),title:contentTopicTitle(typeName(type).replace('题','')+'专项测试',picked),finished:false,rotationRecorded:false,paperId};current=0;initExamTimer();saveSession();renderQuestion();
}

function makePaperId(){return `P${Date.now().toString(36)}${Math.random().toString(36).slice(2,8)}`}
function beginExam(mode){if(mode!=='fill')return toast('该模式已移除，请使用专项测试或真实模拟');let n=Number($('#specialCount')?.value||$('#countBtns .active')?.dataset.n||0),choice=$('#fillLevel')?.value||'enhanced',level=['multi','concept'].includes(choice)?'ultra':'enhanced',pool=trainingFillPool(choice);if(!Number.isInteger(n)||n<1||n>pool.length){toast(`当前题池最多 ${pool.length} 题，不能生成所选题量`);refreshExamCounts(mode);return}let picked=drawBatch(pool,n,'fill-test/'+choice);if(picked.length<n){let used=new Set(picked.map(q=>q.id));picked.push(...shuffle(pool.filter(q=>!used.has(q.id))).slice(0,n-picked.length))}let items=buildItems(picked,'fill',0,level);if(items.length!==n){toast('组卷题量异常，已阻止进入考试');return}let paperId=makePaperId();assignFillVariantKeys(items);applyOptionOrders(items,paperId);session={kind:'exam',mode:'special_exam',questionType:'fill',fillLevel:level,strict:$('#examRule').value==='strict',items,started:Date.now(),title:contentTopicTitle(`填空专项测试 · ${level==='enhanced'?'增强':'标准'}`,picked),finished:false,rotationRecorded:false,paperId};current=0;initExamTimer();saveSession();renderQuestion()}

// Legacy generator stays callable for old-format regression, but no visible entry links to it.
function renderRealExamSetup(mode='real'){if(usesOriginalPaper())return formingExam(false);if(contentTopicId()!=='all')return renderSpecialSetup('exam');if(Q.length&&Q.every(q=>q.type==='fill')){renderSpecialSetup('exam','fill');toast(`当前题库只含填空题，请使用填空专项测试，可选择全部${Q.length}题`);return;}if(mode==='fillStrong')return renderRealExamSetup('real');enterPage('realSetup',()=>renderRealExamSetup(mode));view='examSetup';let fillCount=10,total=45,title=isOfficialCultureScope()?'企业文化综合模拟':'真实模拟 Ultra';app(`<div class="panel exam-setup"><div class="section-title" style="margin-top:0"><div><h2>${title}</h2>${examHistoryEntry('real')}<p>${isOfficialCultureScope()?'固定45题，含单选、多选、判断和精选填空；整题全对计分':'固定45题，客观填空按逐空规则评分；旧55题记录仍可查看'}</p></div>${pageBackButton("返回")}</div>
<div class="dashboard-grid" style="margin-top:8px"><div class="panel pad"><b>单选题</b><div style="font-size:30px;font-weight:800">15</div></div><div class="panel pad"><b>多选题</b><div style="font-size:30px;font-weight:800">10</div></div><div class="panel pad"><b>判断题</b><div style="font-size:30px;font-weight:800">10</div></div><div class="panel pad"><b>${isOfficialCultureScope()?'精选填空':'增强填空'}</b><div style="font-size:30px;font-weight:800">${fillCount}</div></div></div>
<div class="setup-grid" style="margin-top:18px"><div class="field"><label>试卷总题数</label><div class="notice"><b>${total} 题</b> · 题型数量固定</div></div><div class="field"><label>考试规则</label><select id="realExamRule"><option value="normal">普通模式（未答可交卷）</option><option value="strict">严格模式（必须全部作答）</option></select></div></div>
<div class="notice" style="margin-top:16px">${isOfficialCultureScope()?'正式题库精选51道可填空训练题中选10道，与本卷原题型去重，不额外增加题库总数。':'填空从现有填空池及已核原图的多空候选中按知识点去重选取：3道基础、4道多空、3道概念。题池不足时不会凑数。'}</div>
<div style="margin-top:18px"><button class="btn primary" onclick="beginRealExam('real')">开始${title}</button></div></div>`)}
function beginRealExam(mode='real'){if(usesOriginalPaper())return formingExam(true);if(isOfficialCultureScope())return beginOfficialCultureExam();if(Q.length&&Q.every(q=>q.type==='fill'))return renderRealExamSetup();
  if(mode==='fillStrong')return toast('真实模拟PLUS仅保留历史复盘，请使用45题Ultra');
  const multiIds=Object.keys(ULTRA_MULTI_BY_ID).map(Number),conceptIds=Object.keys(ULTRA_CONCEPT_BY_ID).map(Number),reserved=new Set([...multiIds,...conceptIds,79,114,116,117,119,210,385,410,421]);
  const used=new Set(),regularBlocked=new Set(reserved);
  const singles=pickRealRegular('single',15,regularBlocked);singles.forEach(q=>{used.add(q.id);regularBlocked.add(q.id)});
  const multiples=pickRealRegular('multiple',10,regularBlocked);multiples.forEach(q=>{used.add(q.id);regularBlocked.add(q.id)});
  const judges=pickRealRegular('judge',10,regularBlocked);judges.forEach(q=>{used.add(q.id);regularBlocked.add(q.id)});
  const multi=coveragePick(Q.filter(q=>ULTRA_MULTI_BY_ID[q.id]),4,used);multi.forEach(q=>used.add(q.id));
  const concept=coveragePick(Q.filter(q=>conceptIds.includes(q.id)),3,used);concept.forEach(q=>used.add(q.id));
  const basic=coveragePick(Q.filter(q=>isFillEligible(q,'enhanced')&&!reserved.has(q.id)&&(resolveFillEntry(q,'enhanced')?.stem.match(/______/g)||[]).length===1),3,used);
  if(singles.length!==15||multiples.length!==10||judges.length!==10||multi.length!==4||concept.length!==3||basic.length!==3){toast('已核验题池不足以生成45题，未创建试卷');return}
  if(BANK_RUNTIME&&BANK_RUNTIME.scopeBankIds().some(n=>![...singles,...multiples,...judges,...basic,...multi,...concept].some(q=>q.bankId===n)))return toast('所选题库无法在45题结构内全部覆盖，请缩小范围或补充所缺题型');let paperId=makePaperId(),items=buildItems([...singles,...multiples,...judges],'study');
  items.push(...buildItems(basic,'fill',0,'enhanced'),...buildItems(multi,'fill',0,'ultra'),...buildItems(concept,'fill',0,'ultra'));
  assignFillVariantKeys(items);applyOptionOrders(items,paperId);
  session={kind:'exam',mode:'real',fillLevel:'enhanced',strict:$('#realExamRule').value==='strict',items,started:Date.now(),title:'真实模拟 Ultra',finished:false,rotationRecorded:false,paperId};
  current=0;view='question';initExamTimer();saveSession();renderQuestion();
}
const ALL_OPEN_CANDIDATES=(window.ULTRA_CANDIDATES||[]).filter(x=>x.autoGrade===false),OPEN_CANDIDATES=ALL_OPEN_CANDIDATES.filter(x=>!BANK_RUNTIME||BANK_RUNTIME.scopeBankIds().includes(x.bankId));
function openCandidate(id){return ALL_OPEN_CANDIDATES.find(x=>x.candidateId===id)}
function renderOpenStudy(filter='all'){enterPage('openStudy',()=>renderOpenStudy(filter));
  view='openStudy';let rows=OPEN_CANDIDATES.filter(x=>filter!=='review'||['partial','unmastered'].includes(S.openStudy?.[x.candidateId]?.state)),rated=OPEN_CANDIDATES.filter(x=>['mastered','partial','unmastered'].includes(S.openStudy?.[x.candidateId]?.state));
  let mastered=rated.filter(x=>S.openStudy[x.candidateId].state==='mastered').length;
  app(`<div class="section-title"><div><h2>概念释义与简答训练</h2><p>先独立作答，提交后对照原图依据和要点，再由你自评；系统不把开放回答自动判对</p></div>${pageBackButton("返回题库")}</div>
  <div class="notice">已完成自评 ${rated.length}/${OPEN_CANDIDATES.length}；其中掌握 ${mastered} 题。${rated.length?`已自评题掌握率 ${Math.round(mastered/rated.length*100)}%`:'尚未自评，不生成正确率。'} 自评记录会随账号同步，也可在设置的“备份与恢复”中导出。</div>
  <div class="q-actions"><button class="btn ${filter==='all'?'primary':''}" onclick="renderOpenStudy('all')">全部题目</button><button class="btn ${filter==='review'?'primary':''}" onclick="renderOpenStudy('review')">需要复习</button></div>
  <div class="review-list">${rows.map(x=>{let r=S.openStudy?.[x.candidateId],label={draft:'未提交',submitted:'待自评',mastered:'已掌握',partial:'部分掌握',unmastered:'未掌握'}[r?.state]||'未开始';return `<div class="panel review-item"><h3>${esc(x.stem)}</h3><p>原题 ${x.sourceQuestionIds.map(id=>BANK_RUNTIME?esc(BANK_RUNTIME.label(ALL_Q.find(q=>q.id===id))):'#'+id).join('、')} · 第 ${x.sourceImages.join('、')} 页 · ${label}</p><button class="btn primary small" onclick="renderOpenQuestion('${x.candidateId}')">${r?'继续':'开始'}</button></div>`}).join('')||'<div class="panel empty">暂无需要复习的简答题。</div>'}</div>`);
}
function renderOpenQuestion(id,scrollMode='question'){enterPage('openQuestion',()=>renderOpenQuestion(id));let x=openCandidate(id);if(!x)return renderOpenStudy();view='openQuestion';let r=S.openStudy?.[id]||{answer:'',state:'draft'},revealed=r.state!=='draft',snapshot=r.snapshot||{stem:x.stem,standardAnswer:x.standardAnswer,mandatoryPoints:x.rubric?.mandatoryPoints||[],criticalMisconceptions:x.rubric?.criticalMisconceptions||[]};app(`<div class="section-title"><div><h2>概念释义与简答训练</h2><p>原题 ${x.sourceQuestionIds.map(id=>BANK_RUNTIME?esc(BANK_RUNTIME.label(ALL_Q.find(q=>q.id===id))):'#'+id).join('、')} · ${revealed?'已交卷，按要点自评':'作答阶段，参考答案暂不显示'}</p></div><button class="btn" onclick="${hasPreviousMenu()?'navigateBack()':'renderOpenStudy()'}">返回题目列表</button></div><div class="panel pad open-study-card"><h3 class="question-focus">${esc(snapshot.stem)}</h3><label class="field"><span>我的回答</span><textarea class="transfer-text" rows="7" maxlength="3000" ${revealed?'disabled':''} oninput="setOpenAnswer('${id}',this.value)">${esc(r.answer)}</textarea></label><div class="q-actions">${revealed?`<button class="btn" onclick="openQuestionSource(${x.sourceQuestionIds[0]})">查看原题页</button>`:``}${revealed?'':`<button class="btn primary" onclick="submitOpenAnswer('${id}')">提交后查看参考答案</button>`}</div>${revealed?`<div class="notice open-reference"><b>参考答案</b><p>${esc(snapshot.standardAnswer)}</p><b>自评要点</b><ul>${snapshot.mandatoryPoints.map(p=>`<li>${esc(p)}</li>`).join('')}</ul><b>常见误区</b><ul>${(snapshot.criticalMisconceptions?.length?snapshot.criticalMisconceptions:x.rubric?.criticalMisconceptions||[]).map(p=>`<li>${esc(p)}</li>`).join('')}</ul><p>按要点评估理解：关键概念正确且覆盖要点可选掌握；漏要点选部分掌握；概念混淆选未掌握。准确背诵另到填空模式检验。</p><details><summary>可选：逐点对照（不自动评分）</summary>${snapshot.mandatoryPoints.map(p=>`<label class="rubric-check"><input type="checkbox">${esc(p)}</label>`).join('')}</details></div><div class="q-actions"><button class="btn ${r.state==='mastered'?'primary':''}" onclick="rateOpenAnswer('${id}','mastered')">掌握</button><button class="btn ${r.state==='partial'?'primary':''}" onclick="rateOpenAnswer('${id}','partial')">部分掌握</button><button class="btn ${r.state==='unmastered'?'primary':''}" onclick="rateOpenAnswer('${id}','unmastered')">未掌握</button><button class="btn" onclick="retryOpenAnswer('${id}')">重新作答</button><button class="btn" onclick="nextOpenQuestion('${id}')">下一题</button>${['mastered','partial','unmastered'].includes(r.state)?'<span role="status">自评已保存</span>':''}</div>`:''}</div>`,scrollMode)}
function setOpenAnswer(id,value){if(!openCandidate(id))return;S.openStudy=S.openStudy||{};let r=S.openStudy[id]||{state:'draft',time:Date.now()};if(r.state!=='draft')return;r.answer=String(value).slice(0,3000);r.time=Date.now();S.openStudy[id]=r;queueSave()}
function submitOpenAnswer(id){let x=openCandidate(id),r=S.openStudy?.[id];if(!x||!r?.answer?.trim())return toast('请先填写自己的回答');if(r.state!=='draft')return;r.state='submitted';r.time=Date.now();r.snapshot={stem:x.stem,standardAnswer:x.standardAnswer,mandatoryPoints:[...(x.rubric?.mandatoryPoints||[])],criticalMisconceptions:[...(x.rubric?.criticalMisconceptions||[])]};saveStore();renderOpenQuestion(id,'preserve');exposeSubmittedFeedback()}
function rateOpenAnswer(id,state){let r=S.openStudy?.[id];if(!r||r.state==='draft'||!['mastered','partial','unmastered'].includes(state))return;r.state=state;r.time=Date.now();if(!saveStore())return;renderOpenQuestion(id,'preserve');toast('自评已保存')}
function retryOpenAnswer(id){if(!openCandidate(id))return;S.openStudy[id]={answer:'',state:'draft',time:Date.now(),snapshot:null};saveStore();renderOpenQuestion(id)}

function recordStudyExposure(item){if(session?.kind==='exam'||session?.reviewMode==='original'||item.exposureRecorded)return;let l=S.learning[item.q.id]||(S.learning[item.q.id]=baseLearning());l.totalExposure++;if(item.renderType==='fill')l.fillExposure++;else l.regularExposure++;item.exposureRecorded=true}
function questionTagMarkup(q,renderType,ex){
 const type=typeName(renderType),topic=q.archivedEdition?'':ex?.analysis?.topic?.trim();
 const labels=new Set(q.tags.map(t=>displayText(t).trim()).filter(Boolean));
 if(topic)labels.add(topic);
 labels.delete(type);
 if(q.sourceSheet&&q.tags[0]&&q.sourceSheet===q.tags[0]+"知识"&&q.tags[0]!==topic)labels.delete(q.tags[0]);
 return [...labels].map(label=>`<span class="tag"${label===topic?' title="考点"':''}>${esc(label)}</span>`).join('');
}
// Reuse the mounted sheet while turning pages or revealing the current answer.
function refreshQuestionCard(item,markup,progressText,completedCount,scrollMode){
 if(sheetWindow.items!==session.items)return false;
 if(session.items.length>100&&sheetWindow.current!==current&&sheetWindow.group!==currentSheetGroup())return false;
 const panel=$('#answerPanel'),card=$('.question-card'),sheet=panel?.querySelector?.('.answer-sheet');
 if(!sheet||!card||panel.dataset.paper!==session.paperId)return false;
 const first=session.items.length>100?sheetWindow.group*SHEET_GROUP_SIZE:0;
 const y=scrollMode==='preserve'?window.scrollY:0;
 if(card.dataset.inputKind!==item.renderType)card.dataset.inputKind=item.renderType;
 card.innerHTML=markup;
 for(const index of new Set([sheetWindow.current,current])){
  const cell=sheet.children[index-first];
  if(cell)cell.outerHTML=sheetItemMarkup(session.items[index],index,session.kind==='fillStudy');
 }
 const moved=sheetWindow.current!==current;
 sheetWindow.current=current;
 const progress=panel.querySelector('.sheet-progress');
 progress.dataset.answered=String(completedCount);
 if(progress.textContent!==progressText)progress.textContent=progressText;
 if(moved){
  const last=current===session.items.length-1;
  $('.quick-nav .index-btn').textContent='题号 '+(current+1)+'/'+session.items.length;
  $('.quick-nav .btn:first-child').disabled=current===0;
  $('.quick-nav .primary').textContent=last?(isActiveExam()?'检查/交卷':'完成本轮'):'下一题';
  $('.desktop-page-turns .previous').disabled=current===0;
  $('.desktop-page-turns .next').disabled=last;
 }
 scheduleViewScroll(++renderScrollTicket,scrollMode,y);
 return true;
}
function renderQuestion(scrollMode='question',reuseSheet=false){enterPage('question',renderHome);view='question';if(!session)return navHome(true);if(!session.items.length&&session.masteryPool){app(`<div class="section-title"><h2>${esc(session.title)}</h2>${session.parentFrame?'<button class="btn" onclick="returnToPracticeSource()">返回来源</button>':pageBackButton('返回题库')}</div>${studyScopeControls()}<div class="panel pad"><h3>本范围内没有未掌握题目</h3><p>已掌握的题仍保留在全部题目中，可以随时切换回来复习。</p><button class="btn primary" onclick="setStudyScope('all')">复习全部题目</button></div>`);return}if(!session.items.length)return navHome(true);session.paperId||=makePaperId();
 const prefs=document.querySelector('.question-preferences');
 if(prefs&&typeof prefs.open==='boolean'&&$('#answerPanel')?.dataset.paper===session.paperId)session.questionPreferencesOpen=prefs.open;
 let item=session.items[current],q=item.q;capturePresentation(item);item.visited=true;recordStudyExposure(item);saveSeen(q.id);let isExam=session.kind==='exam',isFillStudy=session.kind==='fillStudy';if(isFillStudy)item.viewed=true;let recite=!isExam&&!session.reviewMode&&(isFillStudy||session.reciteMode||session.mode==='special_recite'||session.title.startsWith('顺序背题')),reciteVisible=recite&&((!thinkBeforeSelectActive(item)&&S.settings.reciteAnswers==='always'&&!item.reciteHidden)||item.reciteRevealed);let locked=!isExam&&item.checked&&!isFillStudy;let reveal=isFillStudy?!!reciteVisible:!!(reciteVisible||(!isExam&&(item.checked||item.showExplanation)));const completedCount=isExam?answeredCount():0;let ex=reveal?explain(q,item.renderType,item.fillLevel,item.fillVariantKey):null;if(ex&&item.presentationSnapshot){ex.answers=itemAnswers(item);if(item.renderType==='fill'&&q.bankId!=='sinotruk_culture_2026')ex.summary=item.presentationSnapshot.why||ex.summary}if(reciteVisible&&!item.checked)item.assisted=true;let fav=S.favorites.includes(q.id);let mastery=S.mastery[q.id]||'';
 const progressText=isExam?`已答 ${completedCount}/${session.items.length} · 未答 ${session.items.length-completedCount}`:isFillStudy?`已看 ${session.items.filter(x=>x.viewed).length}/${session.items.length}`:`已练 ${session.items.filter(x=>x.checked).length}/${session.items.length}`;
 const cardMarkup=`<div class="question-focus question-status" aria-label="当前题目信息"><span class="tag ${item.renderType}">${typeName(item.renderType)}</span><span class="question-position">${current+1} / ${session.items.length}</span>${isTimedSession()?`<div class="exam-timebar" title="切到后台或锁屏自动暂停"><span>⏱ 总用时 <b id="examTimer">${formatDuration(liveTotalMs())}</b></span><span>本题 <b id="questionTimer">${formatQTime(liveQuestionMs())}</b></span></div>`:''}</div>
<div class="q-stem">${esc(itemStem(item))}</div>${isWrongBookRound()? `<p class="muted">${S.wrong[q.id]?.count>0?'还需独立答对 '+S.wrong[q.id].count+' 次':'已移出错题本'}</p>`:''}${item.relatedFrom?`<p class="muted">换个角度 · 与本库原题 #${esc(item.relatedFrom)} 相关</p>`:''}${questionAnswerNotice(item)}${session.planId&&!item.checked&&!reveal&&item.renderType!=='fill'?`<button class="btn small plan-options-toggle" aria-expanded="${!hideStudyOptions(item)}" onclick="togglePlanOptions()">${hideStudyOptions(item)?'展开选项':'收起选项，试着回忆'}</button>`:''}${isFillStudy?(reveal?renderFillStudyAnswer(item):'<div class="notice">答案已隐藏，请先在脑中回忆，再点击查看。</div>'):renderInput(item,locked,reveal)}
${!isExam&&!isFillStudy&&reveal?renderImmediateFeedback(item):''}${!isExam?`<div id="practiceEggSlot" class="egg-nudge-slot ${practiceEggHTML?'has-egg':''}">${practiceEggHTML}</div>`:''}<div class="question-workbench${reveal?' has-result':''}${reveal&&item.checked&&!isFillStudy?' is-graded':''}">${isFillStudy?`<div class="q-actions question-answer-actions"><div class="left"><button class="btn primary" onclick="revealReciteAnswer()">${reveal?'隐藏本题答案':'查看本题答案'}</button><button class="btn" onclick="openQuestionSource(${q.id})">${q.sourceSheet?'查看表格原题':q.bankId==='sinotruk_culture_2025_official'?'查看正式原文':q.type==='fill'?'查看资料出处':'查看原题页'}</button></div><div class="right">${reveal?'':masteryControl(q)}</div></div>`:!isExam?`<div class="q-actions question-answer-actions"><div class="left">${item.checked?'':`<button class="btn primary" onclick="checkStudy()">提交答案</button><button class="btn" onclick="${recite?'revealReciteAnswer()':'viewPracticeAnswer()'}">${recite&&reveal?'收起答案与解析':'查看答案与解析'}</button>`}<button class="btn" onclick="openQuestionSource(${q.id})">${q.sourceSheet?'查看表格原题':q.bankId==='sinotruk_culture_2025_official'?'查看正式原文':q.type==='fill'?'查看资料出处':'查看原题页'}</button></div><div class="right">${reveal?'':masteryControl(q)}</div></div>`:''}
<div class="q-head question-secondary-tools"><div class="question-origin"><p class="question-source-id">${q.sourceSheet&&q.sourceRow?`${esc(q.bankName||q.sourceSheet)} · 原题${esc(q.originalNumber||q.sourceQuestionId||q.id)} · 表格第 ${esc(q.sourceRow)} 行`:`原题号 ${BANK_RUNTIME?esc(BANK_RUNTIME.label(q)):'#'+q.id}`}</p><div class="q-meta">${questionTagMarkup(q,item.renderType,ex)}${q.technicalVerified?'<span class="tag verified">符号英文已核</span>':''}${q.ocrWarning?'<span class="tag warn">建议核对原图</span>':''}</div></div><div class="q-head-tools"><button class="btn small" onclick="openBugFeedback(${q.id})">反馈本题问题</button><button class="btn small ${fav?'good':''}" data-favorite-for="${q.id}" aria-pressed="${fav}" onclick="toggleFav(${q.id})">${fav?'★ 取消收藏':'☆ 收藏至错题本'}</button></div></div></div>
${session.reviewMode?`<div class="review-type-switch" role="group" aria-label="复盘题型"><button class="btn ${session.reviewMode==='presented'?'primary':''}" onclick="setReviewMode('presented')">本场题型</button><button class="btn ${session.reviewMode==='original'?'primary':''}" onclick="setReviewMode('original')">原题题型</button><p class="muted">${session.reviewMode==='original'?'原题仅供对照，不重复计入学习统计。':item.reviewSource?.updatedEdition?'这道错题已按新版更新。':item.legacyReview?'旧记录未保存呈现快照，安全回退到原题题型。':'按本场实际题型复盘，挖空位置保持不变。'}</p></div>`:''}${session.reviewMode==='presented'&&item.reviewSource?`<div class="notice">本场作答：${esc(answerDisplay(item.reviewSource.userAnswer))}</div>`:''}${session.title==='今日复习'?`<div class="recommendation-reason">本题推荐：${esc(reviewReasons(q).join('、'))}</div>`:''}${session.reviewMode&&item.reviewSource?.isCorrect?guessButton(q.id,item.reviewSource.examKey):''}${reveal?renderExplanation(q,ex,item.checked?item.correct:null,isFillStudy||!isExam,{topicInTags:true,item}):''}
${questionPreferences(recite)}
${!isExam?`<div class="q-actions question-inline-nav"><div class="left"><button class="btn" onclick="prevQ()" ${current===0?'disabled':''}>上一题</button></div><div class="right"><button class="btn primary" onclick="nextQ()">${current===session.items.length-1?'完成本轮':'下一题'}</button></div></div>`:''}`;
 if(!reuseSheet||!refreshQuestionCard(item,cardMarkup,progressText,completedCount,scrollMode)){
 const sheetWasOpen=captureSheetPosition();
 app(`<div class="section-title question-session-header"><h2>${esc(session.title)}</h2><div class="q-actions">${sessionBackButton()}${session.planId?'<button class="btn small" onclick="manageSessionPlan()">管理计划</button>':''}<button type="button" class="btn desktop-sheet-toggle" aria-controls="answerPanel" aria-expanded="${!sheetCollapsed()}" onclick="toggleDesktopSheet()">${sheetCollapsed()?'展开答题卡':'向右收起答题卡'}</button>${!session.finished?`<button class="btn small" aria-label="暂停保存，回首页" onclick="pauseAndSave()">保存回首页</button><button class="btn small" aria-label="不保存，回首页" onclick="exitWithoutSaving()">不保存退出</button>`:''}${session.parentFrame?'<button class="btn small" onclick="returnToPracticeSource()">返回来源</button>':''}${session.finished?'<button class="btn small" onclick="navHome()">返回题库</button>':''}</div></div>
<div class="study-layout ${sheetCollapsed()?'sheet-collapsed':''}"><div class="panel question-card" data-input-kind="${esc(item.renderType)}">
${cardMarkup}</div>
<aside id="answerPanel" class="panel side answer-panel" data-paper="${session.paperId}"><div class="answer-panel-head"><h3>${isFillStudy?'背诵导航':'答题卡'}</h3><button class="btn small sheet-locate" onclick="locateCurrentSheetQuestion()">定位当前题</button><button class="btn small answer-panel-close" onclick="toggleAnswerPanel(false)" aria-label="关闭题号索引">关闭</button></div>${answerSheetMarkup()}<div style="margin-top:14px" class="muted sheet-progress" data-answered="${completedCount}">${progressText}</div>${sheetLegend()}${isExam?`<div class="side-timing"><span>总用时</span><b id="examTimerSide">${formatDuration(liveTotalMs())}</b></div><button class="btn danger" style="width:100%;margin-top:10px" onclick="submitExam()">交卷</button>`:''}</aside></div>
${desktopPageTurnMarkup()}<div class="sheet-backdrop" onclick="toggleAnswerPanel(false)"></div><nav class="quick-nav" aria-label="快捷翻题"><button class="btn" onclick="prevQ()" ${current===0?'disabled':''}>上一题</button><button class="btn index-btn" onclick="toggleAnswerPanel(true)">题号 ${current+1}/${session.items.length}</button><button class="btn primary" onclick="nextQ()">${current===session.items.length-1?(isExam?'检查/交卷':'完成本轮'):'下一题'}</button></nav>`,scrollMode);
 restoreSheetPosition(sheetWasOpen);
 }
 requestAnimationFrame(updateTimerUI)}
function fillStem(q,type,level='standard',fillVariantKey=''){if(type!=='fill')return displayText(q.stem);return displayText(resolveFillEntry(q,level,fillVariantKey)?.stem||q.stem)}
function renderFillStudyAnswer(item){return `<div class="fill-study-answer"><div class="fill-answer-summary"><span>${itemNeedsReview(item)?'原题参考答案':'正确答案'}</span><b>${esc(itemAnswers(item).join('；'))}</b><small>先根据独立题干在脑中作答，再核对答案和下方的判断依据。</small></div>${masteryControl(item.q)}</div>`}
function renderInput(item,locked,reveal=false){let q=item.q;if(hideStudyOptions(item)&&!reveal)return '<div class="notice think-select-prompt"><p>先在脑中回想答案，想好后再显示选项。</p><button class="btn primary" onclick="revealStudyOptions()">显示选项，开始作答</button></div>';if(item.renderType==='fill'){let spec=item.presentationSnapshot?.blankConfig?.gradeSpec||resolveFillEntry(q,item.fillLevel,item.fillVariantKey)?.gradeSpec;if(spec){let legacy=typeof item.answer==='string'?`<div class="notice">旧版单框答案（保留原文，不自动拆空）：${esc(item.answer)}</div>`:'',values=Array.isArray(item.answer)?item.answer:spec.blanks.map(()=>''),fields=spec.blanks.map((_,i)=>`<label class="ultra-blank">第 ${i+1} 空${item.retainedBlanks?.includes(i)?'<small>本轮已保留</small>':''}<input type="text" inputmode="text" autocomplete="off" ${locked||item.retainedBlanks?.includes(i)?'disabled':''} value="${esc(values[i]||'')}" oninput="setBlankAnswer(${i},this.value)" onkeydown="blankEnter(event,${i})" enterkeyhint="${i===spec.blanks.length-1?'done':'next'}" aria-label="第 ${i+1} 空答案"></label>`).join('');return `${legacy}<div class="ultra-blank-grid">${fields}</div><p class="muted">每空单独填写，按顺序判分；标点和空格差异不扣分，关键字须准确。每空结果单独保留，整题全对才记为答对。</p>`}let v=Array.isArray(item.answer)?item.answer.join('、'):(item.answer||'');return `<div class="field fill-box"><textarea ${locked?'disabled':''} placeholder="请输入答案；多答案可用顿号、逗号分隔" oninput="setAnswer(this.value)">${esc(displayText(v))}</textarea><div class="fill-hint">本题题干已经人工复核，可脱离原选择题选项独立作答。</div></div>`}let multiple=q.type==='multiple',options=item.optionOrder||q.options;return `<div class="options"${locked||reveal?' data-results-visible':''}>${options.map((o,i)=>{let sel=multiple?Array.isArray(item.answer)&&item.answer.includes(o):item.answer===o;let cls=sel?'selected':'';if(locked||reveal){let isC=itemAnswers(item).some(a=>cleanAns(a)===cleanAns(o));if(isC)cls+=' correct';else if(sel)cls+=' wrong'}return `<button class="option ${cls}" aria-pressed="${!!sel}" onclick="chooseOption(${i})" ${locked?'disabled':''}><span class="letter">${String.fromCharCode(65+i)}</span><span class="option-text">${esc(displayText(o))}</span>${locked||reveal?`<span class="option-result">${itemAnswers(item).some(a=>cleanAns(a)===cleanAns(o))?'✓ '+keyedOptionLabel(item):sel?'你的选择':''}</span>`:''}</button>`}).join('')}</div>`}
function setAnswer(v){session.items[current].answer=v;if(isActiveExam())queueSaveSession();else queuePracticeSave()}
function setBlankAnswer(index,value){let item=session?.items?.[current],spec=item?.presentationSnapshot?.blankConfig?.gradeSpec||resolveFillEntry(item?.q,item?.fillLevel,item?.fillVariantKey)?.gradeSpec;if(item?.retainedBlanks?.includes(index)||item?.checked)return;if(!spec||!Number.isInteger(index)||index<0||index>=spec.blanks.length)return;if(!Array.isArray(item.answer)||item.answer.length!==spec.blanks.length)item.answer=spec.blanks.map(()=>'');item.answer[index]=String(value).slice(0,300);if(isActiveExam())queueSaveSession();else queuePracticeSave()}
function cancelQueuedExamSave(){
 if(examSaveTimer!==null)clearTimeout(examSaveTimer);
 examSaveTimer=null;examSaveStarted=0;
}
// Journal all choices since the last complete save, including rapid moves between questions.
function examChoiceKey(paperId){return 'shenrenliu_exam_choice_'+paperId}
function forgetExamChoice(paperId){
 try{window.sessionStorage?.removeItem(examChoiceKey(paperId))}catch{}
}
function saveExamChoice(){
 try{
  const storage=window.sessionStorage,base=S.lastSession;
  if(!storage||base?.paperId!==session.paperId){saveSession();return}
  const changes=[];
  session.items.forEach((item,index)=>{
   const before=base.answers[index],after=item.answer;
   if(item.renderType==='fill'||before===after||JSON.stringify(before)===JSON.stringify(after))return;
   changes.push({index,id:item.q.id,before,after});
  });
  storage.setItem(examChoiceKey(session.paperId),JSON.stringify({
   started:base.started,baseTime:base.totalActiveMs,current,changes,
   totalActiveMs:Math.round(session.totalActiveMs||0),timeMs:session.items.map(i=>Math.round(i.timeMs||0))
  }));
 }catch{saveSession();return}
 queueSaveSession(true);
}
function recoverExamChoice(snap){
 try{
  const p=JSON.parse(window.sessionStorage?.getItem(examChoiceKey(snap.paperId))||'null');
  if(!p||p.started!==snap.started)return false;
  const legacy=!Array.isArray(p.changes);
  if(legacy?p.index!==snap.current:p.baseTime!==snap.totalActiveMs)return false;
  const position=legacy?p.index:p.current,changes=legacy?[p]:p.changes;
  if(!Number.isInteger(position)||position<0||position>=snap.ids.length||changes.length>snap.ids.length)return false;
  for(const {index,id,before,after} of changes){
   if(!Number.isInteger(index)||snap.ids[index]!==id||JSON.stringify(before)!==JSON.stringify(snap.answers[index]))return false;
   const order=snap.optionOrders[index],type=snap.renderTypes[index];
   if(type==='multiple'){
    if(!Array.isArray(after)||after.length>order.length||new Set(after).size!==after.length||after.some(v=>!order.includes(v)))return false;
   }else if(!['single','judge'].includes(type)||!order.includes(after))return false;
  }
  if(!legacy){
   if(!Number.isFinite(p.totalActiveMs)||p.totalActiveMs<snap.totalActiveMs||p.totalActiveMs>86400000)return false;
   if(!Array.isArray(p.timeMs)||p.timeMs.length!==snap.ids.length||p.timeMs.some(t=>!Number.isFinite(t)||t<0||t>86400000))return false;
   snap.totalActiveMs=p.totalActiveMs;
   snap.timeMs=p.timeMs;
  }
  for(const change of changes)snap.answers[change.index]=change.after;
  snap.current=position;
  return true;
 }catch{return false}
}
function queueSaveSession(choiceJournaled=false){
 if(!isActiveExam())return;
 const paper=session,now=performance.now();
 if(examSaveTimer!==null)clearTimeout(examSaveTimer);
 else examSaveStarted=now;
 // Coalesce quick taps, with a bound even during continuous input.
 const delay=Math.max(0,Math.min(choiceJournaled?320:150,(choiceJournaled?1600:500)-(now-examSaveStarted)));
 examSaveTimer=setTimeout(()=>{
  cancelQueuedExamSave();
  if(session===paper&&isActiveExam())saveSession();
 },delay);
}
// Keep the question and manual answer-sheet scroll position intact on selection.
function updateOptionSelection(item,wasComplete){
 const options=$$('.options .option');
 if(!options.length||!options.every(b=>b.classList&&b.setAttribute)){renderQuestion('preserve');return}
 const order=item.optionOrder||item.q.options;
 options.forEach((button,i)=>{
  const selected=item.q.type==='multiple'?item.answer.includes(order[i]):item.answer===order[i];
  if(button.classList.contains('selected')===selected)return;
  button.classList.toggle('selected',selected);
  button.setAttribute('aria-pressed',String(selected));
  const label=button.querySelector('.option-result');
  if(label){
   const right=button.classList.contains('correct');
   button.classList.toggle('wrong',selected&&!right);
   label.textContent=right?'✓ '+keyedOptionLabel(item):selected?'你的选择':'';
  }
 });
 const complete=isQuestionComplete(item);
 if(wasComplete===complete)return;
 const cell=$('.answer-sheet')?.querySelector?.('.sheet-item.current');
 if(cell)cell.outerHTML=sheetItemMarkup(item,current,false);
 const progress=$('.sheet-progress');
 if(progress&&isActiveExam()){
  const previous=Number(progress.dataset?.answered);
  const count=Number.isFinite(previous)?previous+(complete?1:-1):answeredCount();
  if(progress.dataset)progress.dataset.answered=String(count);
  progress.textContent=`已答 ${count}/${session.items.length} · 未答 ${session.items.length-count}`;
 }
}
function chooseOption(i){
 const item=session?.items[current];
 if(!item||session.finished||item.checked&&session.kind!=='exam'||hideStudyOptions(item))return;
 const value=(item.optionOrder||item.q.options)[i];
 if(value===undefined||item.q.type!=='multiple'&&item.answer===value)return;
 const wasComplete=isQuestionComplete(item);
 if(item.q.type==='multiple'){
  const selected=Array.isArray(item.answer)?item.answer:[];
  item.answer=selected.includes(value)?selected.filter(x=>x!==value):[...selected,value];
 }else item.answer=value;
 updateOptionSelection(item,wasComplete);
 if(isActiveExam())saveExamChoice();else queuePracticeSave()
}
function baseLearning(){return {attempts:0,correct:0,wrong:0,streak:0,totalMs:0,timedAttempts:0,assistedCorrect:0,lowConfidenceCorrect:0,totalExposure:0,regularExposure:0,fillExposure:0,lastSeenRound:0,last:0,due:0}}
function syncLowConfidenceContribution(item){let low=item.confidencePhase==='before'&&!item.assisted&&!!item.correct&&!!item.attemptRecorded&&['hesitant','guess'].includes(item.confidence),previous=!!item.lowConfidenceContribution,x=S.learning[item.q.id]||baseLearning();if(low!==previous){x.lowConfidenceCorrect=Math.max(0,num(x.lowConfidenceCorrect,0)+(low?1:-1));if(low)x.due=Math.min(x.due||Infinity,Date.now()+86400000)}item.lowConfidenceContribution=low;S.learning[item.q.id]=x}
const SCORE_EGGS={score100:{quote:'春风得意马蹄疾，一日看尽长安花。',verdict:'满分，今天这套没给你留下什么机会。'},score90:{quote:'会当凌绝顶，一览众山小。',verdict:'这套打得很稳，错题收一下就更漂亮了。'},score80:{quote:'行百里者半九十。',verdict:'离90分不远，回头把这几道错题收了。'},score70:{quote:'知不足，然后能自反也；知困，然后能自强也。',verdict:'方向是对的，再把薄弱题型补一轮。'},score60:{quote:'路漫漫其修远兮，吾将上下而求索。',verdict:'及格是及格了，就是落地时擦了下起落架。'},scoreLow:{quote:'胜败兵家事不期。',verdict:'这套题对你实施了一次精准打击，先收错题。'},score40:{quote:'知耻近乎勇。',verdict:'先别急着再开一套，把今天的错题狠狠干明白。'},score20:{quote:'不积跬步，无以至千里。',verdict:'下降空间不大了；换个角度，后面基本都是上涨空间。'}};
const makeEggPool=(id,rows)=>rows.map((x,i)=>({key:`${id}-${i+1}`,quote:x[0],verdict:x[1],rare:!!x[2]}));
const EGG_TEXT_POOLS={
keenPair:makeEggPool('keenPair',[['','两道长得像的题，你都答对了。噜噜把橘子印盖在它俩中间。'],['','我把这对易混题并排一放，你两边都选中了。给橘子帽扶正，致敬！'],['','这两道题能穿同一件外套，答案可得各自看。你这一对都拿下啦。']]),
coldRecall:makeEggPool('coldRecall',[['','上次卡住的这道题，隔了一天，你自己想起来了。'],['','噜噜翻到旧错题，这回你先说出了答案。'],['','昨天卡住的地方，今天自己想起来了。我把压在答案上的橘子拿走啦。']]),
dualCraft:makeEggPool('dualCraft',[['','这张混合卷里，铸造和锻造你都拿到了九成。'],['','两本工艺题库，一张卷子。噜噜给你盖个双修章。'],['','铸造、锻造两边都过了九成，噜噜这张答卷要盖左右两个爪印。']]),
score100:makeEggPool('score100',[['春风得意马蹄疾，一日看尽长安花。','满分，今天这套没给你留下什么机会。'],['长风破浪会有时，直挂云帆济沧海。','这一套已经拿下，下一套照这个状态继续。'],['会当凌绝顶，一览众山小。','100分，系统暂时找不到需要挑的毛病。'],['','神人刘沉默了三秒：这还复习啥啊？——随后默默递上下一套题。',true],['','这一整张卷子都答对啦。我对着水面数了两遍，帽子都乐歪了。']]),
score90:makeEggPool('score90',[['会当凌绝顶，一览众山小。','这套打得很稳，错题收一下就更漂亮了。'],['欲穷千里目，更上一层楼。','已经进高分区了，剩下的是把薄弱点磨平。'],['千淘万漉虽辛苦，吹尽狂沙始到金。','不是碰巧，是前面的复习开始兑现了。'],['博观而约取，厚积而薄发。','稳定比偶尔一次高分更值钱。']]),
score80:makeEggPool('score80',[['行百里者半九十。','离90分不远，把错题收掉就行。'],['锲而不舍，金石可镂。','整体不错，别让熟悉的错题反复偷分。'],['欲穷千里目，更上一层楼。','再补一轮薄弱点，就能站上90分。'],['不积跬步，无以至千里。','这一步走得稳，下一步继续。']]),
score70:makeEggPool('score70',[['知不足，然后能自反也；知困，然后能自强也。','已经找到薄弱点，按错题类型补。'],['路漫漫其修远兮，吾将上下而求索。','底子在，接下来把失分项收回来。'],['锲而不舍，金石可镂。','七十分不是终点，是修补清单。'],['不积跬步，无以至千里。','先拿下一类题，再拿下一类。']]),
score60:makeEggPool('score60',[['路漫漫其修远兮，吾将上下而求索。','及格是及格了，就是落地时擦了下起落架。'],['不积跬步，无以至千里。','先把最容易拿回来的分拿回来。'],['知不足，然后能自反也。','过线了，但错题还在排队。'],['锲而不舍，金石可镂。','稳住及格线，再往上磨。']]),
scoreLow:makeEggPool('scoreLow',[['胜败兵家事不期。','这套题对你实施了一次精准打击，先别急着开下一套。'],['知不足，然后能自反也。','问题已经暴露，接下来反而好办。'],['不积跬步，无以至千里。','从错得最多的一类开始收。'],['','本次表现有点散，先复盘再开新卷。']]),
score40:makeEggPool('score40',[['知耻近乎勇。','先把今天的错题狠狠干明白，再谈下一套。'],['不积跬步，无以至千里。','别想着一口吃完，先认真拿下一类题。'],['路漫漫其修远兮，吾将上下而求索。','这次先认清路，下次再把分拿回来。'],['','本场失分很多，但每一道错题都是明确的入口。']]),
score20:makeEggPool('score20',[['','成绩已经没有太大的下降空间了；换个角度，后面基本都是上涨空间。'],['','神人刘看了一眼成绩，又看了一眼题库：行，咱从第一道错题开始。',true],['不积跬步，无以至千里。','今天先认真拿下一道题。'],['知不足，然后能自反也。','分数很低，但复盘价值很高。']]),
streak10:makeEggPool('streak10',[['锲而不舍，金石可镂。','十连对，手感已经起来了。'],['千淘万漉虽辛苦，吹尽狂沙始到金。','十题连续拿下，状态在线。'],['','十连对达成，继续稳住。'],['','十连对！我用爪子数到一半，只好借橘子凑了个位。']]),streak20:makeEggPool('streak20',[['千淘万漉虽辛苦，吹尽狂沙始到金。','二十连对，这不是蒙出来的。'],['锲而不舍，金石可镂。','二十题一口气拿下。'],['','系统正在努力寻找你的薄弱点。',true],['','数到二十，池边这一排爪印都排满了。']]),
wrong3:makeEggPool('wrong3',[['一鼓作气，再而衰，三而竭。','所以第四题，咱争取别再竭了。'],['知不足，然后能自反也。','三连错，先放慢一点。'],['','连续三题没拿下，先认真读完下一题。'],['','噜噜先把勾选的爪子收回来。下一题，咱把最后半句也念完。']]),wrong5:makeEggPool('wrong5',[['','神人刘重新确认了一遍答案：题库没坏。'],['不积跬步，无以至千里。','五连错，先从一道题开始止跌。'],['','手先停一停，脑子跟上再点。',true],['','把最拿不准的一项指给我。这回只弄明白它为什么选或者不选。']]),wrong10:makeEggPool('wrong10',[['不积跬步，无以至千里。','建议暂停随机作答，先认真看完一道题。'],['知不足，然后能自反也。','十连错已经足够说明问题，先复盘。'],['','本轮先暂停冲锋，改为逐题拆解。']]),
repeat3:makeEggPool('repeat3',[['','又是你俩。'],['知不足，然后能自反也。','这道题累计答错三次，换个记法。'],['','熟悉的题，熟悉的失分。'],['','又在这道题碰头啦。上回选的理由，你还记得是哪一步拐弯吗？']]),repeat5:makeEggPool('repeat5',[['','有些相遇是缘分，有些相遇是错题。'],['山重水复疑无路，柳暗花明又一村。','第五次了，这回把原因一起记住。'],['','这道题已经申请成为常驻嘉宾。',true]]),
corrected:makeEggPool('corrected',[['山重水复疑无路，柳暗花明又一村。','这道反复错的题，终于被你真正拿下了。'],['锲而不舍，金石可镂。','顽固错题已纠正。'],['','这次不是眼熟，是真的会了。'],['','这道老熟题终于松口了，橘子皮上的小问号可以擦掉了。']]),improved:makeEggPool('improved',[['欲穷千里目，更上一层楼。','这次进步很明显，继续保持。'],['博观而约取，厚积而薄发。','分数上涨，是前面复习的回音。'],['','比上一场明显更稳了。'],['','比起上次这类卷子，你这回拿回了分。噜噜给两张答卷夹在一块儿了。']]),comeback:makeEggPool('comeback',[['穷且益坚，不坠青云之志。','前面挨了几下，后面真让你救回来了。'],['山重水复疑无路，柳暗花明又一村。','后半程把局面扳了回来。'],['','开局不顺，收尾漂亮。'],['','后半张卷子答得更准。刚才浮在水里的橘子，又被你稳稳顶起来了。']]),rapidGuess:makeEggPool('rapidGuess',[['','手速很好。可惜这是题库，不是抢红包。'],['','经系统研判：您刚才主要使用了第六感答题法。',true],['不积跬步，无以至千里。','慢一点，正确率会比手速更有用。']]),lateNight:makeEggPool('lateNight',[['三更灯火五更鸡，正是男儿读书时。','不过今天学到这也够了，别拿熬夜当进度。'],['盛年不重来，一日难再晨。','该记的明天还能接着记，睡眠也算学习效率。'],['','书可以明天接着背，觉还是建议今天睡。',true],['','池边都听得到小橘子打呼噜了。题本放我这儿，明天再翻。']]),title:makeEggPool('title',[['博观而约取，厚积而薄发。','新的学习称号已经解锁。'],['不积跬步，无以至千里。','积累够了，称号自然来了。'],['锲而不舍，金石可镂。','这是学习记录给出的称号。']])};
function scoreEggId(score){return score===100?'score100':score>=90?'score90':score>=80?'score80':score>=70?'score70':score>=60?'score60':score>=40?'scoreLow':score>=20?'score40':'score20'}
function closeEasterEgg(){$('#eggModal')?.classList.add('hidden');practiceEggHTML='';$('#eggNudge')?.remove();if(eggNudgeTimer)clearTimeout(eggNudgeTimer)}
function pickEggCopy(id,random=Math.random){
 const pool=EGG_TEXT_POOLS[id]||[],recent=S.easterEggs?.recentCopyKeys||[];
 let choices=pool.filter(entry=>!recent.includes(entry.key)&&(!entry.rare||random()<.08));
 if(!choices.length&&pool.length){
  const common=pool.filter(entry=>!entry.rare),eligible=common.length?common:pool;
  const oldest=Math.min(...eligible.map(entry=>recent.lastIndexOf(entry.key)));
  choices=eligible.filter(entry=>recent.lastIndexOf(entry.key)===oldest);
 }
 return choices[Math.floor(random()*choices.length)]||{key:`${id}-fallback`,quote:'',verdict:EGG_CATALOG[id]?.name||''};
}
function canShowEgg(id,force=false){let e=S.easterEggs||(S.easterEggs=emptyEggState()),now=Date.now(),last=num(e.lastShown[id],0);return !!EGG_CATALOG[id]&&(force||(now-eggRuntime.lastAt>=45000&&now-last>=10*60000))}
function commitShownEggs(ids,copyKeys,title=''){let e=S.easterEggs||(S.easterEggs=emptyEggState()),now=Date.now();for(const id of ids){e.discovered=[...new Set([...(e.discovered||[]),id])];e.lastShown[id]=now;e.recent=[...(e.recent||[]).filter(x=>x!==id),id].slice(-8)}e.recentCopyKeys=[...(e.recentCopyKeys||[]).filter(key=>!copyKeys.includes(key)),...copyKeys].slice(-12);if(title){e.titles=[...new Set([...(e.titles||[]),title])];e.currentTitle=title}eggRuntime.lastAt=now;saveStore()}
function showEasterEgg(id,data='',force=false,extras=[],title=''){if(S.settings.eggMuted)return false;if(!canShowEgg(id,force))return false;if(view==='question'&&session?.kind!=='exam')return showPracticeEgg(id,data,title);let body=$('#eggBody'),modal=$('#eggModal');if(!body||!modal)return false;let main=pickEggCopy(id),visibleExtras=consolidateEggCandidates(extras).filter(x=>x!==id).slice(0,2),extraCopies=visibleExtras.map(x=>({id:x,copy:pickEggCopy(x)})),meta=EGG_CATALOG[id];body.innerHTML=`<div class="egg-content"><div class="egg-icon">${meta.icon}</div>${main.quote?`<blockquote>${esc(main.quote)}</blockquote>`:''}<div class="egg-verdict">${esc(main.verdict)}</div>${data?`<div class="egg-data">${esc(data)}</div>`:''}${extraCopies.length||title?`<div class="egg-extra"><b>本场额外发现</b>${extraCopies.map(x=>`<span>${EGG_CATALOG[x.id].icon} ${esc(EGG_CATALOG[x.id].name)}${x.id==='keenPair'?' · '+esc(x.copy.verdict):''}</span>`).join('')}${title?`<span>👑 新称号：${esc(title)}</span>`:''}</div>`:''}</div>`;modal.classList.remove('hidden');commitShownEggs([id,...visibleExtras,title?'title':''].filter(Boolean),[main.key,...extraCopies.map(x=>x.copy.key)],title);return true}
function eggFamily(id){return id.startsWith('streak')?'streak':id.startsWith('wrong')?'wrong':id.startsWith('repeat')?'repeat':id}
function consolidateEggCandidates(ids=[]){let rank={streak10:10,streak20:20,wrong3:3,wrong5:5,wrong10:10,repeat3:3,repeat5:5},best=new Map;for(const id of ids){let f=eggFamily(id),old=best.get(f);if(!old||(rank[id]||0)>(rank[old]||0))best.set(f,id)}return [...best.values()]}
function eligibleTitle(){let e=S.easterEggs||(S.easterEggs=emptyEggState()),ag=S.aggregateStats||emptyAggregate(),seen=Object.keys(S.seen||{}).length,corrected=Object.values(S.wrong||{}).filter(x=>x.corrected).length,scores=(S.history||[]).slice(0,5).map(x=>x.score),title='初窥门径';if((ag.totalAnswers||0)>=100)title='渐入佳境';if(scores.filter(x=>x>=90).length>=3)title='胸有成竹';if((ag.totalAnswers||0)>=500&&corrected>=20)title='炉火纯青';if(seen>=400&&scores.length>=5&&scores.every(x=>x>=90))title='登峰造极';if(seen>=480&&scores.length>=5&&scores.every(x=>x>=95)&&corrected>=40)title='神人降临';return title!=='初窥门径'&&!(e.titles||[]).includes(title)?title:''}
function checkTitleUnlocks(){let title=eligibleTitle();if(!title)return '';if(session?.kind==='exam'&&session.finished){session._eggTitleCandidate=title;return title}return showEasterEgg('title',`累计作答 ${S.aggregateStats?.totalAnswers||0} 题次`,false,[],title)?title:''}
function processAnswerEgg(item,correct,assisted,beforeWrong){if(assisted)return;let e=S.easterEggs||(S.easterEggs=emptyEggState());e.answerStreak=correct?{correct:num(e.answerStreak?.correct,0)+1,wrong:0}:{correct:0,wrong:num(e.answerStreak?.wrong,0)+1};let s=correct?e.answerStreak.correct:e.answerStreak.wrong,id='',w=S.wrong[item.q.id]||{},repeats=w.wrongTotal||0;if(correct&&(s===10||s===20))id=s===20?'streak20':'streak10';if(!correct&&[3,5,10].includes(s))id=s===10?'wrong10':s===5?'wrong5':'wrong3';if(!correct&&!id&&(repeats===3||repeats===5))id=repeats===5?'repeat5':'repeat3';if(correct&&beforeWrong>=3&&(w.corrected||w.independentCorrectStreak>=2))id='corrected';if(correct&&beforeWrong>0&&w.independentCorrectStreak===1&&w.lastWrong>0&&Date.now()-w.lastWrong>=86400000&&!e.discovered.includes('coldRecall'))id='coldRecall';if(session?.kind==='exam'&&session.finished){if(id)session._eggCandidates=[...(session._eggCandidates||[]),id];checkTitleUnlocks();return}if(id)showEasterEgg(id,id==='coldRecall'?'距上次答错已超过24小时':id.startsWith('repeat')?`本题累计答错 ${repeats} 次`:`当前连续${correct?'答对':'答错'} ${s} 题`);checkTitleUnlocks();maybeLateNight()}
function maybeLateNight(){let h=window.BEIJING_CLOCK?.parts().hour??new Date(Date.now()+8*3600000).getUTCHours(),e=S.easterEggs||(S.easterEggs=emptyEggState()),now=Date.now();if((h>=23||h<3)&&now-num(e.lastNightAt,0)>7*86400000&&Math.random()<.08&&showEasterEgg('lateNight')){e.lastNightAt=now;saveStore()}}
const milestoneDescriptions={
 keenPair:'同一份完整试卷里，独立答对一对铸造或锻造的易混题',
 firstPaper:'独立完成并交回第一份完整试卷',singleSweep:'一场考试中至少十道单选全部答对',judgeSweep:'一场考试中至少十道判断全部答对',multiSweep:'一场考试中至少五道多选全部答对',
 firstRepair:'独立答对并移出第一道错题',deepRepair:'一道累计错过三次的题已补足答对次数',planRecall:'按今日计划独立回想起一道题',hundredAnswers:'累计完成一百次作答',fivePapers:'累计交回五份试卷'
};
function unlockMilestone(key){
 const state=S.easterEggs;if(!state||state.discovered.includes(key))return;
 state.discovered.push(key);state.lastShown[key]=Date.now();
}
function paperMilestones(items){
 if(items.length&&items.every(isQuestionComplete))unlockMilestone('firstPaper');
 if(S.aggregateStats.totalExams>=5)unlockMilestone('fivePapers');
 for(const [type,limit,key] of [['single',10,'singleSweep'],['judge',10,'judgeSweep'],['multiple',5,'multiSweep']]){
  const group=items.filter(i=>i.renderType===type);if(group.length>=limit&&group.every(i=>i.correct&&!i.assisted))unlockMilestone(key);
 }
}
let atlasOrigin='settings';
function renderEggAtlas(returnTo='settings'){atlasOrigin=returnTo;view='eggAtlas';enterPage('eggAtlas',()=>renderEggAtlas(returnTo));let e=S.easterEggs||(S.easterEggs=emptyEggState()),got=new Set(e.discovered||[]),notes={...milestoneDescriptions,coldRecall:'答错至少24小时后，首次独立答对该题',dualCraft:'完成50题铸锻双库卷，两个专业分别达到90%正确率',score100:'满分表现',score90:'高分表现',score80:'接近高分',score70:'继续补强',score60:'低空过线',scoreLow:'低分复盘',score40:'重点补弱',score20:'重新起步',streak10:'连续答对',streak20:'长连对',wrong3:'连续答错',wrong5:'连错提醒',wrong10:'暂停乱答',repeat3:'同题反复错',repeat5:'顽固错题',corrected:'错题纠正',improved:'成绩进步',comeback:'后程逆转',rapidGuess:'过快低正确率',lateNight:'深夜学习提醒',title:'称号解锁'},cards=Object.entries(EGG_CATALOG).map(([id,x])=>`<div class="egg-entry ${got.has(id)?'':'locked'}"><b>${got.has(id)?x.icon+' '+esc(x.name):'？？？'}</b><small>${got.has(id)?esc(notes[id]||'学习事件'):'继续学习解锁'}</small></div>`).join('');app(`<div class="section-title"><div><h2>彩蛋图鉴</h2><p>已发现 ${got.size} / ${Object.keys(EGG_CATALOG).length} · 当前称号：${esc(e.currentTitle||'初窥门径')}</p></div><button class="btn" onclick="returnFromEggAtlas('${esc(returnTo)}')">返回</button></div><div class="egg-atlas">${cards}</div>`)}
function returnFromEggAtlas(where='settings'){if(where==='settings'){renderHome();openSettings()}else if(where==='history')renderHistory();else navHome()}
function isWrongBookRound(){
 if(session?.collectionKind)return session.collectionKind==='wrong';
 // Old practice and exam saves predate the collectionKind field.
 return session?.parentFrame?.kind==='wrongBook'||/^(?:错题背诵 · |错题本测试(?:$| · ))/.test(session?.title||'');
}
function updateWrongRecord(item,correct,assisted){let id=item.q.id,w=S.wrong[id]||{count:0,wrongTotal:0,wrongStreak:0,lastWrong:0,lastCorrect:0,independentCorrectStreak:0,assistedCorrect:0,recentResult:'',corrected:false},now=Date.now();if(!correct){w.lastPresentation=capturePresentation(item);w.lastUserAnswer=structuredClone(item.answer);if(!w.count)w.count=1;else if(isWrongBookRound())w.count++;w.wrongTotal++;w.wrongStreak++;w.lastWrong=now;w.independentCorrectStreak=0;w.recentResult='wrong';w.corrected=false}else if(assisted||item.confidence==='guess'){w.assistedCorrect++;w.lastCorrect=now;w.independentCorrectStreak=0;w.recentResult='assistedCorrect'}else{w.lastCorrect=now;w.wrongStreak=0;w.independentCorrectStreak++;w.recentResult='independentCorrect';if(w.count>0){item.wrongCredit=true;w.count--;w.corrected=w.count===0;if(w.corrected){unlockMilestone('firstRepair');if(w.wrongTotal>=3)unlockMilestone('deepRepair')}}}if(w.wrongTotal||w.count||w.corrected)S.wrong[id]=w}
function recordAggregateAttempt(item,correct){let a=S.aggregateStats||(S.aggregateStats=emptyAggregate()),type=typeName(item.renderType),ms=num(item.timeMs,0),q=item.q;a.totalAnswers++;a.totalCorrect+=correct?1:0;if(ms>0)a.totalStudyMs+=ms;let t=a.byType[type]||(a.byType[type]={attempts:0,correct:0,totalMs:0});t.attempts++;t.correct+=correct?1:0;t.totalMs+=ms;let p=a.byQuestion[q.id]||(a.byQuestion[q.id]={attempts:0,correct:0,wrong:0,totalMs:0});p.attempts++;p.correct+=correct?1:0;p.wrong+=correct?0:1;p.totalMs+=ms;for(const tag of q.tags||[]){let z=a.byTag[tag]||(a.byTag[tag]={attempts:0,correct:0,totalMs:0});z.attempts++;z.correct+=correct?1:0;z.totalMs+=ms}let week=new Date().toISOString().slice(0,10),ws=a.weeks[week]||(a.weeks[week]={attempts:0,correct:0,totalMs:0});ws.attempts++;ws.correct+=correct?1:0;ws.totalMs+=ms}
function sanitizeDifficultyProgress(raw){let out={};if(!raw||typeof raw!=='object')return out;for(let q of ALL_Q){let r=raw[q.id];if(r&&typeof r==='object')out[q.id]={level:Math.floor(num(r.level,0,2)),streak:Math.floor(num(r.streak,0,9999)),review:!!r.review,knowledgeKey:String(r.knowledgeKey||'Q'+q.id).slice(0,100)}}return out}
function recordDifficulty(item,correct,assisted){let ids=itemGradeSpec(item)?.sourceQuestionIds||[item.q.id];S.difficultyProgress=S.difficultyProgress||{};for(let id of ids){let p=S.difficultyProgress[id]||{level:0,streak:0,review:false,knowledgeKey:itemGradeSpec(item)?.knowledgeKey||'Q'+id};let level=ULTRA_CONCEPT_BY_ID[item.q.id]&&item.fillLevel==='ultra'?2:item.fillLevel==='ultra'?1:0;if(!correct){p.level=Math.max(0,p.level-1);p.streak=0;p.review=true}else if(assisted){p.streak=0;p.review=true}else if(level>=p.level){p.streak++;p.review=false;if(p.streak>=2){p.level=Math.min(2,p.level+1);p.streak=0}}S.difficultyProgress[id]=p}}
function updateLearning(item,correct,assisted=false){if(item.renderType!=='fill'&&!objectiveReady(item.q))return false;if(item.attemptRecorded)return false;recordDifficulty(item,correct,assisted);let id=item.q.id;delete S.pendingPractice[id];let x=S.learning[id]||baseLearning(),now=Date.now(),ms=num(item.timeMs,0),beforeWrong=num(S.wrong[id]?.wrongTotal,0);x.attempts++;x.correct+=correct?1:0;x.wrong+=correct?0:1;x.streak=correct&&!assisted?x.streak+1:0;if(ms>0){x.totalMs+=ms;x.timedAttempts++}if(correct&&assisted)x.assistedCorrect++;x.last=now;let days=!correct?1:assisted?1:Math.min(30,Math.max(1,2**Math.min(5,x.streak-1)));x.due=now+days*86400000;S.learning[id]=x;item.attemptRecorded=true;syncLowConfidenceContribution(item);item.assistedResult=!!(correct&&assisted);updateWrongRecord(item,correct,assisted);recordAggregateAttempt(item,correct);recordPlanAttempt(item,correct?(assisted||['hesitant','guess'].includes(item.confidence)?'assisted':'remembered'):'again');if(S.aggregateStats.totalAnswers>=100)unlockMilestone('hundredAnswers');if(session?.planId&&correct&&!assisted)unlockMilestone('planRecall');processAnswerEgg(item,correct,assisted,beforeWrong);return true}
function recordPlanAttempt(item,rating){const id=(session?.paperId||makePaperId())+'_q'+item.q.id;window.STUDY_PLANS?.recordQuestion(item.q,rating,id,session?.planId,session?.planSlot);item.planRecorded=true;}
function ratePlanRecall(rating){if(session?.planId){flushExamTimer();if(planLimitReached())return;}const item=session?.items?.[current];if(!session?.planId||!item||item.planRecorded||!['remembered','assisted','again'].includes(rating)||!(item.checked||item.showExplanation||item.reciteRevealed))return;const previous={...S.learningPlans};recordPlanAttempt(item,rating);if(!saveStore()){S.learningPlans=previous;item.planRecorded=false;return;}persistPractice();renderQuestion('preserve');toast(rating==='again'?'已记录，忘记的题会再次安排':'已记录，下一次复习已调整');}
function pairedOriginal(q,field,pool){
 const bank=window.QBANK_BANKS?.find(b=>b.id===q.bankId);
 if(!bank||bank.version!==BANK_RUNTIME?.bankFor(q)?.version)return null;
 const pair=bank[field]?.find(numbers=>numbers.includes(q.sourceQuestionId));
 return pair?pool.find(other=>other.bankId===q.bankId&&other.sourceQuestionId===pair.find(n=>n!==q.sourceQuestionId)):null;
}
function conflictComparison(q){
 const other=pairedOriginal(q,'conflictPairs',BANK_Q);
 if(!other||other.analysis?.status!=='needs_source')return '';
 const originals=[q,other].map(row=>`<p><b>原题 #${esc(row.sourceQuestionId)}</b>　${esc(row.stem)}<br>原表参考答案　${esc(row.answers.join('、'))}</p>`).join('');
 return `<details class="source-note"><summary>对照两道原题 · #${esc(q.sourceQuestionId)} / #${esc(other.sourceQuestionId)}</summary>${originals}</details>`;
}
function checkStudy(){if(session?.planId){flushExamTimer();if(planLimitReached())return;}let item=session.items[current];if(item.renderType!=='fill'&&!objectiveReady(item.q)){item.showExplanation=true;renderQuestion('preserve');return toast('本题缺少有效原答案，暂时无法判分，请反馈题目问题')}if(item.checked||item.attemptRecorded)return toast('本题本轮已记录');if(!hasAnsweredValue(item.answer)){toast(item.renderType==='fill'?'请先填写答案':'先选一个答案');return}flushExamTimer();session._activeSince=null;item.correct=answerCorrect(item,item.answer);item.blankResults=gradeItem(item,item.answer)?.blankResults||null;item.checked=true;updateLearning(item,item.correct,!!item.assisted);item.showExplanation=true;renderQuestion('preserve',true);if(session.items.length>100)queuePracticeSave();else if(!persistPractice())saveStore();exposeSubmittedFeedback()}
function viewPracticeAnswer(){
 if(isActiveExam())return;
 const item=session.items[current];
 if(item.checked||item.showExplanation){$('.explanation')?.scrollIntoView({block:'start'});return}
 if(item.renderType==='fill')showExplanation();else showAnswer();
}
function showExplanation(){if(isActiveExam())return;let item=session.items[current];if(item.showExplanation)return exposeSubmittedFeedback();item.showExplanation=true;if(!item.checked)item.assisted=true;queuePracticeSave();renderQuestion('preserve',true);exposeSubmittedFeedback()}
function showAnswer(){if(isActiveExam())return;let item=session.items[current];item.assisted=!!item.assisted||!item.checked;item.revealed=true;item.reciteRevealed=true;item.optionsRevealed=true;item.showExplanation=true;if(item.renderType==='fill'&&!item.checked&&session.kind!=='fillStudy'){let spec=itemGradeSpec(item);item.answer=spec?spec.blanks.map(b=>b.canonical):itemAnswers(item).join('、')}queuePracticeSave();renderQuestion('preserve',true);exposeSubmittedFeedback()}

function setConfidence(v){let item=session?.items[current];if(!item||item.checked||item.showExplanation||item.assisted||!['sure','hesitant','guess'].includes(v))return;item.confidence=v;item.confidencePhase='before';if(isActiveExam())saveSession(false);else saveStore();renderQuestion('preserve',true)}

function sourceLinks(q){const seen=new Set(),refs=[...(q.sourceReferences||[]),...(objectiveAnalysis(q)?.references||[])].filter(r=>/^https:\/\/[^\s]+$/.test(r.url)&&!seen.has(r.url)&&seen.add(r.url));return refs.length?`<details class="research-sources"><summary>资料依据与支持范围（${refs.length}项）</summary>${refs.map(r=>`<p><a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.title)}</a><small>${esc(r.date||'未标日期')}${r.support?' · '+esc(r.support):''}</small></p>`).join('')}</details>`:''}
function comparisonSet(values){
 return values.map(value=>value.normalize('NFKC').replace(/\s+/g,'')).sort();
}
function sameComparisonSet(a,b){
 const left=comparisonSet(a),right=comparisonSet(b);
 return left.length===right.length&&left.every((value,i)=>value===right[i]);
}
function relatedQuestion(bankId,sourceId){
 if(!Number.isInteger(sourceId)||sourceId<1||sourceId>999999)return;
 const id=window.BANK_CORE?window.BANK_CORE.id(bankId,sourceId):sourceId;
 const q=questionIndex.get(id);
 if(q&&(q.bankId||'hos_2026')===bankId)return q;
}
function comparisonLabel(q){return [q.bankName,q.originalLabel||'原题 '+(q.sourceQuestionId||q.id)].filter(Boolean).join(' · ')}
function comparisonAnswer(q){
 const pending=sourceAnswerNeedsReview(q);
 return `<p class="comparison-answer"><span>${pending?'按原题判分 · 待核验':'原题答案'}</span> <strong>${esc(q.answers.map(displayText).join('、'))}</strong></p>`;
}
function renderRelatedQuestions(q,fromPaper=false){
 if(!q||q.archivedEdition||isActiveExam())return '';
 const bank=q.bankId||'hos_2026',sourceId=q.sourceQuestionId||q.id;
 const rows=new Map();
 function rowFor(bankId,id){
  if(bankId===bank&&id===sourceId)return;
  const other=relatedQuestion(bankId,id);
  if(!other)return;
  // Compiled IDs encode the bank and original question number.
  if(!rows.has(other.id))rows.set(other.id,{other,notes:new Set(),reasons:new Set(),rank:2});
  return rows.get(other.id);
 }
 for(const link of window.FORMING_COMPARISONS?.lookup(bank,sourceId)||[]){
  const row=rowFor(link.bankId,link.questionId);if(!row)continue;
  row.notes.add(link.note);
  row.shared=q.type!=='judge'&&row.other.type!=='judge'&&sameComparisonSet(q.options,row.other.options);
  row.different=!sameComparisonSet(q.answers,row.other.answers);
  row.rank=row.shared&&row.different?0:1;
 }
 for(const connection of objectiveAnalysis(q)?.connections||[]){
  const row=rowFor(bank,connection.questionId);
  if(row&&connection.reason)row.reasons.add(connection.reason);
 }
 if(!rows.size)return '';
 const ordered=[...rows.values()].sort((a,b)=>a.rank-b.rank);
 let sharedOptions='';
 if(ordered.some(row=>row.shared)){
  const showKey=ordered.some(row=>row.shared&&row.different);
  const currentKey=showKey?`<span class="comparison-current-key"><b>本题${objectiveNeedsReview(q)?'原题参考答案':'原题答案'}</b>　${esc(q.answers.map(displayText).join('、'))}</span>`:'';
  sharedOptions=`<p class="comparison-options"><b>共同选项</b>　${esc(q.options.map(displayText).join(' ／ '))}${currentKey}</p>`;
 }
 const reasons=new Map();
 for(const row of ordered)for(const reason of row.reasons){
  if(!reasons.has(reason))reasons.set(reason,{rows:[],id:`relation-${q.id}-${reasons.size}`});
  reasons.get(reason).rows.push(row);
 }
 const sharedReasons=[...reasons].filter(([,group])=>group.rows.length>1).map(([reason,group])=>{
  const numbers=group.rows.map(({other})=>other.sourceQuestionId||other.id).join('、');
  return `<p class="comparison-reason" id="${group.id}"><b>原题 ${numbers} 的关联理由</b>　${esc(reason)}</p>`;
 }).join('');
 const items=ordered.map(({other,notes,reasons:rowReasons,shared,different})=>{
  const linked=[...rowReasons].filter(r=>reasons.get(r).rows.length>1).map(r=>reasons.get(r).id);
  const own=[...rowReasons].filter(r=>reasons.get(r).rows.length===1);
  const pattern=shared?(different?'选项相同，答案不同':'选项和答案相同'):'';
  return `<li class="comparison-related" data-bank-id="${esc(other.bankId||bank)}" data-question-id="${other.sourceQuestionId||other.id}"${linked.length?` aria-describedby="${linked.join(' ')}"`:''}>
   <button type="button" class="comparison-open" onclick="openComparisonQuestion(this)"><span class="comparison-label">${esc(comparisonLabel(other))}${pattern?` <span class="comparison-pattern">· ${pattern}</span>`:''}</span><span class="comparison-stem">${esc(displayText(other.stem))}</span></button>
   ${comparisonAnswer(other)}${[...notes].map(note=>`<p class="comparison-note"><b>区分要点</b>　${esc(note)}</p>`).join('')}${own.map(reason=>`<p class="comparison-reason"><b>关联理由</b>　${esc(reason)}</p>`).join('')}</li>`;
 }).join('');
 return `<details class="forming-comparisons" data-source-id="${q.id}"><summary>易混与关联题 · ${rows.size} 题</summary>
  ${fromPaper?'<p class="comparison-caption">关联题取自当前题库。</p>':''}${sharedOptions}${sharedReasons}<ul>${items}</ul></details>`;
}
function openComparisonQuestion(button){
 if(isActiveExam())return;
 const li=button.closest('.comparison-related'),panel=button.closest('.forming-comparisons');
 if(!li||!panel)return;
 const q=relatedQuestion(li.dataset.bankId,Number(li.dataset.questionId)),source=questionIndex.get(Number(panel.dataset.sourceId));
 if(!q||!source)return;
 if(source.bankId===q.bankId&&(!BANK_RUNTIME||BANK_RUNTIME.isVisible(q)))return reviewOne(q.id,button);
 const dialog=document.createElement('dialog');dialog.id='comparisonReviewDialog';dialog.className='feedback-dialog';
 dialog.setAttribute('aria-labelledby','comparisonReviewTitle');
 const why=objectiveAnalysis(q)?.why||q.explanation||'';
 dialog.innerHTML=`<form method="dialog"><div class="comparison-dialog-head"><h2 id="comparisonReviewTitle">${esc(comparisonLabel(q))}</h2><button class="btn small" autofocus>关闭</button></div></form>
  <p class="comparison-stem">${esc(displayText(q.stem))}</p>${q.options.length?`<ol type="A">${q.options.map(o=>`<li>${esc(displayText(o))}</li>`).join('')}</ol>`:''}
  ${comparisonAnswer(q)}${why?`<p><b>原题解析</b>　${esc(why)}</p>`:''}`;
 document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();button.focus({preventScroll:true})},{once:true});
 dialog.showModal();
}
function restoreComparisonPanel(frame){
 if(!frame.comparison)return;
 const panel=$(`.forming-comparisons[data-source-id="${frame.comparison.source}"]`);
 if(!panel)return;
 panel.open=true;
 panel.querySelector(`[data-bank-id="${frame.comparison.bank}"][data-question-id="${frame.comparison.target}"] .comparison-open`)?.focus({preventScroll:true});
}

function blankProgress(items){let results=items.filter(x=>x.renderType==='fill'&&(x.q.type==='fill'||x.q.bankId==='sinotruk_culture_2025_official')).map(x=>gradeItem(x,x.answer)).filter(Boolean);if(!results.length)return '';let total=results.reduce((n,r)=>n+r.totalBlanks,0),right=results.reduce((n,r)=>n+r.correctBlanks,0);return `<div class="notice"><b>企业文化逐空成绩：${right}/${total}空 · ${Math.round(right/total*100)}%</b><p>每空1分，多空题保留部分分；上方分数为整题全对率，错题本按整题是否全对记录。</p></div>`}
function explanationReason(title,reason,shownReason){
 if(!reason||reason===shownReason)return '';
 return `<h3>${esc(title)}</h3><div class="analysis-block">${esc(reason)}</div>`;
}
function optionAnalysis(opts,pending,item){
 const order=item&&item.renderType!=='fill'?(item.optionOrder||item.q.options):[];
 const picked=new Set(item?.checked&&order.length?[].concat(item.answer||[]):[]);
 const entries=opts.map(x=>{
  const i=order.indexOf(x.text),selected=picked.has(x.text);
  const focus=picked.size&&i>=0&&selected!==x.ok;
  const label=pending?(x.ok?'原题标注：选中':'原题标注：未选'):(x.ok?'本题应选':'本题不选');
  const mark=focus?(pending?(selected?'你选了':'你未选'):(selected?'误选':'漏选')):'';
  const letter=i>=0?String.fromCharCode(65+i)+' · ':'';
  return {index:i,rank:focus?(selected?0:1):2,
   html:`<li class="${pending?'source-uncertain':x.ok?'should-select':'should-skip'}"><b>${mark?`<em>${mark}</em>`:''}${letter}${esc(x.text)}</b><small>${label}</small><span>${esc(x.reason)}</span></li>`};
 });
 return entries.sort((a,b)=>a.rank-b.rank||a.index-b.index).map(e=>e.html).join('');
}
function renderStructuredExplanation(q,ex,correct,hideAnswer,shownReason,topicInTags,item){const a=ex.analysis,pending=a.status!=='ready',judge=q.type==='judge';return `<div class="explanation structured-explanation">${pending?conflictComparison(q):''}${hideAnswer?'':`<div class="answer-box"><b>${pending?'原题资料对照':correct===true?'✓ 回答正确':correct===false?'✗ 回答错误':'题目解析'}</b><div>${pending?'原题参考答案':'正确答案'}：${esc(ex.answers.join('；'))}</div></div>`}${!topicInTags&&a.topic?`<h3>考点</h3><div class="analysis-block">${esc(a.topic)}</div>`:''}${explanationReason(judge?(q.answers[0]==='对'?'为什么对':'错在哪里'):'选择依据',a.why,shownReason)}${judge&&ex.correction&&ex.correction!==a.why?`<h3>${pending?'原题改写建议':'正确表述'}</h3><div class="analysis-block correction-block">${esc(ex.correction)}</div>`:''}${!judge?`<h3>逐项辨析</h3><ul class="option-analysis analysis-block">${optionAnalysis(ex.opts,pending,item)}</ul>`:''}${renderRelatedQuestions(q)}${sourceLinks(q)}${a.sourceKind==='official_document'?`<details class="source-note"><summary>正式题库来源与口径</summary><p>来源：${esc(a.sourceDocument)} · ${esc(q.originalLabel)} · 原文段落P${q.sourceParagraphs[0]}起。解析核对于${esc(a.reviewedAt)}。历史数量、相对时间和会议事项按所供2025题库口径理解。</p></details>`:''}${a.sourceKind==='original_bank'?`<details class="source-note"><summary>解析依据与适用范围</summary><p>依据：原题第${esc((a.sourcePages||[]).join('、'))}页及题库答案；解析整理于${esc(a.reviewedAt)}。厂内制度与参数仅按原题口径，现行版本未另获确认。${q.sourceNote?esc(q.sourceNote):''}</p></details>`:''}</div>`}
function renderExplanation(q,ex,correct,hideAnswer=false,{shownReason='',topicInTags=false,item=null}={}){
 if(q.archivedEdition){
  const current=ALL_Q.find(row=>row.id===q.id);
  return `<div class="explanation">${hideAnswer?'':`<p>本场旧题答案：${esc(q.answers.join('、'))}</p>`}<h3>新版${typeName(current.type)} · ${esc(current.analysis.topic)}</h3><p>${esc(current.stem)}</p><p>新版参考答案：${esc(current.answers.join('、'))}</p>${shownReason.includes(current.analysis.why)?'':`<p>${esc(current.analysis.why)}</p>`}</div>`;
 }
 if(ex.analysis)return renderStructuredExplanation(q,ex,correct,hideAnswer,shownReason,topicInTags,item);let isJudge=q.type==='judge'&&ex.renderType!=='fill',reasonTitle=ex.renderType==='fill'?'为什么这样填':isJudge?(q.answers[0]==='错'?'为什么判错':'为什么判对'):'为什么这样选';return `<div class="explanation">${hideAnswer?'':`<div class="answer-box"><b>${correct===true?'✓ 回答正确':correct===false?'✗ 回答错误':'题目解析'}</b><div>正确答案：${esc(ex.answers.join('；'))}</div></div>`}${explanationReason(reasonTitle,ex.summary,shownReason)}${ex.correction?`<h3>错在哪里，应该怎样改</h3><div class="analysis-block correction-block">${esc(ex.correction)}</div>`:''}${!isJudge&&ex.renderType!=='fill'?`<h3>每个选项为什么选或不选</h3><div class="analysis-block"><ul class="option-analysis">${ex.opts.map(x=>`<li class="${x.ok?'should-select':'should-skip'}"><b>${x.ok?'应选':'不选'} · ${esc(x.text)}</b><span>${esc(x.reason)}</span></li>`).join('')}</ul></div>`:''}${ex.know.map(k=>`<h3>${esc(k.title)} · 知识补充</h3><div class="analysis-block">${esc(k.text)}</div>`).join('')}${ex.memory&&!/先独立作答|先.*核对答案/.test(ex.memory)?`<h3>记忆建议</h3><div class="analysis-block">${esc(ex.memory)}</div>`:''}${renderRelatedQuestions(q)}${sourceLinks(q)}<div class="source-note">解析用于说明判断依据；公司内部制度、数值和具体作业要求以原题及现场最新版标准为准。${q.sourceNote?' '+esc(q.sourceNote):''}</div></div>`}
function desktopPageTurnMarkup(){return `<nav class="desktop-page-turns" aria-label="页边翻题"><button class="page-turn previous" aria-label="左侧翻到上一题" onclick="desktopPageTurn(-1)" ${current===0?'disabled':''}><span aria-hidden="true">‹</span>上一题</button><button class="page-turn next" aria-label="右侧翻到下一题" onclick="desktopPageTurn(1)" ${current===session.items.length-1?'disabled':''}><span aria-hidden="true">›</span>下一题</button></nav>`}
function desktopPageTurn(direction){if(view!=='question'||!session||![-1,1].includes(direction)||document.querySelector('dialog[open],.modal:not(.hidden)')||document.body.classList.contains('sheet-open'))return;const target=current+direction;if(target>=0&&target<session.items.length)switchQuestion(target)}
function prevQ(){if(current>0)switchQuestion(current-1)}
function nextQ(){let item=session?.items?.[current];if(current<session.items.length-1){switchQuestion(current+1);return}if(session.kind==='exam'){submitExam()}else{renderPracticeComplete()}}
function sheetCollapsed(){try{return localStorage.getItem('sr_answer_sheet_folded')==='1'}catch{return false}}
function toggleDesktopSheet(force){
 const layout=$('.study-layout'),button=$('.desktop-sheet-toggle');if(!layout||!button)return;
 const hide=force===undefined?!layout.classList.contains('sheet-collapsed'):force;
 layout.classList.toggle('sheet-collapsed',hide);button.setAttribute('aria-expanded',String(!hide));button.textContent=hide?'展开答题卡':'向右收起答题卡';
 try{localStorage.setItem('sr_answer_sheet_folded',hide?'1':'0')}catch{}
}
function toggleAnswerPanel(open){
 const panel=$('#answerPanel'),backdrop=$('.sheet-backdrop');if(!panel)return;
 const compact=window.matchMedia('(max-width:600px)').matches,show=compact&&open;
 panel.classList.toggle('open',show);backdrop?.classList.toggle('open',show);document.body.classList.toggle('sheet-open',show);
 if(show){panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-label','题号索引');panel.querySelector('.answer-panel-close')?.focus?.({preventScroll:true});requestAnimationFrame(()=>{const sheet=panel.querySelector('.answer-sheet');if(!sheet)return;if(session?.sheetPositionSaved)sheet.scrollTop=session.sheetScrollTop||0;else locateCurrentSheetQuestion();});}
 else{panel.removeAttribute?.('role');panel.removeAttribute?.('aria-modal');panel.removeAttribute?.('aria-label');if(compact)document.querySelector('.quick-nav .index-btn')?.focus?.({preventScroll:true});else if(open){toggleDesktopSheet(false);locateCurrentSheetQuestion();panel.classList.add('index-flash');setTimeout(()=>panel.classList.remove('index-flash'),700);}}
}
function jumpQ(i){toggleAnswerPanel(false);switchQuestion(i)}
function hasAnsweredValue(answer){return Array.isArray(answer)?answer.some(x=>typeof x==='string'&&x.trim().length>0):typeof answer==='string'&&answer.trim().length>0}
function isQuestionComplete(item){let spec=itemGradeSpec(item);return spec?Array.isArray(item.answer)&&item.answer.length===spec.blanks.length&&item.answer.every(x=>typeof x==='string'&&x.trim()):hasAnsweredValue(item?.answer)}
// Mean and slow thresholds use answered questions with finite, positive elapsed time only.
// Overall session elapsed time remains owned by the existing foreground/pause timer.
function analyzeQuestionTimes(rows=[]){let valid=[],totalActiveTime=0;for(const row of rows){let ms=num(row.q?row.timeMs:row.ms,0,86400000),answered=row.q?hasAnsweredValue(row.answer):row.responseStatus==='attempted'||row.answered!==false;totalActiveTime+=ms;if(answered&&ms>0)valid.push({id:row.q?.id||row.id,type:row.q?typeName(row.renderType):row.type,ms})}let avgMs=valid.length?Math.round(valid.reduce((sum,x)=>sum+x.ms,0)/valid.length):0,highIds=valid.filter(x=>x.ms>=30000&&x.ms>avgMs*1.5).map(x=>x.id),groups={};for(const x of valid){let g=groups[x.type]||(groups[x.type]={total:0,count:0});g.total+=x.ms;g.count++}return {activeAnsweredCount:valid.length,totalActiveTime,avgMs,highIds,highCount:highIds.length,typeTimes:Object.fromEntries(Object.entries(groups).map(([t,g])=>[t,Math.round(g.total/g.count)]))}}
function historyTimeAnalysis(rec){return rec.questionTimes?.length?analyzeQuestionTimes(rec.questionTimes):{avgMs:num(rec.avgMs,0),highIds:validIdList(rec.highIds),highCount:num(rec.highCount,0),typeTimes:rec.typeTimes||{}}}
function answeredCount(){return session.items.filter(x=>isQuestionComplete(x)).length}
function saveSession(flush=true){if(!isActiveExam())return;cancelQueuedExamSave();try{if(flush)flushExamTimer();S.lastSession={appVersion:APP_VERSION,schemaVersion:SESSION_SCHEMA_VERSION,bankSchemaVersion:BANK_SCHEMA_VERSION,kind:'exam',mode:session.mode,...(session.collectionKind?{collectionKind:session.collectionKind}:{}),questionType:session.questionType||'',title:session.title,strict:!!session.strict,fillLevel:session.fillLevel||'standard',current,presentationSnapshots:session.items.map(capturePresentation),userAnswers:session.items.map(x=>x.answer),ids:session.items.map(x=>x.q.id),answers:session.items.map(x=>hasAnsweredValue(x.answer)?x.answer:null),answerMeta:session.items.map(x=>({visited:!!x.visited,confidencePhase:x.confidencePhase||'legacy',assisted:!!x.assisted,revealed:!!x.revealed,confidence:x.confidence||'',attemptRecorded:!!x.attemptRecorded,checked:!!x.checked,correct:typeof x.correct==='boolean'?x.correct:null,lowConfidenceContribution:!!x.lowConfidenceContribution})),renderTypes:session.items.map(x=>x.renderType),fillLevels:session.items.map(x=>x.fillLevel||'standard'),fillVariantKeys:session.items.map(x=>x.fillVariantKey||''),optionOrders:session.items.map(x=>x.optionOrder||x.q.options),timeMs:session.items.map(x=>Math.round(x.timeMs||0)),totalActiveMs:Math.round(session.totalActiveMs||0),started:session.started||Date.now(),rotationRecorded:!!session.rotationRecorded,paperId:session.paperId||makePaperId()};rememberActivity('exam',S.lastSession);if(!saveStore())return false;forgetExamChoice(session.paperId);window.LOCAL_MODE?.saved('progress');return true}catch(e){window.LOCAL_MODE?.storageError(e,'生成考试恢复点');return false}}
function resumeLastSession(){let snap=sanitizeLastSession(S.lastSession);if(!snap){S.lastSession=null;saveStore();renderHome();return toast('上次考试数据已损坏或版本不兼容，已安全清除')}const recovered=recoverExamChoice(snap);let byId=new Map(BANK_Q.map(q=>[q.id,q]));session={kind:'exam',mode:snap.mode,collectionKind:snap.collectionKind,questionType:snap.questionType||'',title:snap.title,strict:snap.strict,fillLevel:snap.fillLevel,started:snap.started,finished:false,rotationRecorded:snap.rotationRecorded,paperId:snap.paperId,items:snap.ids.map((id,i)=>({q:questionForSavedEdition(byId.get(id),snap.presentationSnapshots[i],snap.renderTypes[i],snap.optionOrders[i]),presentationSnapshot:snap.presentationSnapshots[i],renderType:snap.renderTypes[i],fillLevel:snap.fillLevels[i],fillVariantKey:snap.fillVariantKeys[i],answer:snap.answers[i],optionOrder:snap.optionOrders[i],checked:snap.answerMeta[i].checked,correct:snap.answerMeta[i].correct,showExplanation:false,visited:!!snap.answerMeta[i].visited,confidencePhase:snap.answerMeta[i].confidencePhase,assisted:!!snap.answerMeta[i].assisted,revealed:!!snap.answerMeta[i].revealed,attemptRecorded:snap.answerMeta[i].attemptRecorded,confidence:snap.answerMeta[i].confidence,lowConfidenceContribution:snap.answerMeta[i].lowConfidenceContribution,timeMs:snap.timeMs[i]||0})),totalActiveMs:snap.totalActiveMs};current=snap.current;session._activeIndex=current;session._activeSince=document.hidden?null:performance.now();startTimerTicker();renderQuestion();if(recovered)queueSaveSession();toast('已恢复上次考试，关闭期间未计时')}
let pendingDiscardPaperId=null;
function discardLastSession(){if(!S.lastSession)return toast('当前没有未完成考试');pendingDiscardPaperId=S.lastSession.paperId;let dialog=$('#discardConfirm');if(dialog?.showModal){dialog.showModal();return}if(confirm('确定放弃这场未完成的考试吗？当前作答进度将不会作为完成考试保存。'))confirmDiscardSession();else cancelDiscardSession()}

function migrateQuickEntries(){
try{
if(localStorage.getItem(QUICK_ENTRY_MIGRATION_KEY)||S.settings.quickEntryMigration===QUICK_ENTRY_MIGRATION_KEY){localStorage.setItem(QUICK_ENTRY_MIGRATION_KEY,'1');return}
S.settings.homeShortcuts=[...DEFAULT_SHORTCUTS];S.settings.quickEntryCustomized=false;S.settings.quickEntryMigration=QUICK_ENTRY_MIGRATION_KEY;
if(BANK_RUNTIME)BANK_RUNTIME.persistStore(S);else localStorage.setItem(STORE_KEY,packStore(S));localStorage.setItem(QUICK_ENTRY_MIGRATION_KEY,'1');
}catch(e){DATA_WARNINGS.push('快捷入口迁移无法保存，请允许本站使用本地存储；本次学习数据不会被清空。')}
}
function cancelDiscardSession(){let dialog=$('#discardConfirm');dialog?.close?.();pendingDiscardPaperId=null}
function confirmDiscardSession(){
let target=pendingDiscardPaperId;cancelDiscardSession();if(!S.lastSession||S.lastSession.paperId!==target){toast('恢复记录已变化，请重新确认');return}
let oldSnapshot=S.lastSession,oldSession=session,oldCurrent=current;
if(session?.paperId===target){stopTimerTicker();session=null;current=0}
if(saveDebounceTimer){clearTimeout(saveDebounceTimer);saveDebounceTimer=null}
let oldRecent=S.recentSessions;forgetActivity(target);S.lastSession=null;if(!saveStore()){S.recentSessions=oldRecent;S.lastSession=oldSnapshot;session=oldSession;current=oldCurrent;if(isTimedSession()){resumeExamTimer();startTimerTicker()}return}document.body.classList.remove('sheet-open');$('#submitConfirm')?.close?.();renderHome();toast('已放弃未完成考试，历史记录保留');
}

function toggleFav(id){
 const index=S.favorites.indexOf(id),adding=index<0;
 if(adding)S.favorites.push(id);else S.favorites.splice(index,1);
 if(!saveStore(true)){
  if(adding)S.favorites.pop();else S.favorites.splice(index,0,id);
  return;
 }
 const button=$('[data-favorite-for="'+id+'"]');
 if(button?.classList&&button.setAttribute){
  button.classList.toggle('good',adding);
  button.setAttribute('aria-pressed',String(adding));
  button.textContent=adding?'★ 取消收藏':'☆ 收藏至错题本';
 }
 toast(adding?'已收藏至错题本':'已取消收藏');
}
function setMastery(id,v){if(session?.planId){flushExamTimer();if(planLimitReached())return;}if(!VALID_IDS.has(Number(id))||!['','mastered','fuzzy','new'].includes(v))return;const previous=S.mastery[id],previousPlans=S.learningPlans,item=session?.items?.[current],wasRecorded=item?.planRecorded;if(v)S.mastery[id]=v;else delete S.mastery[id];if(session?.planId&&item?.q.id===Number(id)&&!item.planRecorded&&v&&(item.checked||item.showExplanation||item.reciteRevealed)){S.learningPlans={...S.learningPlans};recordPlanAttempt(item,v==='mastered'?'assisted':'again')}if(!saveStore(true)){S.learningPlans=previousPlans;if(item)item.planRecorded=wasRecorded;if(previous)S.mastery[id]=previous;else delete S.mastery[id];return}if(session?.masteryPool&&session.kind!=='exam'&&session.masteryScope==='unmastered')setStudyScope(session.masteryScope);else if(view==='question'&&session)renderQuestion('preserve',true);toast('掌握状态已更新')}

function submitExam(confirmed=false){if(!isActiveExam()||session.pendingSubmission&&!confirmed)return;if(session.items.some(i=>i.renderType!=='fill'&&!objectiveReady(i.q))){saveSession();return toast('本卷含缺失有效答案的题目，已保留作答，请反馈题目问题')}let unansweredItems=session.items.map((x,i)=>({x,i})).filter(z=>!isQuestionComplete(z.x)),unanswered=unansweredItems.length;if(unanswered&&session.strict){switchQuestion(unansweredItems[0].i);saveSession(false);toast(`还有 ${unanswered} 题尚未答完整，已跳到第一道未答题`);return}if(unanswered&&!confirmed){let dialog=$('#submitConfirm');if(dialog?.showModal){pauseExamTimer();session.pendingSubmission=true;$('#submitConfirmText').textContent=`当前还有 ${unanswered} 道题尚未答完整，确定交卷吗？整题空白按零分计入考试，可在本场复盘中查看；部分作答仍按实际结果判分。`;dialog.showModal();return}if(!confirm(`当前还有 ${unanswered} 道题尚未答完整，确定交卷吗？取消可继续答题；确认后未答题按错误计分。`))return}cancelQueuedExamSave();flushExamTimer();session._activeSince=null;session.finished=true;stopTimerTicker();document.body.classList.remove('sheet-open');if(!session.rotationRecorded){recordExamRotation(session.items);session.rotationRecorded=true}let c=0;for(const item of session.items){if(!hasAnsweredValue(item.answer))item.answer=null;let spec=itemGradeSpec(item);if(spec){let result=gradeItem(item,item.answer);item.blankResults=result.blankResults;item.correct=result.wholeCorrect}else item.correct=hasAnsweredValue(item.answer)&&answerCorrect(item,item.answer);item.checked=true;if(hasAnsweredValue(item.answer))updateLearning(item,item.correct,!!item.assisted);else S.pendingPractice[item.q.id]={status:item.visited?'seen-unanswered':'unreached',time:Date.now()};if(item.correct)c++}let score=Math.round(c/session.items.length*100),timing=analyzeQuestionTimes(session.items),total=num(session.totalActiveMs,0,86400000)||timing.totalActiveTime,avg=timing.avgMs,high=session.items.filter(x=>timing.highIds.includes(x.q.id));let rec={learningPolicyVersion:2,examScope:BANK_RUNTIME?.scopeBankIds()||['hos_2026'],paperNotes:session.items.map(snapshotPaperNote),bankIds:BANK_RUNTIME?BANK_RUNTIME.bankIdsFor(session.items.map(x=>x.q.id)):[],time:Date.now(),mode:session.title,examMode:session.mode||'',questionType:session.questionType||'',fillLevel:session.fillLevel||'standard',count:session.items.length,correct:c,score,durationMs:Math.round(total),avgMs:Math.round(avg),highCount:high.length,highIds:high.map(x=>x.q.id),typeTimes:timing.typeTimes,questionTimes:session.items.map(x=>({id:x.q.id,type:typeName(x.renderType),ms:Math.round(x.timeMs||0),wrongCredit:!!x.wrongCredit,correct:!!x.correct,answered:isQuestionComplete(x),responseStatus:responseStatus(x),confidencePhase:x.confidencePhase||'legacy',assisted:!!x.assistedResult,confidence:x.confidence||''})),paperId:session.paperId||makePaperId(),presentationSnapshots:session.items.map(capturePresentation),userAnswers:session.items.map(x=>x.answer),blankResults:session.items.map(x=>x.blankResults||null),ids:session.items.map(x=>x.q.id),renderTypes:session.items.map(x=>x.renderType),fillLevels:session.items.map(x=>x.fillLevel||'standard'),fillVariantKeys:session.items.map(x=>x.fillVariantKey||''),optionOrders:session.items.map(x=>x.optionOrder||x.q.options)};let ag=S.aggregateStats||(S.aggregateStats=emptyAggregate());ag.totalExams++;ag.highestScore=Math.max(ag.highestScore||0,score);ag.recentScores=[...(ag.recentScores||[]),score].slice(-20);paperMilestones(session.items);S.history.unshift(rec);S.history=window.EXAM_HISTORY_CORE?.retain(S.history)||S.history.slice(0,50);forgetActivity(session.paperId);S.lastSession=null;session.resultTime=rec.time;if(saveStore(true))forgetExamChoice(session.paperId);renderResult(c,score);
 const submitted=session;
 setTimeout(()=>{if(view==='result'&&session===submitted)showExamEgg(score)},80);
}
function sprintResultSummary(items){if(session.mode!=='sprint')return '';let frequent=items.filter(x=>(S.wrong[x.q.id]?.wrongTotal||0)>=2),slow=items.filter(x=>(x.timeMs||0)>=30000),risk=items.filter(x=>!x.correct||slow.includes(x)||['hesitant','guess'].includes(x.confidence)||(S.learning[x.q.id]?.due||0)<=Date.now()&&(S.learning[x.q.id]?.due||0)>0),improved=items.filter(x=>x.correct&&(S.wrong[x.q.id]?.independentCorrectStreak||0)>=1&&!slow.includes(x));let ids=a=>a.slice(0,8).map(x=>`${BANK_RUNTIME?esc(BANK_RUNTIME.label(x.q)):'#'+x.q.id}`).join('、')||'无';return `<section class="panel pad sprint-summary"><h2>冲刺结论</h2><p><b>本轮冲刺后仍有 ${risk.length} 道高风险题，建议优先复习。</b></p><div class="dashboard-grid"><div><span>高频错题</span><strong>${ids(frequent)}</strong></div><div><span>高耗时题</span><strong>${ids(slow)}</strong></div><div><span>仍需重点复习</span><strong>${ids(risk)}</strong></div><div><span>已明显改善</span><strong>${ids(improved)}</strong></div></div></section>`}
function dualCraftEarned(items){
 if(session?.mode!=='real'||items.length!==50||items.some(i=>!formingBank(i.q.bankId)||i.assisted||!isQuestionComplete(i)))return false;
 const groups=new Map();
 for(const item of items){const key=item.q.bankId,row=groups.get(key)||{n:0,right:0};row.n++;if(item.correct)row.right++;groups.set(key,row)}
 return groups.size===2&&[...groups.values()].every(g=>g.n>=10&&g.right/g.n>=.9);
}
function previousComparablePaper(){
 const current=S.history?.[0];if(!current?.ids?.length)return null;
 const scope=h=>(BANK_RUNTIME?.bankIdsFor(h.ids)||[]).sort().join('|');
 const types=h=>[...(h.renderTypes||[])].sort().join('|');
 const banks=scope(current),mix=types(current);
 return S.history.slice(1).find(h=>h?.ids?.length===current.ids.length&&h.examMode===current.examMode&&scope(h)===banks&&types(h)===mix&&examCompletion(h).complete)||null;
}
function solvedFormingPair(items){
 const comparisons=window.FORMING_COMPARISONS;
 if(!comparisons)return false;
 const solved=new Set();
 for(const item of items){
  if(!item?.q||item.q.archivedEdition||!item.correct||item.assisted||item.confidence==='guess')continue;
  const {bankId,sourceQuestionId}=item.q,links=comparisons.lookup(bankId,sourceQuestionId);
  if(!links.length)continue;
  if(links.some(link=>solved.has(link.bankId+'/'+link.questionId)))return true;
  solved.add(bankId+'/'+sourceQuestionId);
 }
 return false;
}
function showExamEgg(score){if(!session?.items?.length||session.items.some(x=>!isQuestionComplete(x)))return;let id=scoreEggId(score),prev=previousComparablePaper(),delta=prev&&Number.isFinite(prev.score)?score-prev.score:null,data=`本次 ${score} 分${delta==null?'':`，较上次同类完整试卷${delta>=0?'+':''}${delta}分`}`,items=session?.items||[],half=Math.floor(items.length/2),first=items.slice(0,half),last=items.slice(half),rate=a=>a.length?a.filter(x=>x.correct).length/a.length:0,avg=analyzeQuestionTimes(items).avgMs,correct=items.length?items.filter(x=>x.correct).length/items.length:0;if(items.length>=10&&avg>0&&avg<3000&&correct<.5){id='rapidGuess';data=`平均每题 ${formatQTime(avg)}，正确率 ${Math.round(correct*100)}%`}else if(first.length>=5&&rate(last)-rate(first)>=.3)id='comeback';else if(prev&&(delta>=10||(prev.score<90&&score>=90)))id='improved';let extras=consolidateEggCandidates(session?._eggCandidates||[]);if(!S.settings.eggMuted&&!S.easterEggs.discovered.includes('keenPair')&&solvedFormingPair(items))extras.unshift('keenPair');if(dualCraftEarned(items)&&!S.easterEggs.discovered.includes('dualCraft'))extras.unshift('dualCraft');let title=session?._eggTitleCandidate||eligibleTitle();closeEasterEgg();showEasterEgg(id,data,true,extras,title)}
function renderResult(c,score){view='result';let wrong=session.items.filter(x=>!x.correct),actualWrong=wrong.filter(x=>hasAnsweredValue(x.answer)),empty=wrong.filter(x=>!hasAnsweredValue(x.answer)),timing=analyzeQuestionTimes(session.items),total=num(session.totalActiveMs,0,86400000)||timing.totalActiveTime,avg=timing.avgMs;let byType={};for(const x of session.items){let t=typeName(x.renderType);byType[t]=byType[t]||[0,0];byType[t][1]++;if(x.correct)byType[t][0]++}let slow=[...session.items].sort((a,b)=>(b.timeMs||0)-(a.timeMs||0)),high=slow.filter(x=>timing.highIds.includes(x.q.id));session.highTimeItems=high;let timingRows=Object.entries(timing.typeTimes).map(([t,ms])=>`<div class="stat"><b>${formatQTime(ms)}</b><span>${t}平均</span></div>`).join('');app(`<div class="result-content"><div class="panel result-hero"><div class="score-ring" style="--pct:${score}%"><b>${score}分</b></div><div><h2 style="margin:0">${empty.length?`还有 ${empty.length} 题未作答`:score>=90?'非常稳':score>=75?'整体不错':score>=60?'及格了，继续补弱项':'建议先刷错题再模拟'}</h2><p class="muted">答错 ${actualWrong.length} · 答对 ${c}/${session.items.length} · 未作答 ${empty.length}</p><div class="result-grid">${Object.entries(byType).map(([t,v])=>`<div class="stat"><b>${v[0]}/${v[1]}</b><span>${t}</span></div>`).join('')}</div></div></div>
${blankProgress(session.items)}${empty.length?`<div class="notice">整题空白仍计零分，但不增加知识性错题或作答次数。<button class="btn small" onclick="startPendingPractice(true)">重练本场未答 ${empty.length} 题</button></div>`:''}<div class="section-title"><div><h2>本场分类复盘</h2><p>答对但没把握，可标记“蒙对”加入错题本。</p></div><div class="review-actions">${sessionBackButton()}<button class="btn" onclick="navHome()">回首页</button> ${examHistoryEntry(session.fromHistory?'all':historyCategory({examMode:session.mode,mode:session.title,questionType:session.questionType}))} ${wrongPaperButton()} <button class="btn primary" onclick="reviewCurrentSession()">回看本次答卷</button></div></div>${renderResultGroups(wrong)}

${sprintResultSummary(session.items)}<details class="result-timing"><summary>用时分析与慢题重练 · ${formatDuration(total)}</summary><div class="section-title"><div><h2>高耗时 / 最慢题</h2><p>以下为已答对但耗时偏长的题目；错题已在上方优先展示</p></div><button class="btn primary" onclick="retrySlowCurrent()" ${high.some(x=>x.correct)?'':'disabled'}>重练高耗时题</button></div><div class="review-list">${slow.filter(x=>x.correct&&(x.timeMs||0)>0).slice(0,10).map((x,i)=>`<div data-result-row="slow-${x.q.id}" class="panel review-item timing-item ${high.includes(x)?'slow-alert':''}"><h4>${i+1}. ${BANK_RUNTIME?esc(BANK_RUNTIME.label(x.q)):'#'+x.q.id} ${esc(itemStem(x))}</h4><p><b>${formatQTime(x.timeMs||0)}</b> · ${typeName(x.renderType)} · ${x.correct?'答对':'答错'} ${high.includes(x)?'· <span class="slow-badge">高耗时</span>':''}</p><button class="btn small" style="margin-top:8px" onclick="reviewCurrentQuestion(${x.q.id},this)">重做这题</button></div>`).join('')||'<div class="panel empty">本场没有已答对且计时有效的题目。</div>'}</div>
<div class="section-title"><div><h2>⏱ 用时分析</h2><p>平均仅统计至少填写部分内容且用时大于0的题；高耗时题至少30秒，且超过该平均用时的1.5倍</p></div></div><section class="dashboard-grid timing-summary"><div class="panel pad"><b>整场有效用时</b><div class="big-time">${formatDuration(total)}</div></div><div class="panel pad"><b>平均每题</b><div class="big-time">${formatQTime(avg)}</div></div><div class="panel pad"><b>高耗时题</b><div class="big-time">${high.length}道</div></div></section><div class="panel pad" style="margin-top:14px"><h3 style="margin-top:0">各题型平均用时</h3><div class="result-grid">${timingRows}</div></div>
<details class="panel pad timing-details"><summary>查看全部 ${session.items.length} 道题的逐题用时</summary><div class="timing-all-list">${session.items.map((x,i)=>`<button data-result-row="time-${x.q.id}" class="timing-row ${!hasAnsweredValue(x.answer)?'unevaluated':x.correct?'ok':'bad'}" onclick="reviewCurrentQuestion(${x.q.id},this)"><span>${i+1}. ${BANK_RUNTIME?esc(BANK_RUNTIME.label(x.q)):'#'+x.q.id} · ${typeName(x.renderType)}</span><b>${formatQTime(x.timeMs||0)}</b><em>${!hasAnsweredValue(x.answer)?'未评估':x.correct?'✓':'✗'}</em></button>`).join('')}</div></details></details></div>`);}
function retryWrongCurrent(){startReviewRecords(sessionReviewGroups(session.items).wrong.map(reviewRecord),'本场错题复盘')}
function retrySlowCurrent(){startReviewRecords(sessionReviewGroups(session.items).high.map(reviewRecord),'高耗时题复盘')}
function snapshotPaperNote(item){
 const a=objectiveAnalysis(item.q),ex=explain(item.q,item.renderType,item.fillLevel,item.fillVariantKey);
 if(item.renderType==='fill'||!a)return {status:itemNeedsReview(item)?'needs_source':'ready',why:item.presentationSnapshot?.why||ex.summary||'',correction:ex.correction||'',reasons:(ex.opts||[]).map(o=>[o.text,o.reason])};
 return {topic:a.topic,why:a.why,correction:a.correction||'',status:a.status,reasons:Object.entries(a.optionReasons||{}),refs:(a.references||[]).map(r=>[r.title,r.url,r.support,r.date])};
}
function cleanPaperNote(n){
 if(!n||typeof n.why!=='string')return null;
 const text=v=>typeof v==='string'?v.slice(0,16000):'';
 return {topic:text(n.topic),why:text(n.why),correction:text(n.correction),...(['ready','needs_source','missing'].includes(n.status)?{status:n.status}:{}),
 reasons:Array.isArray(n.reasons)?n.reasons.slice(0,128).filter(Array.isArray).map(r=>r.slice(0,2).map(text)):[],
 refs:Array.isArray(n.refs)?n.refs.slice(0,30).filter(Array.isArray).map(r=>r.slice(0,4).map(text)):[]};
}
function snapshotExplanation(item,n){
 const opts=(n.reasons||[]).map(([name,reason])=>`<li><b>${esc(name)}</b><span>${esc(reason)}</span></li>`).join('');
 const refs=(n.refs||[]).filter(r=>/^https:\/\//.test(r[1])).map(r=>`<p><a href="${esc(r[1])}" target="_blank" rel="noopener noreferrer">${esc(r[0])}</a> ${esc(r[3]||'')} · ${esc(r[2]||'')}</p>`).join('');
 const content=`${n.topic?`<h3>考点</h3><p>${esc(n.topic)}</p>`:''}${n.correction?`<h3>${itemNeedsReview(item)?'原题改写建议':'正确表述'}</h3><p>${esc(n.correction)}</p>`:''}${opts?`<h3>逐项辨析</h3><ul class="option-analysis analysis-block">${opts}</ul>`:''}${refs}`;
 return content?`<div class="explanation structured-explanation">${content}</div>`:'';
}
function historyCategory(rec){return window.EXAM_HISTORY_CORE?.category(rec)||rec.examMode||'real'}
function switchHistoryScope(scope){renderHistory(scope,historyOrigin)}
function backToPaperList(){const from=session?.fromHistory;if(view==='gradedPaper')saveReadingPlace();if(from==='history'){session=null;renderHistory(historyDisplayScope,historyOrigin)}else openExamHistory(historyFilter?.mode||'all')}
function paperActions(index){
 return `<button class="btn small" onclick="editPaper(${index})">编辑</button><button class="btn small danger" onclick="deletePaper(${index})">删除</button>`;
}
function refreshPapers(){
 if(view==='history')renderHistory(historyDisplayScope,historyOrigin);
 else openExamHistory(historyFilter?.mode||'all');
}
function editPaper(index){
 const record=S.history[index];if(!record)return;
 let d=$('#editPaperDialog');if(!d){d=document.createElement('dialog');d.id='editPaperDialog';d.className='feedback-dialog';document.body.append(d)}
 d.innerHTML=`<form><h2>编辑考试记录</h2><label>试卷名称<input name="title" maxlength="60" value="${esc(record.displayTitle||record.mode)}"></label><label>复盘备注<textarea name="note" maxlength="500">${esc(record.note||'')}</textarea></label><div class="q-actions"><button type="button" class="btn" onclick="this.closest('dialog').close()">取消</button><button class="btn primary" type="submit">保存</button></div></form>`;
 const form=d.querySelector('form');
 form.onsubmit=e=>{e.preventDefault();if(S.history[index]!==record)return d.close();
  S.history[index]={...record,displayTitle:form.elements.title.value.trim(),note:form.elements.note.value.trim()};
  if(!saveStore()){S.history[index]=record;return}
  d.close();refreshPapers();
 };d.showModal();
}
function deletePaper(index){
 const record=S.history[index];if(!record||!confirm('删除这份试卷和复盘备注？已产生的学习统计和错题记录会保留。'))return;
 S.history.splice(index,1);if(!saveStore()){S.history.splice(index,0,record);return}refreshPapers();
}
function examHistoryEntry(mode='all'){
 return `<button type="button" class="btn history-entry" onclick="openExamHistory('${mode}')">考试历史</button>`;
}
function openExamHistory(mode='all'){
 if(isActiveExam())return;
 enterPage('examHistory',()=>openExamHistory(mode));
 if(view==='gradedPaper')saveReadingPlace();
 if(view!=='examHistory'&&!(session?.fromHistory==='examHistory'&&historyFilter)){
  const scope=(mode==='favorites'||mode==='wrong')?collectionBankIds(mode==='favorites'?'fav':'wrong'):BANK_RUNTIME?.scopeBankIds()||['hos_2026'];
  historyFilter={mode,scope:[...scope].sort().join('|'),from:view};
 }
 session=null;gradedReturn=null;current=0;view='examHistory';
 const f=historyFilter||{mode:'all',scope:''};
 const rows=S.history.map((rec,i)=>({rec,i})).filter(({rec})=>{
  if(f.mode==='all')return true;
  const cat=historyCategory(rec),scope=window.EXAM_HISTORY_CORE?.scope(rec.examScope||rec.bankIds)||'hos_2026';
  return (cat===f.mode||f.mode==='special'&&cat.startsWith('special-'))&&scope===f.scope;
 }).sort((a,b)=>b.rec.time-a.rec.time).slice(0,50);
 app(`<div class="section-title paper-list-heading"><div><h2>考试历史</h2><p>${f.mode==='all'?'全部考试':f.mode==='special'?'当前题库 · 专项测试':'当前题库 · 本类考试'} · 最近 50 场</p></div>${pageBackButton('回首页',true)}</div>
 <div class="history-paper-list">${rows.map(({rec,i})=>`<article class="panel pad"><h3>${esc(rec.displayTitle||rec.mode)} · ${rec.score}分</h3><p>${esc(window.BEIJING_CLOCK?.format(rec.time)||new Date(rec.time).toLocaleString('zh-CN'))} · 答对 ${rec.correct}/${rec.count} 题</p>
 ${rec.note?'<p>'+esc(rec.note)+'</p>':''}<div class="paper-actions">${paperActions(i)} ${canReopenPaper(rec)?`<button class="btn primary" onclick="reopenExamPaper(${i})">继续复盘</button>`:'<p class="muted">旧记录缺少逐题作答，仅保留成绩。</p>'}</div></article>`).join('')||'<p class="panel pad">这里还没有已交卷的考试。</p>'}</div>`);
}
function canReopenPaper(r){return !!(r&&r.reviewEvidence!==false&&!r.paperDamaged&&r.ids?.length&&r.ids.length===r.questionTimes?.length&&r.userAnswers?.length===r.ids.length&&r.questionTimes.every(t=>t.responseStatus!=='legacy'||r.completionEvidence))}
function reopenExamPaper(index){
 if(isActiveExam())return;
 const rec=S.history[index];if(!canReopenPaper(rec))return toast('旧记录缺少完整答卷');
 const timeRows=new Map(rec.questionTimes.map(t=>[t.id,t]));
 const items=historyReviewRecords(rec).map((record,i)=>{
  const item=restoredReviewItem(record);if(!item)return null;
  const t=timeRows.get(item.q.id)||{};
  return {...item,answer:structuredClone(record.userAnswer),correct:!!t.correct,visited:t.responseStatus!=='unreached',checked:true,
   timeMs:t.ms||0,assistedResult:!!t.assisted,confidence:t.confidence||'',confidencePhase:t.confidencePhase||'legacy',blankResults:rec.blankResults?.[i]||null,paperNote:rec.paperNotes?.[i]};
 });
 if(items.some(x=>!x))return toast('本卷涉及的题库尚未加载');
 const from=view;
 session={kind:'exam',mode:rec.examMode,title:rec.mode,items,paperId:rec.paperId,resultTime:rec.time,finished:true,totalActiveMs:rec.durationMs,fromHistory:from==='history'?'history':'examHistory',savedScore:rec.score,legacyPaperNotes:!rec.paperNotes?.some(Boolean)};
 current=0;gradedReturn=null;
 renderGradedPaper(null,true);
}
function readingKey(){return reviewExamKey(session?.paperId,session?.resultTime)}
function readPlaces(){try{return JSON.parse(localStorage.getItem('shenrenliu_exam_reading_v1')||'{}')||{}}catch{return {}}}
function saveReadingPlace(){
 clearTimeout(reviewScrollTimer);reviewScrollTimer=null;
 if(view!=='gradedPaper'||!session?.items.length||!readingKey())return;
 const top=($('.graded-toolbar')?.getBoundingClientRect().bottom||0)+8;
 // Cards are in paper order. A pause near the end of a long paper should
 // measure only a few borders before recording the exact reading position.
 let first=0,last=session.items.length-1;
 while(first<last){
  const mid=Math.floor((first+last)/2),candidate=document.getElementById('graded-'+mid);
  if(!candidate)return;
  if(candidate.getBoundingClientRect().bottom<=top)first=mid+1;
  else last=mid;
 }
 const index=first,card=document.getElementById('graded-'+index);
 if(!card)return;
 const places=readPlaces(),key=readingKey();
 places[key]={index,offset:card.getBoundingClientRect().top,open:$$('.graded-explanation[open]').map(d=>Number(d.dataset.index))};
 places[key].updatedAt=Date.now();
 try{localStorage.setItem('shenrenliu_exam_reading_v1',JSON.stringify(Object.fromEntries(Object.entries(places).sort((a,b)=>(b[1]?.updatedAt||0)-(a[1]?.updatedAt||0)).slice(0,512))))}catch{}
}
function queueReadingPlace(){if(view!=='gradedPaper')return;clearTimeout(reviewScrollTimer);reviewScrollTimer=setTimeout(saveReadingPlace,160)}
function wrongPaperItems(){
 const key=reviewExamKey(session.paperId,session.resultTime);
 return session.items.filter(item=>item.correct?S.wrong[item.q.id]?.guessedPapers?.includes(key):hasAnsweredValue(item.answer));
}
function wrongPaperButton(){
 const available=wrongPaperItems().length>0;
 return `<button type="button" class="btn" data-redo-wrong onclick="redoWrongPaper()" ${available?'':'disabled'}>重做错题</button>`;
}
function redoWrongPaper(){
 if(view==='gradedPaper')saveReadingPlace();
 if(!session?.finished||!['result','gradedPaper'].includes(view))return;
 const items=wrongPaperItems();
 if(!items.length)return toast('本场没有答错或标记蒙对的题目');
 const rec={paperId:makePaperId(),mode:'本场错题',ids:items.map(item=>item.q.id),presentationSnapshots:items.map(capturePresentation)};
 gradedReturn=null;
 startPaperFromRecord(rec,'重做错题');
}
function paperRationale(item){
 if(item.paperNote?.why)return item.paperNote.why;
 const q=item.q, archived=q.archivedEdition&&ALL_Q.find(row=>row.id===q.id);
 if(archived)return '本场保留交卷时的答案。新版解析：'+(objectiveAnalysis(archived)?.why||archived.explanation||'详见完整解析。');
 if(item.renderType!=='fill'&&objectiveAnalysis(q)?.why)return objectiveAnalysis(q).why;
 return item.presentationSnapshot?.why||explain(q,item.renderType,item.fillLevel,item.fillVariantKey).summary;
}
function paperOptions(item){
 const answers=itemAnswers(item);
 const answerLabel=itemNeedsReview(item)?'原题参考答案':'正确答案';
 if(item.renderType==='fill'){
  const mine=Array.isArray(item.answer)?item.answer:[item.answer];
  const rows=item.blankResults||[];
  if(rows.length>1)return `<ol class="graded-blanks">${rows.map((row,i)=>`<li><strong>第 ${i+1} 空 · ${row.correct?'答对':mine[i]?'答错':'未填'}</strong><div>你的答案：${esc(mine[i]||'未填')}</div><div>${answerLabel}：${esc(answers[i]||'')}</div></li>`).join('')}</ol>`;
  return `<p class="graded-answer">你的答案：${esc(answerDisplay(item.answer))}<br>${answerLabel}：${esc(answers.join('；'))}</p>`;
 }
 const order=item.presentationSnapshot?.options||item.optionOrder||item.q.options;
 const mine=Array.isArray(item.answer)?item.answer:[item.answer];
 const letters=values=>order.flatMap((o,i)=>values.includes(o)?[String.fromCharCode(65+i)]:[]).join('、');
 return `<p class="graded-answer">你的答案：${letters(mine)||'未作答'}　${answerLabel}：${letters(answers)}</p>
 <ol class="graded-options">${order.map((o,i)=>{
  const right=answers.includes(o),picked=mine.includes(o);
  return `<li class="${right?'graded-right':picked?'graded-wrong':''}"><b>${String.fromCharCode(65+i)}</b><span>${esc(displayText(o))}</span>${right||picked?`<small>${[picked?'你选了':'',right?keyedOptionLabel(item):''].filter(Boolean).join(' · ')}</small>`:''}</li>`;
 }).join('')}</ol>`;
}
function gradedCard(item,i,key){
 const answered=hasAnsweredValue(item.answer),partial=!item.correct&&item.blankResults?.some(row=>row.correct);
 const label=item.correct?'答对':!answered?(item.visited?'看过未答':'未到达'):partial?'部分正确':'答错';
 // A saved rationale is already displayed below the answer. Offer expansion only for extra material.
 const note=item.paperNote;
 const hasDetails=!note||note.topic||note.correction||note.reasons?.length||note.refs?.some(r=>/^https:\/\//.test(r[1]))||renderRelatedQuestions(item.q,true);
 return `<article class="panel pad graded-card" id="graded-${i}" data-paper-question="${item.q.id}">
 <div class="graded-card-head"><span>第 ${i+1} 题 · ${esc(typeName(item.renderType))}</span><strong class="${item.correct?'good-text':answered?'bad-text':'muted'}">${label}</strong>${item.correct?guessButton(item.q.id,key):''}</div>
 <h3>${esc(itemStem(item))}</h3>${questionAnswerNotice(item)}${paperOptions(item)}
 <div class="graded-reason"><b>答案解析</b><p>${esc(paperRationale(item))}</p></div>
 ${hasDetails?`<details class="graded-explanation" data-index="${i}" ontoggle="if(this.open)loadPaperExplanation(this)"><summary onclick="if(!this.parentElement.open)loadPaperExplanation(this.parentElement)">完整解析</summary><div></div></details>`:''}</article>`;
}
function loadPaperExplanation(detail){
 if(view!=='gradedPaper'||detail.dataset.loaded)return;
 const item=session?.items[Number(detail.dataset.index)];if(!item)return;
 if(item.paperNote){detail.lastElementChild.innerHTML=snapshotExplanation(item,item.paperNote)+renderRelatedQuestions(item.q,true);detail.dataset.loaded='1';return}
 const ex=explain(item.q,item.renderType,item.fillLevel,item.fillVariantKey);
 ex.answers=itemAnswers(item);
 if(item.renderType==='fill'&&item.presentationSnapshot?.why)ex.summary=item.presentationSnapshot.why;
 detail.lastElementChild.innerHTML=renderExplanation(item.q,ex,item.correct,true,{shownReason:paperRationale(item)});
 detail.dataset.loaded='1';
}
let paperJumpTicket=0;
function positionPaperCard(index,offset){
 const card=document.getElementById('graded-'+index);
 if(!card)return;
 const ticket=++paperJumpTicket,render=renderScrollTicket;
 const target=offset??Math.max(76,($('.graded-toolbar')?.offsetHeight||0)+8);
 // Near the destination, estimated off-screen card heights become real heights.
 // Keep the requested question aligned, but never fight new scrolling input.
 const events=['wheel','pointerdown','touchstart','keydown'];
 function cancel(){for(const type of events)window.removeEventListener(type,cancel,true);if(ticket===paperJumpTicket)paperJumpTicket++}
 for(const type of events)window.addEventListener(type,cancel,{capture:true,passive:true});
 function align(remaining){
  if(ticket!==paperJumpTicket||render!==renderScrollTicket||!card.isConnected)return cancel();
  const delta=card.getBoundingClientRect().top-target;
  if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
  if(remaining)requestAnimationFrame(()=>align(remaining-1));
  else cancel();
 }
 if(offset==null)card.scrollIntoView({block:'start',behavior:'instant'});
 align(4);
}
function renderGradedPaper(frame,resume=false){
 if(resume&&!frame)frame=readPlaces()[readingKey()];
 view='gradedPaper';
 const key=reviewExamKey(session.paperId,session.resultTime),total=session.items.length;
 app(`<div class="graded-paper"><div class="section-title"><div><h2>回看本次答卷</h2><p>${esc(session.title)} · 共 ${total} 题</p>${session.legacyPaperNotes?'<p class="muted">旧卷保留原作答，解析采用现有题库内容。</p>':''}</div>${session.fromHistory?'<button class="btn" onclick="backToPaperList()">返回试卷列表</button>':''}</div>
 <div class="graded-toolbar"><button class="btn" onclick="returnFromGradedPaper()">返回成绩</button>${wrongPaperButton()}
 <select class="btn" aria-label="跳到题号" onchange="positionPaperCard(Number(this.value));this.selectedIndex=0"><option value="">跳到题号</option>${session.items.map((_,i)=>`<option value="${i}">第 ${i+1} 题</option>`).join('')}</select></div>
 ${session.items.map((item,i)=>gradedCard(item,i,key)).join('')}</div>`);
 if(frame){
  for(const i of frame.open||[]){const d=$('#graded-'+i+' .graded-explanation');if(d){d.open=true;loadPaperExplanation(d)}}
  const ticket=renderScrollTicket;requestAnimationFrame(()=>{if(ticket!==renderScrollTicket)return;const card=Number.isInteger(frame.index)&&$('#graded-'+frame.index);if(card)positionPaperCard(frame.index,Number(frame.offset)||0);else window.scrollTo({top:frame.y||0,behavior:'instant'})});
 }
}
function reviewCurrentSession(){
 if(view!=='result'||!session?.finished)return;
 gradedReturn=capturePracticeFrame();renderGradedPaper(null,true);
}
function returnFromGradedPaper(){
 if(view!=='gradedPaper'||!session?.finished)return;
 saveReadingPlace();
 const frame=gradedReturn||{kind:'session',session,current,view:'result',y:0};
 gradedReturn=null;restoreResultFrame(frame);
}
function reviewOne(id,relatedButton){let q=questionIndex.get(Number(id));if(!q)return toast('未找到题目');
 let origin=relatedButton?capturePracticeFrame(relatedButton):readCrossBankSearchOrigin()||capturePracticeFrame();
 if(relatedButton)origin.comparison={source:Number(relatedButton.closest('.forming-comparisons').dataset.sourceId),bank:q.bankId||'hos_2026',target:q.sourceQuestionId||q.id};
 if(BANK_RUNTIME&&!BANK_RUNTIME.isVisible(q)){const keepOrigin=['search','favorites'].includes(origin.kind);if(keepOrigin)localStorage.setItem('shenrenliu_search_return_v1',JSON.stringify(origin));return BANK_RUNTIME.applySelection([q.bankId],{studyQuestion:q.sourceQuestionId,...(keepOrigin?{returnSearch:'1'}:{})})}startStudySession(view==='search'?searchResultQuestions():[q],view==='search'?'搜索结果练习':'单题练习');current=Math.max(0,session.items.findIndex(x=>x.q.id===q.id));session.parentFrame=origin;renderQuestion()}

function startPaperFromRecord(rec,title){if(rec?.paperDamaged||!rec?.ids?.length||new Set(rec.ids.map(Number)).size!==rec.ids.length||rec.ids.some(id=>!VALID_IDS.has(Number(id))))return toast('该历史试卷数据损坏，无法重做');let items=historyReviewRecords(rec).map(restoredReviewItem).filter(Boolean);if(items.some(i=>i.renderType!=='fill'&&!objectiveReady(i.q)))return toast('历史记录中有题目缺少有效原答案，可复盘查看，暂时无法重考');session={kind:'exam',mode:'redo',title:title||`重做：${rec.mode||'历史试卷'}`,strict:false,started:Date.now(),finished:false,rotationRecorded:true,paperId:makePaperId(),items};current=0;initExamTimer();saveSession();renderQuestion()}
function redoCurrentPaper(){let rec={mode:session.title,paperId:session.paperId,presentationSnapshots:session.items.map(capturePresentation),userAnswers:session.items.map(x=>x.answer),ids:session.items.map(x=>x.q.id),renderTypes:session.items.map(x=>x.renderType),fillLevels:session.items.map(x=>x.fillLevel||'standard'),fillVariantKeys:session.items.map(x=>x.fillVariantKey||''),optionOrders:session.items.map(x=>[...(x.optionOrder||x.q.options)])};startPaperFromRecord(rec)}
function redoHistoryPaper(i){if(BANK_RUNTIME?.routeHistory(i,'redoHistoryPaper'))return;startPaperFromRecord(S.history?.[i])}

function responseStatus(item){return hasAnsweredValue(item.answer)?'attempted':item.visited?'seen-unanswered':'unreached'}
function startPendingPractice(fromPaper=false,scope='all',n=0){let source=fromPaper&&session?.finished?session:null,empty=source?.items.filter(x=>!hasAnsweredValue(x.answer)),list=source?empty.map(x=>x.q):Q.filter(q=>S.pendingPractice[q.id]);if(!list.length)return toast('当前范围没有待练题');let origin=source?capturePracticeFrame():null;if(n){list=drawBatch(filterMastery(list,scope),n,'blank/'+(source?.paperId||'all'));const ids=new Set(list.map(q=>q.id));if(empty)empty=empty.filter(i=>ids.has(i.q.id))}if(source){startReviewRecords(empty.filter(i=>filterMastery([i.q],scope).length).map(reviewRecord),'本卷待练 · 按原卷顺序');enableStudyScope(scope);}else startStudySession(filterMastery(list,scope),'待练题 · 按原题号',scope);if(origin)session.parentFrame=origin;persistPractice()}
function renderPracticeSetup(order='random'){enterPage('practiceSetup',()=>renderPracticeSetup(order));
 view='practiceSetup';const random=order==='random';
 app(`<div class="section-title"><h2>${random?'乱序背题':'顺序背题'}</h2>${pageBackButton("返回")}</div><div class="panel pad">${countPicker('practiceCount',Q.length,Math.min(20,Q.length))}<p>同一范围出完一轮再开始下一轮。${random?'新一轮重新打乱题目。':'按原题顺序继续。'}</p><button class="btn primary" onclick="choosePracticeCount('${order}')">开始背题</button></div>`)
}
function choosePracticeCount(order){
 const n=selectedCount('practiceCount',Q.length);if(!n)return;
 offerPracticeScope(Q,order==='random'?'乱序背题':'顺序背题',scope=>{
  const pool=filterMastery(Q,scope),random=order==='random';
  startStudySession(drawBatch(pool,n,order+'/'+scope,random),random?'乱序背题':'顺序背题',scope,true);
 });
}
function startPracticeBatch(n,scope='all'){n=Math.floor(Number(n));if(n<1||n>Q.length)return;let pool=filterMastery(Q,scope),count=Math.min(n,pool.length);startStudySession(drawBatch(pool,count,'random/'+scope,true),'乱序背题 · '+count+'题',scope,true)}
function setUnderstanding(v){let item=session?.items[current];if(!item||(!item.checked&&!item.showExplanation&&!item.reciteRevealed)||!['clear','review'].includes(v))return;let l=S.learning[item.q.id]||baseLearning();l.understanding=v;l.understandingAt=Date.now();S.learning[item.q.id]=l;if(saveStore())renderQuestion('preserve',true)}
function blankEnter(event,index){if(event.key!=='Enter'||event.isComposing)return;event.preventDefault();let fields=$$('.ultra-blank input');if(fields[index+1])fields[index+1].focus();else{fields[index]?.blur();toast('填写完成，可提交核对')}}
// Bounded LCS highlights missing, extra and substituted characters. Never changes grading.
function textDifference(actual,expected){let a=Array.from(String(actual||'').normalize('NFKC')).slice(0,300),b=Array.from(String(expected||'').normalize('NFKC')).slice(0,300),dp=Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i][j]=a[i]===b[j]?1+dp[i+1][j+1]:Math.max(dp[i+1][j],dp[i][j+1]);let i=0,j=0,typed='',target='';while(i<a.length||j<b.length){if(i<a.length&&j<b.length&&a[i]===b[j]){typed+=esc(a[i++]);target+=esc(b[j++])}else if(i<a.length&&(j===b.length||dp[i+1][j]>=dp[i][j+1]))typed+='<del>'+esc(a[i++])+'</del>';else target+='<ins>'+esc(b[j++])+'</ins>'}return {typed:typed||'（空白）',target:target||'（空白）'}}
function renderBlankFeedback(item){let rows=item.blankResults||gradeItem(item,item.answer)?.blankResults||[],answers=itemAnswers(item),values=Array.isArray(item.answer)?item.answer:[],n=rows.filter(r=>r.correct).length;return `<div class="blank-feedback"><b>逐空核对 ${n}/${rows.length} 空正确${n&&n<rows.length?' · 已答对的空保留成果，整题须全对':''}</b>${rows.map((r,i)=>{let diff=textDifference(values[i],answers[i]);return `<div class="blank-feedback-row ${r.correct?'ok':'bad'}"><strong>第${i+1}空 ${r.correct?'✓ 正确':'✗ 需改正'}</strong>${r.correct?`<p>${esc(values[i])}</p>`:`<p>填写：${diff.typed}</p><p>标准：${diff.target}</p><small>删除线为多写或写错的字，下划线为缺少或应替换的字；词序按题目空位核对。</small>`}</div>`}).join('')}${n<rows.length?`<button class="btn small" onclick="retryIncorrectBlanks()">只重填错空（辅助练习）</button>`:''}</div>`}
function nextOpenQuestion(id){let list=(window.ULTRA_CANDIDATES||[]).filter(x=>x.autoGrade===false&&x.sourceQuestionIds.some(n=>Q.some(q=>q.id===n))),index=list.findIndex(x=>x.candidateId===id);if(list[index+1])renderOpenQuestion(list[index+1].candidateId);else{renderOpenStudy();toast('本组已到最后一题')}}

function setSearchMode(v){S.settings.searchMode=v==='practice'?'practice':'reference';saveStore();doSearch($('#searchInput').value)}
function clearSearchFilters(){$('#searchType').value='all';$('#searchScope').value='all';doSearch($('#searchInput').value)}
function highlightSearch(text,query){let source=String(text),needle=normalizeSearchText(query).compact;if(!needle)return esc(source);
 // Plain Chinese text already has display offsets that match the search offsets.
 if(!/\s/.test(source)&&source===source.normalize('NFKC').toLowerCase()){
  const pos=source.indexOf(needle);
  if(pos<0)return esc(source);
  return esc(source.slice(0,pos))+'<mark>'+esc(source.slice(pos,pos+needle.length))+'</mark>'+esc(source.slice(pos+needle.length));
 }
 let units=[],map=[];for(let i=0;i<source.length;){let c=String.fromCodePoint(source.codePointAt(i)),norm=c.normalize('NFKC').toLowerCase();for(const n of norm)if(!/\s/.test(n)){units.push(n);map.push([i,i+c.length])}i+=c.length}let hay=units.join(''),at=hay.indexOf(needle);if(at<0)return esc(source);let start=map[at]?.[0],end=map[at+Array.from(needle).length-1]?.[1];return start==null||end==null?esc(source):esc(source.slice(0,start))+'<mark>'+esc(source.slice(start,end))+'</mark>'+esc(source.slice(end))}
function scopedAggregate(history){let byQuestion=S.aggregateStats?.byQuestion||{},rows=Q.map(q=>byQuestion[q.id]).filter(Boolean);return {totalExams:history.length,recentScores:history.slice(0,20).map(x=>x.score),highestScore:history.length?Math.max(...history.map(x=>x.score)):0,totalStudyMs:rows.reduce((n,x)=>n+num(x.totalMs,0),0)}}
function scopedTagStats(){let map={};for(let q of Q){let x=S.aggregateStats?.byQuestion?.[q.id];if(!x)continue;for(let tag of q.tags){let z=map[tag]||(map[tag]={n:0,correct:0,ms:0});z.n+=num(x.attempts,0);z.correct+=num(x.correct,0);z.ms+=num(x.totalMs,0)}}return Object.entries(map).map(([tag,z])=>({...z,tag,wrong:z.n-z.correct,rate:z.n?z.correct/z.n:0,wrongRate:z.n?(z.n-z.correct)/z.n:0})).sort((a,b)=>a.rate-b.rate||b.n-a.n)}
function reviewReasons(q){let out=[],l=S.learning[q.id]||{},w=S.wrong[q.id]||{};if(w.count>0)out.push('当前错题');if(l.due>0&&l.due<=Date.now())out.push('复习到期');if(S.mastery[q.id]==='fuzzy')out.push('标记不熟');if(l.lowConfidenceCorrect>0)out.push('曾犹豫答对');if(!S.seen[q.id])out.push('尚未覆盖');if(!out.length)out.push('补充覆盖或间隔复习');return out}
let sourceZoom=1;
function ensureSourceTools(){let nav=$('#sourceModal .source-nav');if(!nav||$('#sourcePageInput'))return;nav.insertAdjacentHTML('beforeend',`<label>跳至 <input id="sourcePageInput" type="number" min="1" value="${sourcePage}" aria-label="原题页码" onkeydown="if(event.key==='Enter')jumpSourcePage()"></label><button class="btn small" onclick="jumpSourcePage()">前往</button><button class="btn small" aria-label="缩小原图" onclick="zoomSource(-.25)">−</button><button class="btn small" onclick="zoomSource(0)">适合宽度</button><button class="btn small" aria-label="放大原图" onclick="zoomSource(.25)">＋</button>`)}
function jumpSourcePage(){let n=Number($('#sourcePageInput')?.value),max=sourceMeta?.sourcePageCount||111;if(!Number.isInteger(n)||n<1||n>max)return toast('请输入1至'+max+'之间的页码');sourcePage=n;renderSource()}
function zoomSource(delta){sourceZoom=delta===0?1:Math.max(.5,Math.min(3,sourceZoom+delta));applySourceZoom()}
function applySourceZoom(){let img=$('#sourceImage');if(!img)return;img.style.width=sourceZoom*100+'%';img.style.maxWidth='none';img.style.cursor=sourceZoom>1?'zoom-out':'zoom-in';img.onclick=()=>zoomSource(sourceZoom>1?0:1)}

function openReferenceDialog(q){let old=$('#referenceDialog');old?.remove();let d=document.createElement('dialog');d.id='referenceDialog';d.className='feedback-dialog';d.innerHTML=`<h3>#${q.sourceQuestionId||q.id} · 资料出处</h3>${sourceLinks(q)||'<p>未查证资料链接。</p>'}<button class="btn" onclick="document.querySelector('#referenceDialog').close()">关闭</button>`;document.body.append(d);d.showModal()}
function retryIncorrectBlanks(){let origin=capturePracticeFrame(),item=session?.items[current];if(!item?.checked||item.renderType!=='fill'||!itemGradeSpec(item))return;let result=item.blankResults||gradeItem(item,item.answer)?.blankResults||[],old=Array.isArray(item.answer)?item.answer:[];startReviewRecords([reviewRecord(item)],'错空辅助练习 · 原成绩保留');let next=session.items[0];next.answer=result.map((r,i)=>r.correct?old[i]||'':'');next.assisted=true;next.retainedBlanks=result.flatMap((r,i)=>r.correct?[i]:[]);session.parentFrame=origin;renderQuestion();toast('已锁定正确空；补练结束可继续原队列')}
// Feedback is adjacent to the input; full explanations and secondary tools follow it.
function renderImmediateFeedback(item){
 let rows=item.blankResults||[],n=rows.filter(r=>r.correct).length,partial=item.checked&&n>0&&n<rows.length;
 const pending=itemNeedsReview(item),graded=item.checked&&typeof item.correct==='boolean';
 const title=!graded?'答案核对':item.correct?'✓ 回答正确':partial?`部分正确 · ${n}/${rows.length}空，补充需改正的空`:'✗ 回答错误';
 let options=item.optionOrder||item.q.options,answerText=a=>item.renderType==='fill'?esc(a):`${options.includes(a)?String.fromCharCode(65+options.indexOf(a))+' · ':''}${esc(displayText(a))}`;
 return `<section class="immediate-feedback ${!graded?'neutral':partial?'partial':item.correct?'ok':'bad'}" aria-label="答案核对" role="status"><div class="feedback-summary"><div class="feedback-verdict"><b>${title}</b>${item.checked?`<button type="button" class="feedback-jump" onclick="viewPracticeAnswer()">查看答案与解析<span aria-hidden="true"> ↓</span></button>`:''}</div><div class="feedback-answer"><span>${pending?'原题参考答案':'正确答案'}</span><div>${itemAnswers(item).map(a=>`<p>${answerText(a)}</p>`).join('')}</div></div></div>${masteryControl(item.q)}${graded&&!item.correct?`<p class="feedback-mine">你的答案：${esc(answerDisplay(item.answer))}</p>`:item.checked?'':'<small>已查看答案；之后补对记为辅助学习。</small>'}${item.checked&&item.renderType==='fill'&&itemGradeSpec(item)?renderBlankFeedback(item):''}</section>`;
}
function exposeSubmittedFeedback(){
 if(!window.matchMedia('(max-width:600px)').matches)return;
 let owner=session,index=current,ticket=renderScrollTicket;
 requestAnimationFrame(()=>{if(owner!==session||index!==current||ticket!==renderScrollTicket)return;
  let el=$('.immediate-feedback')||$('.fill-study-answer')||$('.open-reference'),r=el?.getBoundingClientRect?.();if(!r)return;
  let top=pageHeaderHeight()+12,bottom=window.visualViewport?.height||window.innerHeight||800;
  if(r.top<top||r.top+Math.min(r.height,180)>bottom-72)window.scrollTo({top:Math.max(0,window.scrollY+r.top-top),behavior:'instant'});
 });
}
let eggNudgeTimer=null,practiceEggHTML='';
function showPracticeEgg(id,data,title){
 let copy=pickEggCopy(id),meta=EGG_CATALOG[id];if(!meta)return false;
 closeEasterEgg();practiceEggHTML=`<div id="eggNudge" class="egg-nudge" role="status"><span>${meta.icon} ${esc(copy.verdict)}${data?` <small>${esc(data)}</small>`:''}</span><button type="button" aria-label="关闭彩蛋提示" onclick="closeEasterEgg()">×</button></div>`;
 let slot=$('#practiceEggSlot');if(slot)slot.innerHTML=practiceEggHTML;
 eggNudgeTimer=setTimeout(()=>{practiceEggHTML='';$('#eggNudge')?.remove()},4500);
 commitShownEggs([id,title?'title':''].filter(Boolean),[copy.key],title);return true;
}

function capturePracticeFrame(trigger){
 if(view==='gradedPaper')saveReadingPlace();
 if(view==='question'&&isTimedSession())pauseExamTimer();
 if(session&&view==='gradedPaper')return {kind:'session',session,current,view,y:window.scrollY,open:$$('.graded-explanation[open]').map(d=>Number(d.dataset.index))};
 if(session&&view==='result'){
  const details=$$('.result-content details'),row=trigger?.closest?.('[data-result-row]');
  return {kind:'session',session,current,view,y:window.scrollY,open:details.flatMap((d,i)=>d.open?[i]:[]),anchor:row?.dataset.resultRow,offset:row?.getBoundingClientRect().top};
 }
 if(session&&['question','practiceComplete'].includes(view))return {kind:'session',session,current,view,y:window.scrollY};
 if(view==='examSetup'&&$('#formingReviewList'))return {kind:'formingSetup',strict:$('#realExamRule')?.value==='strict',expanded:$('#formingReviewList').open,y:window.scrollY};
 if(view==='statusDetail')return {kind:'statusDetail',...overviewPosition,y:window.scrollY};
 if(view==='search')return {kind:'search',page:searchPage,bankIds:BANK_RUNTIME?.scopeBankIds()||[],query:$('#searchInput')?.value||'',type:$('#searchType')?.value||'all',scope:$('#searchScope')?.value||'current',mode:$('#searchMode')?.value||'practice',y:window.scrollY};
 return {kind:view==='masteryMap'?'map':view==='history'?'history':view==='wrongBook'?'wrongBook':view==='favorites'?'favorites':'home',bankIds:BANK_RUNTIME?.scopeBankIds()||[],...(view==='favorites'?{page:favoritePage}:{}),...(view==='masteryMap'?{filter:mapPosition.filter,bank:mapPosition.bank,area:mapPosition.area,page:mapPosition.page}:{}),scope:historyDisplayScope,y:window.scrollY};
}
function restoreResultFrame(frame){
 const correct=session.items.filter(i=>i.correct).length;
   renderResult(correct,session.savedScore??Math.round(correct/session.items.length*100));
   if(Array.isArray(frame.open))$$('.result-content details').forEach((d,i)=>{d.open=frame.open.includes(i)});
   const ticket=renderScrollTicket;
   requestAnimationFrame(()=>{
    if(ticket!==renderScrollTicket)return;
    const row=frame.anchor&&$$('[data-result-row]').find(el=>el.dataset.resultRow===frame.anchor);
    const top=row&&Number.isFinite(frame.offset)?window.scrollY+row.getBoundingClientRect().top-frame.offset:frame.y||0;
    window.scrollTo({top,behavior:'instant'});
   });
}
function returnToPracticeSource(next=false){
 clearPracticeSnapshot();let frame=session?.parentFrame;if(!frame)return navHome(true);closeEasterEgg();stopTimerTicker();
 if(frame.kind==='session'){
  session=frame.session;current=frame.current;
  if(frame.view==='result'){restoreResultFrame(frame);return}
  if(frame.view==='gradedPaper'){renderGradedPaper(frame);restoreComparisonPanel(frame);return}
  if(next&&current<session.items.length-1)current++;
  resumePracticeTimer();renderQuestion(next?'question':'preserve');if(!next)restoreComparisonPanel(frame);persistPractice();
 }else{session=null;current=0;if(['search','history','favorites'].includes(frame.kind)&&BANK_RUNTIME&&frame.bankIds?.length&&frame.bankIds.slice().sort().join('|')!==BANK_RUNTIME.scopeBankIds().slice().sort().join('|')){localStorage.setItem(frame.kind==='history'?'shenrenliu_learning_return_v1':'shenrenliu_search_return_v1',JSON.stringify(frame));return BANK_RUNTIME.applySelection(frame.bankIds,frame.kind==='history'?{restoreLearning:'1'}:{restoreSearch:'1'})}if(frame.kind==='search'){renderSearch();$('#searchInput').value=frame.query;$('#searchType').value=frame.type;$('#searchScope').value=frame.scope;$('#searchMode').value=frame.mode;doSearch(frame.query,frame.page||0)}else if(frame.kind==='formingSetup'){formingExam(false);$('#realExamRule').value=frame.strict?'strict':'normal';if($('#formingReviewList'))$('#formingReviewList').open=!!frame.expanded}else if(frame.kind==='statusDetail')openStatusDetail(frame.key,frame.page);else if(frame.kind==='map')renderMasteryMap(frame.filter,frame.bank,frame.area,frame.page);else if(frame.kind==='history')renderHistory(frame.scope);else if(frame.kind==='wrongBook')renderWrongBook();else if(frame.kind==='favorites')renderFavoriteBook('top',frame.page);else renderHome()}
 if(!next)requestAnimationFrame(()=>window.scrollTo({top:frame.y||0,behavior:'instant'}));
}
function readCrossBankSearchOrigin(){try{let url=new URL(location.href);if(!url.searchParams.has('returnSearch'))return null;url.searchParams.delete('returnSearch');history.replaceState(history.state,'',url.href);return JSON.parse(localStorage.getItem('shenrenliu_search_return_v1')||'null')}catch(e){return null}}
function readCrossBankLearningOrigin(){try{let url=new URL(location.href);if(!url.searchParams.has('returnLearning'))return null;url.searchParams.delete('returnLearning');history.replaceState(history.state,'',url.href);return JSON.parse(localStorage.getItem('shenrenliu_learning_return_v1')||'null')}catch(e){return null}}
function restoreCrossBankSearch(){try{let url=new URL(location.href),search=url.searchParams.has('restoreSearch'),learning=url.searchParams.has('restoreLearning');if(!search&&!learning)return;let frame=JSON.parse(localStorage.getItem(search?'shenrenliu_search_return_v1':'shenrenliu_learning_return_v1')||'null');url.searchParams.delete('restoreSearch');url.searchParams.delete('restoreLearning');history.replaceState(history.state,'',url.href);if(frame&&['search','history','favorites'].includes(frame.kind)){session={parentFrame:frame};returnToPracticeSource()}}catch(e){toast('来源无法恢复，请重新打开学习记录或搜索')}}

function searchResultQuestions(){return searchPageRows.filter(q=>!BANK_RUNTIME||BANK_RUNTIME.isVisible(q))}
function turnSearchPage(step){
 // The result summary starts at the same position on every page. Scroll before
 // replacing the cards so locating it doesn't lay out the entire incoming list.
 $('.search-count')?.scrollIntoView({block:'start',behavior:'instant'});
 doSearch($('#searchInput').value,searchPage+step);
 $('.search-count')?.focus({preventScroll:true});
}
function renderPracticeComplete(){
 if(!session||session.kind==='exam')return;stopTimerTicker();closeEasterEgg();view='practiceComplete';clearPracticeSnapshot();
 let items=session.reviewMode==='original'?(session.presentedItems||session.items):session.items,independent=items.filter(i=>i.checked&&i.correct&&!i.assistedResult&&!i.assisted).length,assisted=items.filter(i=>i.checked&&i.correct&&(i.assistedResult||i.assisted)).length,wrong=items.filter(i=>i.checked&&!i.correct).length,unassessed=items.filter(i=>!i.checked).length,parent=session.parentFrame;
 app(`<div class="panel pad practice-complete"><h2>本轮已完成</h2><p>${esc(session.title)}</p><p>独立答对 <b>${independent}</b> 题 · 辅助后完成 <b>${assisted}</b> 题 · 仍需巩固 <b>${wrong}</b> 题 · 未独立判定 <b>${unassessed}</b> 题</p><p class="muted">看过答案、辅助补对与独立答对分开记录；背诵浏览不自动变成掌握。</p><div class="q-actions">${parent?`<button class="btn primary" onclick="returnToPracticeSource(true)">${parent.kind==='session'&&parent.view!=='result'&&parent.current<parent.session.items.length-1?'继续原队列下一题':'返回来源'}</button><button class="btn" onclick="returnToPracticeSource()">${parent.kind==='session'&&parent.view!=='result'?'回原题':'回到离开处'}</button>`:''}${session.planId&&S.learningPlans[session.planId]?`<button class="btn primary" onclick="STUDY_PLANS.detail('${esc(S.learningPlans[session.planId].id)}')">返回计划，查看下一轮</button>`:''}${sessionBackButton()}<button class="btn" onclick="finishPracticeHome()">回首页</button></div></div>`);
}
function finishPracticeHome(){clearPracticeSnapshot();session=null;navHome(true)}
// Recent activities are separate from navigation: browsing a list cannot replace a paper.
function activityId(kind,snap){return String(kind==='exam'?snap?.paperId:snap?.session?.paperId||'');}
function sanitizeRecentSessions(rows){if(!Array.isArray(rows))return [];let seen=new Set(),counts=new Map();return rows.filter(x=>x&&['exam','practice'].includes(x.kind)&&typeof x.id==='string'&&x.id.length<=80&&x.id&&x.id===activityId(x.kind,x.snapshot)&&!seen.has(x.id)&&seen.add(x.id)&&typeof x.scopeKey==='string'&&/^[a-z0-9_|-]{1,180}$/.test(x.scopeKey)&&Number.isFinite(x.time)&&x.time>=0&&x.snapshot&&typeof x.snapshot==='object'&&(x.kind==='exam'?compatibleSessionSchema(x.snapshot):x.snapshot.version===1)).sort((a,b)=>b.time-a.time).filter(x=>{let count=counts.get(x.scopeKey)||0;counts.set(x.scopeKey,count+1);return count<2}).slice(0,128);}

function rememberActivity(kind,snapshot){const id=activityId(kind,snapshot);if(!id)return;const row={id,kind,scopeKey:BANK_RUNTIME?.ctx?.scopeKey||'hos_2026',time:Date.now(),snapshot:structuredClone(snapshot)};S.recentSessions=sanitizeRecentSessions([row,...(S.recentSessions||[]).filter(x=>x.id!==id)]);S.recentSessionsMigrated=true;}
function forgetActivity(id){if(id)S.recentSessions=(S.recentSessions||[]).filter(x=>x.id!==id);}
function migrateRecentSessions(){if(S.recentSessionsMigrated)return;let p=readPracticeSnapshot();if(S.lastSession&&!S.lastSession.paperId)S.lastSession.paperId=makePaperId();if(p&&!p.session.paperId)p.session.paperId=makePaperId();if(S.lastSession)rememberActivity('exam',S.lastSession);if(p)rememberActivity('practice',{...p,session:encodePracticeSession(p.session)});S.recentSessionsMigrated=true;saveStore();}
function recentActivityInfo(row){
 const exam=row.kind==='exam', session=exam?row.snapshot:row.snapshot.session;
 const total=(exam?session.ids:session.items)?.length||0;
 return {action:exam?'继续上次考试':'继续上次练习',title:currentModeTitle(session.title)||'学习进度',position:`第 ${Number(row.snapshot.current||0)+1}/${total} 题`};
}
function recentSessionsMarkup(rows){
 if(!rows.length)return '';
 return `<dialog id="recentActivityPicker" class="feedback-dialog recent-activities" aria-labelledby="recentActivityTitle">
 <header class="progress-picker-head"><h2 id="recentActivityTitle">最近两次进度</h2><button class="btn small" autofocus onclick="this.closest('dialog').close()">关闭</button></header>${rows.map(row=>{
  const info=recentActivityInfo(row), banks=row.scopeKey.split('|').map(id=>BANK_RUNTIME?.ctx?.metas.get(id)?.name||'HOS题库').join('＋');
  const time=window.BEIJING_CLOCK?.format(row.time)||new Date(row.time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'});
  return `<section class="panel resume-banner" data-activity="${esc(row.id)}"><div><b>${esc(info.title)}</b><span>${info.position} · ${esc(banks)}</span><span>${esc(time)}</span></div>
  <div class="q-actions"><button class="btn primary" onclick="resumeSavedActivity(this.closest('[data-activity]').dataset.activity)">${info.action}</button><button class="btn" onclick="discardSavedActivity(this.closest('[data-activity]').dataset.activity)">放弃此进度</button></div></section>`;
 }).join('')}</dialog>`;
}
function saveCurrentProgress(){return isActiveExam()?saveSession():session&&session.kind!=='exam'&&view!=='practiceComplete'?persistPractice():saveStore()}
function exitWithoutSaving(){
 if(!session||session.finished||!confirm('不保存并回到首页？上次成功保存之后的进度将丢失，已保存的记录会保留。'))return;
 clearTimeout(saveDebounceTimer);saveDebounceTimer=null;
 clearTimeout(practiceSaveTimer);practiceSaveTimer=null;practiceSaveOwner=null;
 cancelQueuedExamSave();stopTimerTicker();
 session=null;current=0;
 try{
  S=hydrateStore(BANK_RUNTIME?BANK_RUNTIME.readStore():JSON.parse(localStorage.getItem(STORE_KEY)||'{}'));
 }catch(e){
  // Storage access itself can be denied. Render the last known durable state
  // and block subsequent writes until the workspace can be read again.
  storeReadError=e;
  S=BANK_RUNTIME?.storage?.envelope?hydrateStore(BANK_RUNTIME.storage.project(BANK_RUNTIME.storage.envelope)):freshDefaultStore();
 }
 window.LOCAL_MODE?.dismissFailure();navHome(true);toast('已回到首页，本次退出未保存');
}
function manageSessionPlan(){
 if(!saveCurrentProgress())return;
 const owner=session,index=current;
 rememberPage('question',()=>{session=owner;current=index;resumePracticeTimer();renderQuestion()});
 window.STUDY_PLANS.open();
}
function pauseAndSave(){if(!session||session.finished)return navHome(true);if(session.kind!=='exam')return pausePractice();pauseExamTimer(false);if(!saveSession(false)){resumeExamTimer();return toast('保存失败，已留在当前考试，请先导出备份')}session=null;stopTimerTicker();navHome(true);toast('考试已保存，可从首页继续，暂停期间不计时');}
function resumeSavedActivity(id){let row=S.recentSessions.find(x=>x.id===id);if(!row)return toast('此进度已变化，请查看最近两次进度');if(BANK_RUNTIME&&row.scopeKey!==BANK_RUNTIME.ctx.scopeKey){if(!prepareRequiredPwaUpdate())return;return BANK_RUNTIME.applySelection(row.scopeKey.split('|'),{resumeActivity:id})}try{if(row.kind==='exam'){const snap=sanitizeLastSession(row.snapshot);if(!snap)throw Error('考试快照不完整');S.lastSession=snap;resumeLastSession();saveSession(false);}else{const p=row.snapshot,restored=decodePracticeSession(p.session);if(!Number.isInteger(p.current)||p.current<0||p.current>=restored.items.length)throw Error('练习位置无效');session=restored;current=p.current;resumePracticeTimer();renderQuestion();persistPractice();toast('已恢复原队列、作答和位置；暂停期间不计时');}}catch(e){toast('暂不能恢复：'+e.message+'。原记录仍保留，请导出备份。');}}
function discardSavedActivity(id,confirmed=false){const row=S.recentSessions.find(x=>x.id===id);if(!row)return;if(!confirmed){let modal=$('#discardActivityConfirm');if(!modal){modal=document.createElement('dialog');modal.id='discardActivityConfirm';modal.className='feedback-dialog';modal.setAttribute('aria-labelledby','discardActivityTitle');modal.innerHTML='<div class="progress-picker-head"><h2 id="discardActivityTitle">放弃这次进度？</h2></div><div class="modal-body"><p>只移除这一次未完成进度，其他进度、学习记录和历史成绩保留。</p><div class="q-actions"><button class="btn" data-discard-cancel>取消，保留进度</button><button class="btn danger" data-discard-confirm>确认放弃</button></div></div>';document.body.append(modal)}const expected=JSON.stringify(row),trigger=document.activeElement,close=()=>{modal.close();if(trigger?.isConnected)trigger.focus()};modal.querySelector('[data-discard-cancel]').onclick=close;modal.querySelector('[data-discard-confirm]').onclick=()=>{const now=S.recentSessions.find(x=>x.id===id);close();if(!now||JSON.stringify(now)!==expected)return toast('进度已变化，请重新确认');discardSavedActivity(id,true)};modal.onclick=e=>{if(e.target===modal)close()};modal.showModal();modal.querySelector('[data-discard-cancel]').focus();return;}const old=S.recentSessions,last=S.lastSession;forgetActivity(id);if(S.lastSession?.paperId===id)S.lastSession=null;if(!saveStore()){S.recentSessions=old;S.lastSession=last;return}if(row.kind==='practice')try{const key='shenrenliu_practice_v1_'+(BANK_RUNTIME?row.scopeKey:'hos'),raw=JSON.parse(localStorage.getItem(key)||'null');if(raw?.session?.paperId===id)localStorage.removeItem(key)}catch(e){}renderHome();}
function restoreRecentRoute(){if(typeof URL!=='function')return;let url=new URL(location.href),id=url.searchParams.get('resumeActivity');if(!id)return;url.searchParams.delete('resumeActivity');history.replaceState(history.state,'',url.href);resumeSavedActivity(id);}

function practiceStorageKey(){return 'shenrenliu_practice_v1_'+(BANK_RUNTIME?.ctx?.scopeKey||'hos')}
function encodePracticeSession(src,depth=0){
 if(!src||depth>4)return null;
 const encoded=new Map();
 const item=i=>{if(!encoded.has(i)){const {q,...fields}=i;encoded.set(i,{...fields,questionId:q.id})}return encoded.get(i)};
 // Active rows are restored from items by question ID. Only filtered-out rows need a second full record.
 const items=src.items.map(item);
 const masteryPool=src.masteryPool?.map(i=>encoded.has(i)
  ?{questionId:i.q.id,renderType:i.renderType,fillLevel:i.fillLevel}
  :item(i));
 let out={...src,items,masteryPool,presentedItems:src.presentedItems?.map(item)};
 delete out._activeSince;delete out._activeIndex;delete out.highTimeItems;
 if(src.parentFrame){out.parentFrame={...src.parentFrame};if(src.parentFrame.session)out.parentFrame.session=encodePracticeSession(src.parentFrame.session,depth+1)}return out;
}
function currentModeTitle(title){
 return String(title||'').replace(/^随机刷题(?=$| ·)/,'乱序背题').replace(/专项模拟/g,'专项测试').replace(/专项背诵/g,'专项背题');
}
function decodePracticeSession(src,depth=0){
 if(!src||depth>4||!['study','fillStudy','exam'].includes(src.kind)||src.kind==='exam'&&!src.finished||!Array.isArray(src.items)||!src.items.length||src.items.length>ALL_Q.length)throw Error('练习快照不完整');
 const byId=new Map(ALL_Q.map(q=>[q.id,q])),allowed=new Set(BANK_Q.map(q=>q.id));
 const item=i=>{let q=questionForSavedEdition(byId.get(i.questionId),i.presentationSnapshot,i.renderType,i.optionOrder);if(!q||!allowed.has(q.id)||!validatePaperItem(q,i.renderType,i.fillLevel||'standard'))throw Error('题目范围已变化');let answer=sanitizeSavedAnswer(q,i.renderType,i.answer,i.fillLevel||'standard'),snapshot=sanitizePresentation(i.presentationSnapshot,q);if(i.presentationSnapshot&&!snapshot)throw Error('题目呈现已变化 #'+(q.sourceQuestionId||q.id));return {...i,q,answer,presentationSnapshot:snapshot}};
 let out={...src,items:src.items.map(item),presentedItems:src.presentedItems?.map(item)};
 out.title=currentModeTitle(out.title);
 if(out.kind==='study'&&/^(乱序背题|顺序背题)(?:$| ·)/.test(out.title))out.reciteMode=true;
 if(out.masteryPool){let active=new Map(out.items.map(i=>[i.q.id,i]));out.masteryPool=out.masteryPool.map(i=>active.get(i.questionId)||item(i))}
 if(out.reviewMode==='presented'&&out.presentedItems)out.presentedItems=out.items;
 if(src.parentFrame){out.parentFrame={...src.parentFrame};if(src.parentFrame.session){out.parentFrame.session=decodePracticeSession(src.parentFrame.session,depth+1);if(!Number.isInteger(src.parentFrame.current)||src.parentFrame.current<0||src.parentFrame.current>=out.parentFrame.session.items.length)throw Error('来源位置无效')}}return out;
}
let practiceSaveTimer=null,practiceSaveOwner=null,practiceSaveStarted=0,practiceSaveError=null;
function queuePracticeSave(){
 if(!session||session.kind==='exam'||view==='practiceComplete')return;
 const now=performance.now();
 if(practiceSaveTimer===null||practiceSaveOwner!==session)practiceSaveStarted=now;
 if(practiceSaveTimer!==null)clearTimeout(practiceSaveTimer);
 const owner=practiceSaveOwner=session;
 // Let a burst of taps finish, but checkpoint even if input never stops.
 const delay=Math.max(0,Math.min(320,1600-(now-practiceSaveStarted)));
 practiceSaveTimer=setTimeout(()=>{
  practiceSaveTimer=null;practiceSaveOwner=null;
  if(owner===session)persistPractice();
 },delay);
}
function persistPractice(){
 if(practiceSaveTimer!==null){clearTimeout(practiceSaveTimer);practiceSaveTimer=null;practiceSaveOwner=null}
 if(!session||session.kind==='exam'||view==='practiceComplete')return false;if(!session.items.length)return saveStore();flushExamTimer();practiceSaveError=null;try{let snap={version:1,time:Date.now(),current,session:encodePracticeSession(session)};let previous=S.recentSessions;rememberActivity('practice',snap);if(!saveStore()){S.recentSessions=previous;return false}if(!BANK_RUNTIME)localStorage.setItem(practiceStorageKey(),JSON.stringify(snap));else{try{let old=JSON.parse(localStorage.getItem(practiceStorageKey())||'null');if(old?.session?.paperId===snap.session.paperId||(S.recentSessions||[]).some(r=>r.id===old?.session?.paperId))localStorage.removeItem(practiceStorageKey())}catch{}}window.LOCAL_MODE?.saved('progress');return true}catch(e){practiceSaveError=e;window.LOCAL_MODE?.storageError(e,'生成练习恢复点');return false}}
function clearPracticeSnapshot(){if(practiceSaveTimer!==null){clearTimeout(practiceSaveTimer);practiceSaveTimer=null;practiceSaveOwner=null}forgetActivity(session?.paperId);saveStore();try{localStorage.removeItem(practiceStorageKey())}catch(e){}}
function readPracticeSnapshot(){try{let old=null;try{old=JSON.parse(localStorage.getItem(practiceStorageKey())||'null')}catch{}let recent=(S.recentSessions||[]).filter(r=>r.kind==='practice'&&r.scopeKey===(BANK_RUNTIME?.ctx?.scopeKey||'hos_2026')).sort((a,b)=>b.time-a.time)[0]?.snapshot;let s=recent&&(!old||recent.time>=old.time)?recent:old;if(s?.version!==1)return null;let restored=decodePracticeSession(s.session);if(!Number.isInteger(s.current)||s.current<0||s.current>=restored.items.length)return null;return {...s,session:restored}}catch(e){return null}}
function practiceResumeBanner(){let p=readPracticeSnapshot();return p?`<div class="panel resume-banner"><div><b>继续上次练习：${esc(p.session.title)}</b><span>第 ${p.current+1}/${p.session.items.length} 题 · 当前所选题库 · 本机保存</span></div><button class="btn primary" onclick="resumePractice()">继续上次练习</button></div>`:''}
function pausePractice(){if(!persistPractice()){window.LOCAL_MODE?.showFailure?.();return toast('这次进度尚未保存，已留在当前题目。请使用保存提示中的重试或导出备份')}session=null;stopTimerTicker();navHome(true);toast('练习已保存在本机，可从首页继续')}
function resumePracticeTimer(){if(!isTimedSession())return;resumeExamTimer();startTimerTicker()}
function resumePractice(){let p=readPracticeSnapshot();if(!p)return toast('当前没有可恢复的练习');session=p.session;current=p.current;resumePracticeTimer();renderQuestion();toast('已恢复题目、顺序与作答；关闭期间未计时')}
let historyDisplayScope='current';
function examCompletion(rec){
 let n=rec.ids?.length||rec.count||0,rows=rec.questionTimes||[],known=rec.completionEvidence!==false&&rows.length===n&&n>0,full=known&&rows.every(r=>r.answered===true);
 let filled=known?rows.filter(r=>r.responseStatus==='attempted'||r.answered).length:0;
 return {complete:full,label:!known?'旧记录 · 完成情况不明':full?`完整卷 · ${n}/${n}题答完整`:`未完成 · 有效作答${filled}/${n}题 · 完成率${Math.round(rows.filter(r=>r.answered).length/n*100)}%${rec.learningPolicyVersion===2?'':' · 旧口径'}`};
}
function reviewExamKey(paperId,time){
 return Number.isFinite(time)&&time>0?String(paperId||'exam')+'@'+time:null;
}
function guessButton(id,key){
 if(!key)return '';
 const marked=S.wrong[id]?.guessedPapers?.includes(key);
 return `<button type="button" class="btn small guessed-answer" data-guess="${id}" onclick="markGuessedAnswer(${id})" ${marked?'disabled':''}>${marked?'已标记蒙对':'这是蒙对的，加入错题本'}</button>`;
}
function markGuessedAnswer(id){
 const paperView=view==='result'||view==='gradedPaper';
 const item=paperView?session?.items.find(x=>x.q.id===id):session?.items[current];
 if(!item||item.q.id!==id)return;
 const record=paperView?reviewRecord(item):item.reviewSource;
 if(!record?.isCorrect||!record.examKey||!hasAnsweredValue(record.userAnswer))return;
 const old=S.wrong[id];
 if(old?.guessedPapers?.includes(record.examKey))return;
 S.wrong[id]={wrongTotal:0,wrongStreak:0,lastWrong:0,lastCorrect:0,assistedCorrect:0,...old,count:Math.max(1,(old?.count||0)+(record.wrongCredit?1:0)),corrected:false,independentCorrectStreak:0,
  recentResult:'guessedCorrect',updatedAt:Date.now(),guessedPapers:[...(old?.guessedPapers||[]),record.examKey],
  lastPresentation:record.presentationSnapshot,lastUserAnswer:structuredClone(record.userAnswer)};
 if(!saveStore()){if(old)S.wrong[id]=old;else delete S.wrong[id];return}
 for(const b of $$(`[data-guess="${id}"]`)){b.textContent='已标记蒙对';b.disabled=true}
 if(paperView)for(const b of $$('[data-redo-wrong]'))b.disabled=false;
 toast('已加入错题本，本场成绩保留');
}
function renderResultGroups(wrong){
 const groups=[
  ['答错',wrong.filter(x=>hasAnsweredValue(x.answer))],
  ['答对',session.items.filter(x=>x.correct)],
  ['未作答',wrong.filter(x=>!hasAnsweredValue(x.answer))]
 ];
 const key=reviewExamKey(session.paperId,session.resultTime);
 return groups.map(([name,items])=>`<details class="panel pad result-group"><summary>${name} · ${items.length}题</summary><div class="review-list">${items.map(x=>
  `<div class="review-item" data-result-row="group-${x.q.id}"><h4>${BANK_RUNTIME?esc(BANK_RUNTIME.label(x.q)):'#'+x.q.id} ${esc(itemStem(x))}</h4>
  <p>${hasAnsweredValue(x.answer)?'你的答案：'+esc(answerDisplay(x.answer)):'未作答 · 学习能力尚未评估'}</p>
  <details><summary>${itemNeedsReview(x)?'查看原题参考答案（待核验）':'查看正确答案'}</summary><p>${esc(itemAnswers(x).join('；'))}</p>${hasAnsweredValue(x.answer)&&x.blankResults?`<p>${x.blankResults.map(z=>`第${z.index}空${z.correct?'✓ 正确':'需改正'}`).join(' · ')}</p>`:''}</details>
  <div class="result-item-actions"><button class="btn small" onclick="reviewCurrentQuestion(${x.q.id},this)">${hasAnsweredValue(x.answer)?'重练这题':'开始练习'}</button>${x.correct?guessButton(x.q.id,key):''}</div></div>`).join('')||'<p>本组没有题目。</p>'}</div></details>`).join('');
}
// Legacy cleanup is deliberately conservative: zero time alone is never evidence.
function legacyCleanupCandidates(){
 let refs=new Map();for(const h of S.history||[]){if(h.learningPolicyVersion===2||h.paperDamaged||!h.ids?.length||h.userAnswers?.length!==h.ids.length||h.questionTimes?.length!==h.ids.length)continue;
  h.ids.forEach((id,i)=>{let t=h.questionTimes.find(t=>t.id===id);if(!Q.some(q=>q.id===id)||hasAnsweredValue(h.userAnswers[i])||!t||t.answered!==false||t.correct||t.ms!==0)return;let rows=refs.get(id)||[];rows.push({h,t});refs.set(id,rows)})}
 return [...refs].filter(([id,rows])=>{let n=rows.length,l=S.learning[id],w=S.wrong[id],a=S.aggregateStats?.byQuestion?.[id];return l&&w&&a&&l.attempts===n&&l.correct===0&&l.wrong===n&&l.totalMs===0&&l.timedAttempts===0&&w.wrongTotal===n&&w.count>0&&w.lastUserAnswer===null&&w.lastPresentation&&a.attempts===n&&a.correct===0&&a.wrong===n&&a.totalMs===0}).map(([id,rows])=>({id,rows}));
}
function legacyHistoryPanel(){let n=(S.history||[]).filter(h=>h.learningPolicyVersion!==2).length;return n?`<div class="panel pad legacy-policy"><b>历史规则说明</b><p>2026-10-21起，整题空白转为待练，不再增加知识错题。此前 ${n} 场旧口径记录及原分数保留；未能确定为空白的记录不自动扣减。</p><button class="btn small" onclick="previewLegacyCleanup()">检查有明确空白证据的旧记录</button><button class="btn small" onclick="undoLegacyCleanup()">撤销最近一次整理</button></div>`:''}
function cleanupKey(){return practiceStorageKey()+'_legacy_undo'}
function previewLegacyCleanup(){let rows=legacyCleanupCandidates(),old=$('#legacyCleanupDialog');old?.remove();let d=document.createElement('dialog');d.id='legacyCleanupDialog';d.className='feedback-dialog';d.innerHTML=`<h3>历史空白记录整理预览</h3><p>找到 ${rows.length} 道可确认仅由旧版空白形成的错题。只整理证据完全一致的记录，原卷分数不变。</p><p>${rows.map(r=>esc(BANK_RUNTIME?BANK_RUNTIME.label(ALL_Q.find(q=>q.id===r.id)):'#'+r.id)).join('、')||'其余记录证据不足或已有后续作答，保留为旧口径。'}</p><p>整理后转入待练，并同步移除这些空白产生的作答、错误和薄弱统计。撤销仅在整理后没有新增学习记录时可用，避免覆盖后续学习。</p><div class="q-actions"><button class="btn primary" onclick="applyLegacyCleanup()" ${rows.length?'':'disabled'}>确认转为待练</button><button class="btn" onclick="document.querySelector('#legacyCleanupDialog').close()">取消</button></div>`;document.body.append(d);d.showModal()}
function applyLegacyCleanup(){
 let candidates=legacyCleanupCandidates();if(!candidates.length)return toast('没有满足严格证据条件的记录');let before=packStore(S),ag=S.aggregateStats,subtract=(o,key,n)=>{if(o)o[key]=Math.max(0,num(o[key],0)-n)};
 try{localStorage.setItem(cleanupKey(),JSON.stringify({before,after:''}))}catch(e){return toast('无法保存撤销记录，本次未修改')}
 for(const {id,rows} of candidates){let n=rows.length,q=ALL_Q.find(q=>q.id===id),l=S.learning[id],w=S.wrong[id];for(const key of ['attempts','wrong'])subtract(l,key,n);l.streak=0;l.due=0;w.count=0;w.wrongTotal=0;w.wrongStreak=0;w.corrected=false;S.pendingPractice[id]={status:'unreached',time:Date.now()};delete S.difficultyProgress[id];subtract(ag,'totalAnswers',n);for(const key of ['attempts','wrong'])subtract(ag.byQuestion[id],key,n);for(const tag of q.tags||[])subtract(ag.byTag[tag],'attempts',n);for(const {h,t} of rows){subtract(ag.byType[t.type],'attempts',1);subtract(ag.weeks[new Date(h.time).toISOString().slice(0,10)],'attempts',1)}}
 if(!saveStore()){S=hydrateStore(JSON.parse(before));return toast('整理保存失败，已恢复原记录')}
 try{localStorage.setItem(cleanupKey(),JSON.stringify({before,after:packStore(S)}))}catch(e){S=hydrateStore(JSON.parse(before));saveStore();return toast('无法保存撤销凭据，已恢复整理前记录')}$('#legacyCleanupDialog')?.close();renderHistory(historyDisplayScope);toast(`已将 ${candidates.length} 道历史空白错题转为待练，原成绩保留`);
}
function cleanupSignature(value){const sort=v=>Array.isArray(v)?v.map(sort):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;return JSON.stringify(sort(hydrateStore(JSON.parse(value))))}
function undoLegacyCleanup(){let rec;try{rec=JSON.parse(localStorage.getItem(cleanupKey())||'null')}catch(e){}if(!rec?.after)return toast('没有可撤销的整理');if(cleanupSignature(packStore(S))!==cleanupSignature(rec.after))return toast('整理后记录已有变化，为保护新学习数据，不覆盖恢复；整理前备份仍保留在本机');let currentStore=S;S=hydrateStore(JSON.parse(rec.before));if(!saveStore()){S=currentStore;return toast('恢复保存失败，当前记录保留')}localStorage.removeItem(cleanupKey());renderHistory(historyDisplayScope);toast('已撤销历史空白记录整理')}

function topicMeta(){const selected=BANK_RUNTIME?.ctx?.selected;return selected?.length===1?BANK_RUNTIME.ctx.metas.get(selected[0]):null}
function sanitizeContentTopics(value){let out={};if(value&&typeof value==='object'&&!Array.isArray(value))for(const [bank,group] of Object.entries(value)){const meta=BANK_RUNTIME?.ctx?.metas.get(bank);if(meta?.contentGroups?.some(g=>g.id===group))out[bank]=group;}return out}
function contentTopicId(){const m=topicMeta(),id=m&&S.settings.contentTopics?.[m.id];return m?.contentGroups?.some(g=>g.id===id)?id:'all'}
function contentTopicName(){return topicMeta()?.contentGroups?.find(g=>g.id===contentTopicId())?.name||'全部内容'}
function applyContentTopic(){const id=contentTopicId();Q=id==='all'?BANK_Q:BANK_Q.filter(q=>q.contentGroup===id)}
function contentTopicTitle(title,list){return contentTopicId()!=='all'&&list?.length&&list.every(q=>q.contentGroup===contentTopicId())?title+' · '+contentTopicName():title}
function selectContentTopic(id){
 if(view!=='home')return;const m=topicMeta();
 if(id!=='all'&&!m?.contentGroups?.some(g=>g.id===id))return;
 const previous=S.settings.contentTopics||{};
 if(m){S.settings.contentTopics={...previous,[m.id]:id};if(id==='all')delete S.settings.contentTopics[m.id];if(!saveStore()){S.settings.contentTopics=previous;return;}}
 $('#contentTopicDialog')?.close();applyContentTopic();renderHome();$('.home-topic-trigger')?.focus({preventScroll:true});toast('当前练习范围：'+contentTopicName()+' · '+Q.length+'题');
}
function openContentTopicPicker(){
 if(view!=='home')return;let d=$('#contentTopicDialog');if(!d){d=document.createElement('dialog');d.id='contentTopicDialog';d.className='bank-dialog content-topic-dialog';d.setAttribute('aria-labelledby','contentTopicTitle');d.addEventListener('close',()=>$('.home-topic-trigger')?.focus({preventScroll:true}));document.body.appendChild(d)}
 const m=topicMeta(),id=contentTopicId(),groups=m?.contentGroups||[];
 d.innerHTML=`<h2 id="contentTopicTitle">选择练习内容</h2><p class="content-topic-bank">${esc(BANK_RUNTIME?BANK_RUNTIME.exportBankSummary():'HOS 应知应会')}</p><div class="content-topic-options" role="group" aria-label="内容练习范围">${[{id:'all',name:'全部内容'},...groups].map(g=>{const count=g.id==='all'?BANK_Q.length:BANK_Q.filter(q=>q.contentGroup===g.id).length;return `<button type="button" class="btn ${id===g.id?'primary':''}" aria-pressed="${id===g.id}" data-content-topic="${g.id}" onclick="selectContentTopic('${g.id}')">${esc(g.name)} · ${count}题</button>`}).join('')}</div><p class="content-topic-description">${groups.length?'新练习和模拟使用所选内容；旧进度保留原题目。':!m?'当前为多题库混合范围，使用全部内容。':'当前题库使用全部内容。'}</p><div class="q-actions"><button class="btn" onclick="document.querySelector('#contentTopicDialog').close()">关闭</button></div>`;
 if(!d.open)d.showModal();
}
function restoreContentTopicRoute(){if(typeof URL!=='function'||view!=='home')return;const u=new URL(location.href);if(u.searchParams.get('chooseContent')!=='1')return;u.searchParams.delete('chooseContent');history.replaceState(history.state,'',u.href);openContentTopicPicker()}

function formingBank(id){return (window.QBANK_PRIVATE?.active&&window.QBANK_PRIVATE.isBank(id))||window.QBANK_BANKS?.some(m=>m.id===id&&m.examProfile==='forming50')}
function usesFormingPaper(){return !!BANK_RUNTIME?.ctx?.selected?.some(formingBank)}
function usesOriginalPaper(){
 return Q.some(q=>q.type!=='fill')&&!!BANK_RUNTIME?.ctx?.selected.some(id=>!allowsDerivedFill(id));
}
function onlyFormingBanks(){return usesFormingPaper()&&BANK_RUNTIME.ctx.selected.every(formingBank)}
function formingExamName(){return topicMeta()?topicMeta().name+'模拟考试':'混合题库模拟考试'}
function formingPaperPlan(){
 const fixed=usesFormingPaper()&&!Q.some(q=>q.type==='fill'),targets=onlyFormingBanks()?{single:30,judge:10,multiple:10}:{single:30,multiple:7,judge:13};
 const groups=new Map();
 const rows=(fixed?Object.keys(targets):SPECIAL_TYPES).map(type=>{
   const pool=Q.filter(q=>{
     if(q.type!==type||type!=='fill'&&!objectiveReady(q))return false;
     const key=duplicateKey(q.id);
     if(!groups.has(key))groups.set(key,type);
     return groups.get(key)===type;
   });
   const capacity=new Set(pool.map(q=>duplicateKey(q.id))).size;
   return {type,pool,weight:fixed?targets[type]:capacity,capacity,count:!fixed&&capacity?1:0};
 }).filter(row=>fixed||row.capacity);
 const total=Math.min(50,rows.reduce((sum,row)=>sum+row.capacity,0));
 const weight=rows.reduce((sum,row)=>sum+row.weight,0);
 // Repeated largest deficit gives largest-remainder quotas, capped by distinct ready items.
 for(let i=rows.reduce((n,row)=>n+row.count,0);i<total;i++){
   let best=null;
   for(const row of rows)if(row.count<row.capacity&&(!best||total*(row.weight-best.weight)>weight*(row.count-best.count)))best=row;
   best.count++;
 }
 return {rows,total,fixed};
}
function formingExam(start){
 const {rows,total,fixed}=formingPaperPlan(),title=contentTopicTitle(formingExamName(),Q);
 if(!start){
   enterPage('realSetup',()=>formingExam(false));view='examSetup';
   const cards=rows.map(r=>`<div class="panel pad"><b>${typeName(r.type)}</b><div style="font-size:30px;font-weight:800">${r.count}</div></div>`).join('');
   const pending=Q.filter(q=>q.type!=='fill'&&objectiveNeedsReview(q));
   const review=pending.length?`<details id="formingReviewList"><summary>查看待核验题（${pending.length}）</summary><div class="q-actions">${pending.map(q=>`<button class="btn small" onclick="reviewOne(${q.id})">${esc(q.bankName)} #${q.sourceQuestionId}</button>`).join('')}</div></details>`:'';
   app(`<div class="panel exam-setup"><div class="section-title"><div><h2>${esc(title)}</h2>${examHistoryEntry('real')}<p>${esc(BANK_RUNTIME.exportBankSummary())} · ${total}题 · 百分制</p></div>${pageBackButton("返回")}</div><div class="dashboard-grid">${cards}</div><p>${fixed?(onlyFormingBanks()?'全库50题卷含30道单选、10道判断、10道多选。':'混合50题卷含30道单选、7道多选、13道判断。')+'范围内题量不足时按可用题调整。':'按各题型的可用原题数量分配，最多50题。'}同卷避开重复题组，多选题需全部选对才得分。</p>${review}<div class="field"><label for="realExamRule">考试规则</label><select id="realExamRule"><option value="normal">普通模式（未答可交卷）</option><option value="strict">严格模式（必须全部作答）</option></select></div><div class="q-actions"><button class="btn primary" ${total?'':'disabled'} onclick="beginRealExam()">开始模拟</button></div></div>`);
   return;
 }
 if(!total)return toast('当前范围暂无可判分题目');
 const blocked=new Set(),picked=[];
 for(const row of rows){
   if(!row.count)continue;
   const batch=coveragePick(row.pool,row.count,blocked);
   if(batch.length!==row.count)return toast('去重后的可用题量不足，请扩大考试范围');
   for(const q of batch){picked.push(q);blocked.add(q.id)}
 }
 const paperId=makePaperId(),items=applyOptionOrders(buildItems(picked),paperId);
 items.forEach(capturePresentation);
 session={kind:'exam',mode:'real',fillLevel:'standard',strict:$('#realExamRule')?.value==='strict',items,started:Date.now(),title,finished:false,rotationRecorded:false,paperId};
 current=0;view='question';initExamTimer();saveSession();renderQuestion();
}
function isOfficialCultureScope(){return !!(BANK_RUNTIME&&Q.length&&Q.every(q=>q.bankId==='sinotruk_culture_2025_official'))}
function beginOfficialCultureExam(){
 if(contentTopicId()!=='all')return renderSpecialSetup('exam');
 let fills=coveragePick(Q.filter(q=>isFillEligible(q,'enhanced')),10),blocked=new Set(fills.map(q=>q.id)),regular=[];
 for(const [type,count] of [['single',15],['multiple',10],['judge',10]]){let picked=coveragePick(Q.filter(q=>q.type===type&&objectiveReady(q)),count,blocked);if(picked.length!==count)return toast('正式题库可用题量不足，未创建试卷');regular.push(...picked);picked.forEach(q=>blocked.add(q.id))}
 if(fills.length!==10)return toast('精选填空题量不足，未创建试卷');let paperId=makePaperId(),items=[...buildItems(regular,'study'),...buildItems(fills,'fill',0,'enhanced')];assignFillVariantKeys(items);applyOptionOrders(items,paperId);items.forEach(capturePresentation);
 session={kind:'exam',mode:'real',fillLevel:'enhanced',strict:$('#realExamRule')?.value==='strict',items,started:Date.now(),title:'企业文化综合模拟',finished:false,rotationRecorded:false,paperId};current=0;initExamTimer();saveSession();renderQuestion();
}
function openOfficialSource(q){
 if(isActiveExam())return;let active=session?.items?.[current];if(active?.q.id===q.id&&!active.checked){active.assisted=true;active.revealed=true;saveStore();if(view==='question')renderQuestion('preserve')}
 const excel=!!q.sourceSheet,where=excel?'原始工作簿 · '+questionSourceLocation(q):'重汽企业文化试题2025_.docx · 段落P'+q.sourceParagraphs[0]+'—P'+q.sourceParagraphs[q.sourceParagraphs.length-1];let old=$('#officialSourceDialog');old?.remove();let d=document.createElement('dialog');d.id='officialSourceDialog';d.className='feedback-dialog';d.innerHTML=`<h3>${esc(q.originalLabel)} · 正式资料原文</h3><p>${esc(where)}</p><p class="muted">原文含答案标记；未提交前查看会记为辅助学习。${q.sourceType?'原表题型为'+esc(q.sourceType)+'，按有效答案数转为单选。':''}</p><p style="white-space:pre-wrap">${esc(excel?q.stem:q.sourceStemWithAnswer)}</p>${excel?'<p>原表答案 · '+esc(q.sourceAnswer)+'</p>':''}${(excel?(q.sourceOptions||q.options):q.options).map((o,i)=>`<p>${String.fromCharCode(65+i)}. ${esc(o)}</p>`).join('')}<button class="btn primary" onclick="document.querySelector('#officialSourceDialog').close()">关闭原文</button>`;document.body.append(d);d.showModal();
}

function keepBlankVisible(){let input=document.activeElement;if(innerWidth>600||!input?.matches?.('.ultra-blank input'))return;requestAnimationFrame(()=>{if(input===document.activeElement&&input.isConnected)input.scrollIntoView({block:'center',behavior:'auto'})})}

let searchPage=0,searchPageRows=[],lastSearch=null;
function matchingSearchQuestions(pool,type,query){
 if(lastSearch?.pool===pool&&lastSearch.type===type&&lastSearch.query===query.normalized)return lastSearch.hits;
 const hits=pool.filter(q=>(type==='all'||q.type===type)&&questionSearchFields(q).some(text=>searchTextMatches(text,query)));
 lastSearch={pool,type,query:query.normalized,hits};
 return hits;
}
const SEARCH_PAGE_SIZE=40;
function renderSearch(){enterPage('search',()=>renderSearch());searchPage=0;searchPageRows=[];view='search';app(`<div class="section-title"><div><h2>题库搜索</h2><p>按原题号、题干、选项、答案或知识标签查找</p></div>${pageBackButton("返回")}</div><div class="panel pad"><div class="toolbar"><input id="searchInput" style="flex:1;min-width:160px" aria-label="搜索关键词" placeholder="例如：扭力扳手 / MES / 客户" oninput="doSearch(this.value)"><select id="searchType" aria-label="题型" onchange="doSearch($('#searchInput').value)"><option value="all">全部题型</option>${[['single','单选'],['multiple','多选'],['judge','判断'],['fill','填空']].filter(([t])=>ALL_Q.some(q=>q.type===t)).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select><select id="searchScope" aria-label="搜索范围" onchange="doSearch($('#searchInput').value)"><option value="current">当前所选题库</option><option value="all">全部已加载题库</option></select><select id="searchMode" aria-label="搜索用途" onchange="setSearchMode(this.value)"><option value="reference" ${S.settings.searchMode!=='practice'?'selected':''}>查阅：显示答案</option><option value="practice" ${S.settings.searchMode==='practice'?'selected':''}>练习：隐藏答案</option></select></div><div id="searchResults" class="search-results" aria-live="polite"><div class="empty">输入关键词开始搜索</div></div></div>`)}

function doSearch(v,page=0){let kw=normalizeSearchText(v),type=$('#searchType').value,scope=$('#searchScope')?.value||'current',practice=($('#searchMode')?.value||S.settings.searchMode)==='practice',pool=scope==='all'?ALL_Q:Q;if(!kw.normalized){searchPage=0;searchPageRows=[];$('#searchResults').innerHTML='<div class="empty">输入关键词开始搜索</div>';return}let hits=matchingSearchQuestions(pool,type,kw),pages=Math.ceil(hits.length/SEARCH_PAGE_SIZE);searchPage=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));let start=searchPage*SEARCH_PAGE_SIZE,list=searchPageRows=hits.slice(start,start+SEARCH_PAGE_SIZE);$('#searchResults').innerHTML=`<p class="search-count" tabindex="-1">${scope==='all'?'全部已加载题库':'当前所选题库'} · 找到 ${hits.length} 题${pages>1?'，本页第 '+(start+1)+'～'+(start+list.length)+' 题':''} · ${practice?'练习模式：答案隐藏':'查阅模式：显示答案'}</p>`+(list.length?list.map(q=>{let fields=[['原题号',q.sourceQuestionId||q.id],['题干',q.stem],['选项',q.options.join(' ')],['答案',q.answers.join(' ')],['标签',q.tags.join(' ')],['题库',q.bankName||'HOS']],matched=fields.filter(([,text])=>searchTextMatches(text,kw)).map(([name])=>name);return `<div class="panel search-item"><strong>${esc(BANK_RUNTIME?BANK_RUNTIME.label(q):'#'+q.id)} · ${typeName(q.type)} · ${highlightSearch(displayText(q.stem),v)}</strong><p class="muted">命中：${matched.length?matched.join('、'):'填空变体'}${practice?'（答案内容已隐藏）':''}</p>${practice?'':`<p>${sourceAnswerNeedsReview(q)?'原题参考答案（待核验）':'答案'}：${highlightSearch(q.answers.map(displayText).join('；'),v)}</p>`}<p>${highlightSearch(q.tags.join(' / '),v)}</p><div class="q-actions"><button class="btn small" onclick="reviewOne(${q.id})">打开题目练习</button>${practice?'':`<button class="btn small" onclick="openQuestionSource(${q.id})">资料出处</button>`}</div></div>`}).join(''):'<div class="empty">没有匹配结果。可缩短关键词、改用原题号，或切换全部题型/全部题库。<button class="btn small" onclick="clearSearchFilters()">清除范围与题型限制</button></div>')+(pages>1?`<nav class="search-pager" aria-label="搜索翻页"><button class="btn" ${searchPage===0?'disabled':''} onclick="turnSearchPage(-1)">上一页</button><span>${searchPage+1} / ${pages}</span><button class="btn" ${searchPage+1>=pages?'disabled':''} onclick="turnSearchPage(1)">下一页</button></nav>`:'') }

function allTagStats(){let map=S.aggregateStats?.byTag||{};return Object.entries(map).map(([tag,z])=>{let n=num(z.attempts,0),correct=num(z.correct,0),ms=num(z.totalMs,0),slow=num(z.slow,0);return {tag,n,correct,ms,slow,wrong:n-correct,rate:n?correct/n:0,wrongRate:n?(n-correct)/n:0,slowRate:n?slow/n:0}}).sort((a,b)=>a.rate-b.rate||b.wrongRate-a.wrongRate||b.n-a.n)}
function weakTagStats(){return allTagStats().filter(x=>x.n>=3&&x.wrong>0).slice(0,5)}
function mockPaperSummary(records){
 const profiles=new Map();
 for(const record of records){
   const counts={single:0,multiple:0,judge:0,fill:0};
   const types=record.renderTypes||[];
   const hasTypes=types.length===record.count&&types.length>0&&types.every(type=>Object.prototype.hasOwnProperty.call(counts,type));
   if(hasTypes)for(const type of types)counts[type]++;
   const label=hasTypes?Object.entries(counts).filter(([,n])=>n).map(([type,n])=>n+typeName(type).replace(/题$/,'')).join(' + '):'历史卷型未详';
   if(!profiles.has(label))profiles.set(label,[]);
   profiles.get(label).push(record);
 }
 if(!profiles.size)return '<div class="panel pad"><h3>模拟考试成绩</h3><p>暂无已完成的模拟卷</p></div>';
 return [...profiles].map(([label,rows])=>{
   const recent=rows.slice(0,5),avg=Math.round(recent.reduce((s,x)=>s+x.score,0)/recent.length);
   const high=Math.max(...rows.map(x=>x.score)),time=rows.reduce((s,x)=>s+(x.durationMs||0),0)/rows.length;
   return '<div class="panel pad"><h3>真实模拟 · '+label+'</h3><div class="dashboard-grid"><div><span>记录内场次</span><strong>'+rows.length+'</strong></div><div><span>最近5场平均</span><strong>'+avg+'分</strong></div><div><span>记录内最高</span><strong>'+high+'分</strong></div><div><span>平均整场用时</span><strong>'+formatDuration(time)+'</strong></div></div></div>';
 }).join('');
}
function renderHistory(scope='all',origin='home'){enterPage('history',()=>renderHistory(scope,origin));view='history';historyOrigin=origin;scope=scope==='all'?'all':'current';historyDisplayScope=scope;let ids=new Set(Q.map(q=>q.id)),h=(S.history||[]).map((x,index)=>({...x,index,...historyTimeAnalysis(x)})).filter(x=>scope==='all'||x.ids?.length&&x.ids.every(id=>ids.has(id))).sort((a,b)=>b.time-a.time),ag=scope==='all'?(S.aggregateStats||emptyAggregate()):scopedAggregate(h),complete=h.filter(x=>examCompletion(x).complete),scores=complete.slice(0,20).map(x=>x.score),avg=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0,real=h.filter(x=>examCompletion(x).complete&&(x.examMode==='real'||x.mode==='真实考试模拟')),allTags=scope==='all'?allTagStats():scopedTagStats(),weak=allTags.filter(x=>x.n>=3&&x.wrong>0).slice(0,5),insufficient=allTags.filter(x=>x.n<3).slice(0,8),tagButton=x=>`<button class="btn" onclick="startTagStudy(${esc(JSON.stringify(x.tag))},${esc(JSON.stringify(scope))})"><b>${esc(x.tag)}</b><span>${x.n}题次 · 错误${x.wrong}次/${Math.round(x.wrongRate*100)}% · 正确率${Math.round(x.rate*100)}% · 平均${formatQTime(x.n?x.ms/x.n:0)}</span></button>`;app(`<div class="section-title"><h2>学习记录</h2>${historyOrigin==='lulu'?'<button class="btn" onclick="openLuluRoom()">返回噜噜小屋</button>':pageBackButton()}</div><div class="history-scope"><button class="btn ${scope==='all'?'primary':''}" onclick="switchHistoryScope('all')">全部题库</button><button class="btn ${scope==='current'?'primary':''}" onclick="switchHistoryScope('current')">当前题库</button></div><div class="panel pad" style="margin-top:14px"><h3 class="past-papers-title">已做试卷 <small>最近 50 场</small></h3><ul class="list-clean history-list">${h.length?h.slice(0,50).map((x,i)=>`<li><span>${esc(window.BEIJING_CLOCK?.format(x.time)||new Date(x.time).toLocaleString('zh-CN'))} · ${esc(x.displayTitle||x.mode)} · ${x.count}题 · ${examCompletion(x).label}${BANK_RUNTIME?' · '+esc(BANK_RUNTIME.bankIdsFor(x.ids).map(n=>BANK_RUNTIME.ctx.metas.get(n)?.name||n).join('＋')):''}${x.durationMs!=null?`<small>用时 ${formatDuration(x.durationMs)} · 平均 ${formatQTime(x.avgMs||0)} · 高耗时 ${x.highCount||0}题</small>`:''}</span>${x.note?'<small>'+esc(x.note)+'</small>':''}<span class="history-actions">${paperActions(x.index)}<b>${x.score}分</b>${canReopenPaper(x)?`<button class="btn primary" onclick="reopenExamPaper(${x.index})">继续复盘</button>`:x.ids?.length&&!x.paperDamaged?`<button class="btn small" onclick="reviewHistoryPaper(${x.index})">查看已保存内容</button>`:'<small>仅保留成绩</small>'}</span></li>`).join(''):'<li class="muted">暂无考试记录</li>'}</ul></div><h3 class="history-stats-title">学习统计</h3><section class="dashboard-grid"><div class="panel pad"><b>${scope==='all'?'全部考试累计':'范围内保留场次'}</b><div style="font-size:32px;font-weight:800">${ag.totalExams||0}</div></div><div class="panel pad"><b>最近20场完整卷平均</b><div style="font-size:32px;font-weight:800">${scores.length?avg+'分':'暂无完整卷'}</div></div><div class="panel pad"><b>${scope==='all'?'全部考试最高分':'范围内记录最高分'}</b><div style="font-size:32px;font-weight:800">${ag.highestScore||0}分</div></div><div class="panel pad"><b>${scope==='all'?'总学习时长':'范围内累计作答用时'}</b><div style="font-size:32px;font-weight:800">${formatDuration(ag.totalStudyMs||0)}</div></div></section>${mockPaperSummary(real)}<div class="panel pad" style="margin-top:14px"><h3 style="margin-top:0">薄弱知识点 Top 5</h3>${weak.length?`<div class="tag-weak-list">${weak.map(tagButton).join('')}</div>`:'<p>暂无足够的错题记录</p>'}${insufficient.length?`<details style="margin-top:12px"><summary>数据不足（少于3题次）</summary><div class="tag-weak-list" style="margin-top:10px">${insufficient.map(tagButton).join('')}</div></details>`:''}</div>`)}
function startTagStudy(tag,scope='current',masteryScope='all',n=0){let origin=readCrossBankLearningOrigin()||capturePracticeFrame(),list=(scope==='all'?ALL_Q:Q).filter(q=>q.tags?.includes(tag));if(scope==='all'&&BANK_RUNTIME&&list.some(q=>!BANK_RUNTIME.isVisible(q))){localStorage.setItem('shenrenliu_learning_return_v1',JSON.stringify(origin));return BANK_RUNTIME.applySelection([...new Set(list.map(q=>q.bankId))],{studyTag:tag,studyMastery:masteryScope,studyCount:n,returnLearning:'1'})}if(!list.length)return toast('该标签暂无题目');startStudySession(n?drawBatch(filterMastery(list,masteryScope),n,'tag/'+tag+'/'+masteryScope):filterMastery(list,masteryScope),`专项：${tag}`,masteryScope);session.parentFrame=origin;persistPractice()}

function reviewHistorySlow(i){let rec=S.history?.[i],ids=new Set(rec?.highIds||[]);startReviewRecords(historyReviewRecords(rec).filter(r=>r.isCorrect&&ids.has(r.questionId)),'历史高耗时题复盘')}

function masteryStatus(q,favorites,now=Date.now()){let l=S.learning[q.id]||{},w=S.wrong[q.id]||{},avg=l.timedAttempts?l.totalMs/l.timedAttempts:0;if((w.wrongStreak||0)>=2)return '反复错';if((w.count||0)>0)return '错题';if(l.due&&l.due<=now)return 'SRS到期';if(avg>=30000)return '高耗时';if(favorites?favorites.has(q.id):S.favorites.includes(q.id))return '收藏';if((w.independentCorrectStreak||0)>=2||(S.mastery[q.id]==='mastered'&&(l.attempts||0)>0))return '熟练';if(S.mastery[q.id]==='fuzzy')return '不熟';return S.seen[q.id]?'不熟':'未见'}
let mapPosition={};
function renderMasteryMap(filter='all',bank='',area=-1,page=0){
 if(isActiveExam())return;
 view='masteryMap';
 const now=Date.now(),favorites=new Set(S.favorites);
 const banks=[...new Set(Q.map(q=>q.bankId||''))];
 if(!banks.includes(bank))bank='';
 const overview=!bank&&banks.length>1;
 const rows=Q.filter(q=>!bank||q.bankId===bank).map(q=>{
  const w=S.wrong[q.id],l=S.learning[q.id];
  return {q,status:masteryStatus(q,favorites,now),due:!!(w?.count>0||l?.due>0&&l.due<=now||S.mastery[q.id]==='fuzzy')};
 });
 const regions=new Map();
 for(const row of rows){
  const q=row.q,meta=BANK_RUNTIME?.ctx.metas.get(q.bankId);
  const topic=meta?.contentGroups?.find(g=>g.id===q.contentGroup);
  const key=overview?q.bankId:topic?'topic-'+topic.id:'type-'+q.type;
  if(!regions.has(key))regions.set(key,{name:overview?(meta?.name||q.bankName):topic?.name||typeName(q.type),rows:[]});
  regions.get(key).rows.push(row);
 }
 const groups=[...regions.values()],chosen=groups[area],list=chosen?.rows||rows;
 const stats=items=>({mastered:items.filter(r=>r.status==='熟练').length,due:items.filter(r=>r.due).length});
 const {mastered,due}=stats(rows);
 const recent=rows.filter(({q,status})=>status==='熟练'&&(S.wrong[q.id]?.lastCorrect||S.learning[q.id]?.last||0)>=now-7*86400000).length;
 const missed=rows.map(({q})=>S.wrong[q.id]).filter(w=>w?.wrongTotal>0);
 const fixed=missed.filter(w=>w.corrected).length;
 const match=(r,key)=>key==='all'||(key==='pending'?S.pendingPractice[r.q.id]:key==='due'?r.due:r.status===key);
 const shown=list.filter(r=>match(r,filter)),size=6,pages=Math.max(1,Math.ceil(shown.length/size));
 page=Math.min(pages-1,Math.max(0,page));
 mapPosition={filter,bank,area,page};
 enterPage('masteryMap',()=>renderMasteryMap(filter,bank,area,page));
 const name=bank?BANK_RUNTIME?.ctx.metas.get(bank)?.name:overview?'全部题库':rows[0]?.q.bankName;
 const labels=[['all','全部状态'],['due','待巩固'],['pending','待练'],...['熟练','反复错','错题','SRS到期','高耗时','收藏','不熟','未见'].map(k=>[k,k==='SRS到期'?'复习到期':k])];
 const station=(g,i)=>{
  const {mastered:m,due:d}=stats(g.rows),count=g.rows.length;
  const col=[1,2,2,1][i%4],row=Math.floor(i/2)+1;
  return `<button class="map-stop" style="grid-row:${row};grid-column:${col}" data-station="${i}" onclick="mapMove('station',${i})">
   <span class="map-pin" style="--done:${m/count*100}%"><b>${i+1}</b></span>
   <strong>${esc(g.name)}</strong><span>熟练 ${m}/${count}</span><small class="${d?'needs-review':''}">待巩固 ${d}</small>
  </button>`;
 };
 const detail=!!chosen||filter!=='all'||area===-2;
 const key=overview?'题库':groups.length&&rows.some(r=>r.q.contentGroup)?'知识区':'题型';
 const backRoom=pageTrail[pageTrail.length-2]?.key==='luluRoom';
 app(`<div class="section-title map-heading"><div><h2>掌握地图</h2><p>${esc(name||'当前范围')} · ${rows.length} 题</p></div>
 <button class="btn" onclick="navigateBack()">${detail?'返回地图':bank?'返回全部题库':backRoom?'返回噜噜小屋':'返回'}</button></div>
 <section class="panel map-summary">
 <button onclick="mapMove('summary','熟练')"><span>熟练率</span><b>${rows.length?Math.round(100*mastered/rows.length)+'%':'—'}</b></button>
 <button onclick="mapMove('summary','due')"><span>待巩固 ›</span><b>${due}</b></button>
 <div><span>近7天熟练</span><b>${recent}</b></div>
 <div><span>错题纠正率</span><b>${missed.length?Math.round(100*fixed/missed.length)+'%':'—'}</b></div></section>
 ${detail?`<section class="panel map-detail">
 <div class="toolbar"><h3>${esc(chosen?.name||'全部题目')}</h3>
 <select aria-label="筛选状态" onchange="mapMove('filter',this.value)">${labels.map(([k,t])=>`<option value="${k}" ${filter===k?'selected':''}>${t} · ${list.filter(r=>match(r,k)).length}</option>`).join('')}</select></div>
 <div class="map-list">${shown.slice(page*size,page*size+size).map(({q,status})=>`<button class="map-question" onclick="reviewOne(${q.id})">
 <span>${overview?esc(q.bankName)+' · ':''}${esc(q.originalLabel||'#'+(q.sourceQuestionId||q.id))}</span>
 <b>${status==='SRS到期'?'复习到期':status}${S.pendingPractice[q.id]?' · 待练':''}</b>
 <span class="map-stem">${esc(displayText(q.stem))}</span></button>`).join('')||'<p class="muted">这个范围内没有符合条件的题目。</p>'}</div>
 ${pages>1?`<div class="map-pages"><button class="btn" onclick="mapMove('page',-1)" ${page?'':'disabled'}>上一页</button>${page+1} / ${pages}<button class="btn" onclick="mapMove('page',1)" ${page+1<pages?'':'disabled'}>下一页</button></div>`:''}</section>`:
 `<section class="panel map-land"><div class="map-key"><strong>${key}分布</strong><span>点${key}查看${overview?'分区':'题目'}</span></div>
 <div class="map-route">${groups.map(station).join('')||'<p>当前范围暂无题目。</p>'}</div></section>
 <button class="btn map-browse" onclick="mapMove('browse')">按状态找题</button>`}
 <details class="map-notes"><summary>状态与统计说明</summary><p>圆环表示熟练题占比。连续独立答对至少两次，或标记掌握且有作答记录，才可计入熟练。每题按反复错、错题、复习到期、高耗时、收藏、熟练、不熟、未见的顺序显示一个状态。</p><p>近 7 天熟练统计最近 7 天活跃的熟练题。待巩固包含复习到期、当前错题和标记不熟的题，重复只算一次。待练指考试整题未作答。没有历史错题时纠正率显示为“—”。</p></details>`);
 mapPosition.overview=overview;
 mapPosition.bankIds=overview?groups.map(g=>g.rows[0].q.bankId):[];
}
function mapMove(action,value){
 const {filter,bank,area,page,overview,bankIds}=mapPosition;
 if(action==='station')return overview?renderMasteryMap('all',bankIds[value]):renderMasteryMap('all',bank,value);
 if(action==='filter')return renderMasteryMap(value,bank,area===-1?-2:area);
 if(action==='summary'||action==='browse')return renderMasteryMap(value||'all',bank,-2);
 if(action==='page')return renderMasteryMap(filter,bank,area,page+value);
}

function openQuestionSource(id){let q=ALL_Q.find(x=>x.id===Number(id));if(!q)return toast('未找到题目资料');if(q.sourceSheet||q.bankId==='sinotruk_culture_2025_official')return openOfficialSource(q);if(q.type==='fill'&&q.sourceReferences?.length){if(isActiveExam())return;openReferenceDialog(q);return;}sourceMeta=BANK_RUNTIME?BANK_RUNTIME.bankFor(q):null;sourcePages=getSourcePages(q);if(!sourcePages.length)return toast('该题库没有关联本题原图');sourcePage=sourcePages[0];let m=$('#sourceModal');m.classList.remove('hidden');renderSource()}
function openSource(page){sourceMeta=BANK_RUNTIME?BANK_RUNTIME.ctx.metas.get('hos_2026'):null;sourcePages=[];sourcePage=Math.max(1,Math.min(111,Number(page)||1));let m=$('#sourceModal');m.classList.remove('hidden');renderSource()}
function renderSource(){ensureSourceTools();sourceZoom=1;applySourceZoom();let prev=$('#sourcePrevButton'),next=$('#sourceNextButton');if(prev)prev.disabled=sourcePage<=1;if(next)next.disabled=sourcePage>=(sourceMeta?.sourcePageCount||111);let img=$('#sourceImage');if($('#sourcePageInput')){$('#sourcePageInput').value=sourcePage;$('#sourcePageInput').max=sourceMeta?.sourcePageCount||111}img.src=`${sourceMeta?.sourceBase||'source'}/image${sourcePage}.webp`;let span=sourcePages.length>1?` · 本题跨第 ${sourcePages.join('、')} 页`:'';$('#sourceTitle').textContent=`原题截图 · ${sourceMeta?.name||'HOS'} · 第 ${sourcePage}/${sourceMeta?.sourcePageCount||111} 页${span}`;img.onerror=()=>{img.alt='原题图片未找到';toast('原题图片未找到')};}
function closeSource(){$('#sourceModal').classList.add('hidden')}
function sourcePrev(){if(sourcePage>1){sourcePage--;renderSource()}}
function sourceNext(){if(sourcePage<(sourceMeta?.sourcePageCount||111)){sourcePage++;renderSource()}}

function buildIdentityText(){const version=currentInstallState().currentVersion||document.querySelector('meta[name="build-version"]')?.content,time=document.querySelector('meta[name="build-time"]')?.content;if(!version||version.includes('__BUILD_VERSION__'))return '';let date=time&&!Number.isNaN(Date.parse(time))?new Date(time).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'未标时间';return '<br>本机发布：'+esc(date)+' · 批次 '+esc(version.slice(0,8))+' · '+(currentInstallState().webviewFallback?'网页更新模式':'离线更新模式')}
function openSettings(){let m=$('#settingsModal');m.classList.remove('hidden');$('#themeSetting').value=S.settings.theme;$('#wmSetting').value=S.settings.watermark;if($('#shuffleSetting'))$('#shuffleSetting').value=S.settings.shuffleOptions===false?'off':'on';if($('#eggMuteSetting'))$('#eggMuteSetting').checked=!!S.settings.eggMuted;let standard=Q.filter(isFillEligible).length,enhanced=Q.filter(q=>isFillEligible(q,'enhanced')).length,added=enhanced-standard,multi=Q.filter(q=>q.type==='multiple'&&isFillEligible(q,'enhanced')).length,single=Q.filter(q=>q.type==='single'&&isFillEligible(q,'enhanced')).length,judge=Q.filter(q=>q.type==='judge'&&isFillEligible(q,'enhanced')).length;if($('#versionStats'))$('#versionStats').innerHTML=`<b>版本与完整性</b><br>${APP_VERSION} ${APP_EDITION}${buildIdentityText()} · ${Q.length}题 · 标准填空${standard} · 增强新增${added} · 合计${enhanced}<br>增强池来源：单选${single} + 多选${multi} + 判断${judge} · Schema ${STORE_SCHEMA_VERSION}<br>${backupStatusText()}`}
function saveShortcuts(){
 let shortcuts=$$('.shortcutSetting').map(x=>x.value);if(shortcuts.length!==4||new Set(shortcuts).size!==4||shortcuts.some(id=>!SHORTCUTS.some(x=>x.id===id)))return toast('请选择四个不同的有效快捷入口');
 const previous=S.settings;S.settings={...previous};
 S.settings.homeShortcuts=shortcuts;if(shortcutEditorChanged)S.settings.quickEntryCustomized=true;else if(shortcutEditorReset)S.settings.quickEntryCustomized=false;
 if(!saveStore()){S.settings=previous;return}
 $('#shortcutModal').classList.add('hidden');renderHome();toast('快捷入口已保存')
}
function saveSettings(){S.settings.theme=$('#themeSetting').value;S.settings.watermark=$('#wmSetting').value;S.settings.shuffleOptions=$('#shuffleSetting')?.value!=='off';S.settings.eggMuted=!!$('#eggMuteSetting')?.checked;if(!saveStore())return;$('#settingsModal').classList.add('hidden');renderHome();toast('设置已保存')}
function resetData(){if(BANK_RUNTIME)return BANK_RUNTIME.resetSelected();if(!confirm('确定清空错题、收藏、掌握状态和考试记录吗？'))return;clearPracticeSnapshot();S=freshDefaultStore();saveStore();$('#settingsModal').classList.add('hidden');document.body.classList.remove('sheet-open');renderHome();toast('学习数据已清空')}
// Import is user-initiated, local-only and transactional. Never add counters from two snapshots.
const TRANSFER_BACKUP_KEY=STORE_KEY+'_before_transfer_v1';
let transferPending=null,transferTicket=0;
function transferMessage(text,error=false){let el=$('#transferStatus');el.textContent=text;el.classList.toggle('transfer-error',error)}
function closeTransfer(){transferTicket++;transferPending=null;$('#transferModal').classList.add('hidden');$('#transferOutput').value='';$('#transferInput').value='';}
function openTransfer(){if(BANK_RUNTIME)return BANK_RUNTIME.openBackup();if(isActiveExam()){toast('请先完成或退出当前考试，再进行数据迁移');return}$('#settingsModal').classList.add('hidden');transferPending=null;transferTicket++;$('#transferModal').classList.remove('hidden');$('#transferInput').value='';$('#transferOutput').value='';$('#transferMode').value='merge';$('#transferPreview').textContent='尚未预览。';describeTransferMode();$('#transferCompatible').checked=true;$('#transferApply').disabled=true;$('#transferCopy').disabled=true;$('#transferGenerate').disabled=false;try{$('#transferUndo').disabled=!localStorage.getItem(TRANSFER_BACKUP_KEY);$('#transferDownloadBackup').disabled=$('#transferUndo').disabled}catch(e){$('#transferUndo').disabled=true;$('#transferDownloadBackup').disabled=true}transferMessage('只在本机处理，不上传数据。迁移码包含学习信息，不是加密密码，请勿公开分享。')}
async function generateTransferCode(){if(isActiveExam())return toast('考试进行中不能迁移');const ticket=++transferTicket,button=$('#transferGenerate');button.disabled=true;$('#transferCopy').disabled=true;$('#transferOutput').value='';try{let data=window.QBANK_TRANSFER.makeLite(S),code=await window.QBANK_TRANSFER.encode(data,true);if(ticket!==transferTicket)return;$('#transferOutput').value=code;$('#transferCopy').disabled=false;transferMessage(`已生成 ${code.length.toLocaleString()} 字符${code.startsWith('SLQ1.G.')?'压缩':'兼容'}迁移码。${code.length>12000?'内容较长，聊天软件可能截断，建议使用完整文件备份。':'复制后私发给新设备，再粘贴预览导入。'}`)}catch(e){if(ticket===transferTicket)transferMessage(e.message||'生成失败，请使用文件备份',true)}finally{button.disabled=false}}
async function copyTransferCode(){const code=$('#transferOutput').value;if(!code)return;const copied=await copyText(code);if(copied)transferMessage('迁移码已复制，请私发给新设备。新设备粘贴后须先预览。');else{$('#transferOutput').focus();$('#transferOutput').select();transferMessage('浏览器未允许自动复制，已选中迁移码，请长按或手动复制。',true)}}
function resetTransferPreview(){transferTicket++;transferPending=null;$('#transferApply').disabled=true;$('#transferPreview').textContent='尚未预览。';}
function describeTransferMode(){const replace=$('#transferMode').value==='replace';$('#transferRules').textContent=replace?'覆盖仅替换错题、收藏、掌握标签、待复核和复习进度；不改考试历史、累计成绩、设置、彩蛋或未完成试卷。会先保存完整本机备份。':'合并：收藏/待复核取并集；同题错题与复习状态按记录时间判断，时间相同保留本机；掌握标签以迁移码为准；填空轮换取较大进度。同题累计学习次数保留较多的整条统计，错题累计次数取较大值，均不相加。考试历史和累计成绩不迁移。'}
async function previewTransferCode(){if(isActiveExam())return toast('请先退出当前考试');transferPending=null;$('#transferApply').disabled=true;const ticket=++transferTicket;transferMessage('正在检查迁移码…');try{const data=await window.QBANK_TRANSFER.decode($('#transferInput').value);if(ticket!==transferTicket)return;const p=window.QBANK_TRANSFER.preview(data);transferPending=data;$('#transferPreview').textContent=`精简迁移码 · 生成时间 ${new Date(p.createdAt).toLocaleString()}\n收藏 ${p.favorites} 题 · 当前错题 ${p.wrong} 题 · 掌握标签 ${p.mastery} 题\n待复核 ${p.review} 题 · 已练覆盖 ${p.seen} 题 · 单题学习/复习进度 ${p.progress} 题\n不包含考试历史、累计成绩、彩蛋、设置或未完成考试。`;$('#transferApply').disabled=false;describeTransferMode();transferMessage('校验通过，可选择合并或覆盖。校验只检测损坏，不验证发送者身份。')}catch(e){if(ticket===transferTicket){$('#transferPreview').textContent='未导入任何内容。';transferMessage(e.message||'迁移码读取失败',true)}}}
function applyTransferCode(){if(!transferPending)return;if(isActiveExam())return toast('请先退出当前考试');const mode=$('#transferMode').value;if(mode==='replace'&&!confirm('仅覆盖精简迁移范围内的本机记录。考试历史和累计成绩保留，系统会先保存完整本机备份。确定覆盖吗？'))return;try{const merged=window.QBANK_TRANSFER.merge(S,transferPending,mode),next={...hydrateStore(merged),easterEggs:sanitizeEggState(S.easterEggs)},backup=packStore(S);localStorage.setItem(TRANSFER_BACKUP_KEY,backup);if(BANK_RUNTIME)BANK_RUNTIME.persistStore(next);else localStorage.setItem(STORE_KEY,packStore(next));S=next;closeTransfer();document.body.classList.remove('sheet-open');renderHome();toast(mode==='replace'?'精简迁移已覆盖，可在迁移窗口撤销':'精简迁移已合并，可在迁移窗口撤销')}catch(e){transferMessage('导入未完成，本机记录未改变：'+(e.message||'存储不可用')+'。请先导出文件备份后重试。',true)}}
function readTransferBackup(){const raw=localStorage.getItem(TRANSFER_BACKUP_KEY);if(!raw)throw Error('没有可恢复的迁移前备份');const data=unpackStore(JSON.parse(raw));return {...hydrateStore(data),easterEggs:sanitizeEggState(data.easterEggs)}}
function undoTransferCode(){if(isActiveExam())return toast('请先退出当前考试');if(!confirm('将恢复至上次迁移前，并撤销迁移后新增的学习记录。建议先导出当前完整文件备份。确定恢复吗？'))return;try{const restored=readTransferBackup();if(BANK_RUNTIME)BANK_RUNTIME.persistStore(restored);else localStorage.setItem(STORE_KEY,packStore(restored));S=restored;closeTransfer();renderHome();toast('已恢复上次迁移前的本机数据')}catch(e){transferMessage('恢复失败，本机数据未改变：'+e.message,true)}}
function downloadTransferBackup(){try{const data=readTransferBackup(),blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`神人刘题库_迁移前完整备份_${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);transferMessage('迁移前完整备份已导出')}catch(e){transferMessage(e.message,true)}}
function chooseTransferFile(){if(isActiveExam())return toast('请先退出当前考试');$('#transferFile').value='';$('#transferFile').click()}

function resetTransferOutput(){transferTicket++;$('#transferOutput').value='';$('#transferCopy').disabled=true;$('#transferGenerate').disabled=false}

function exportData(){if(BANK_RUNTIME)return BANK_RUNTIME.exportAll();S.settings.lastBackup=Date.now();S.settings.backupDismissedUntil=0;S.settings.lastBackupMetrics=backupMetrics();saveStore();let blob=new Blob([JSON.stringify(S,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`神人刘题库学习数据_${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('学习数据已备份')}
function dismissBackupReminder(){S.settings.backupDismissedUntil=Date.now()+2*86400000;saveStore();renderHome();toast('将在两天后再次提醒')}
function importData(file){if(BANK_RUNTIME)return BANK_RUNTIME.importBackup(file);if(!file)return;if(isActiveExam())return toast('请先退出当前考试再导入文件');let r=new FileReader();r.onload=()=>{try{let d=JSON.parse(r.result);if(!d||typeof d!=='object'||Array.isArray(d))throw Error('根节点必须是对象');let sourceVersion=schemaVersionOf(d);if(d.history!=null&&!Array.isArray(d.history))throw Error('history字段格式错误');DATA_WARNINGS=[];let migrated={...hydrateStore(d),easterEggs:sanitizeEggState(d.easterEggs)};if(!confirm(`完整文件导入将整体替换本机学习数据：收藏${migrated.favorites.length}题、历史考试${migrated.history.length}场。系统会先保存本机备份。确定导入吗？`))return;localStorage.setItem(TRANSFER_BACKUP_KEY,packStore(S));localStorage.setItem(STORE_KEY,packStore(migrated));S=migrated;document.body.classList.remove('sheet-open');renderHome();toast(sourceVersion===STORE_SCHEMA_VERSION?'学习数据已安全导入，可在迁移窗口撤销':`旧版学习数据已迁移到Schema ${STORE_SCHEMA_VERSION}，可在迁移窗口撤销`)}catch(e){toast(`导入失败，本机数据未改变：${e.message||'数据结构不正确'}`)}};r.readAsText(file)}

document.addEventListener('visibilitychange',()=>{if(document.hidden){if(isActiveExam())pauseExamTimer();else{pauseExamTimer(false);persistPractice()}}else resumeExamTimer()});
window.addEventListener('scroll',queueReadingPlace,{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveReadingPlace()});
window.addEventListener('pagehide',()=>{saveReadingPlace();if(isActiveExam()){if(examSaveTimer!==null)saveSession()}else persistPractice()});window.addEventListener('beforeunload',protectUnload);
window.EXPERIENCE_CORE={textDifference,responseStatus,examCompletion,legacyCleanupCandidates,decodePracticeSession,representativePracticePick};
Object.assign(window,{drawLuluOrangeNote,checkSiteUpdate,prepareRequiredPwaUpdate,updateInstallUI,updatePwaNotice,applyPwaUpdate,confirmExamSubmit,cancelExamSubmit,canReloadForPwaUpdate:()=>!isActiveExam(),deferPwaUpdate:()=>{saveSession();toast('请交卷后再更新网站')},toastPwaInstalled:()=>toast('神人刘题库已安装到桌面'),closeInstallGuide,copyInstallUrl,closeEasterEgg,renderEggAtlas,returnFromEggAtlas,__V223_TEST__:{detectMobilePlatform,scoreEggId,sanitizeEggState,installChecks,eggCatalog:EGG_CATALOG,textPools:EGG_TEXT_POOLS,pickEggCopy,consolidateEggCandidates,eligibleTitle,showEasterEgg,getStore:()=>structuredClone(S)}});
function exportUnsavedData(){flushExamTimer();if(session&&session.kind!=='exam')rememberActivity('practice',{version:1,time:Date.now(),current,session:encodePracticeSession(session)});BANK_RUNTIME?.exportEmergency()}
Object.assign(window,{exitWithoutSaving,changeSheetGroup,navigateBack,openComparisonQuestion,openStatusDetail,manageSessionPlan,editPaper,deletePaper,setBatchCount,choosePracticeCount,collectionOptions,launchCollection,toggleDesktopSheet,switchHistoryScope,backToPaperList,openExamHistory,reopenExamPaper,returnFromGradedPaper,positionPaperCard,redoWrongPaper,loadPaperExplanation,markGuessedAnswer,togglePlanOptions,desktopPageTurn,retryLocalSave:saveCurrentProgress,exportUnsavedData,openBugFeedback,turnSearchPage,ratePlanRecall,requestPendingPractice,requestTagStudy,pauseAndSave,resumeSavedActivity,discardSavedActivity,rememberSheetPosition,locateCurrentSheetQuestion,confirmPracticeScope,cancelPracticeScope,requestStudyStart,requestPracticeBatch,requestTodayReview,requestSpecialRecite,requestFillStart,requestFavoriteStart,requestWrongStart,requestWeakFill,setCollectionBank,setAllCollectionBanks,selectContentTopic,openContentTopicPicker,pausePractice,resumePractice,returnToPracticeSource,finishPracticeHome,closeEasterEgg,previewLegacyCleanup,applyLegacyCleanup,undoLegacyCleanup,retryIncorrectBlanks,setSearchMode,clearSearchFilters,jumpSourcePage,zoomSource,renderPracticeSetup,startPracticeBatch,startPendingPractice,setUnderstanding,blankEnter,nextOpenQuestion,rememberQuestionPreferences,setThinkBeforeSelect,revealStudyOptions,setStudyScope,startWeakFill,renderOpenStudy,renderOpenQuestion,setOpenAnswer,submitOpenAnswer,rateOpenAnswer,retryOpenAnswer,setBlankAnswer,openLuluRoom,openLuluPage,rememberModesOpen,setReciteAnswerMode,revealReciteAnswer,renderFavoriteBook,startFavoriteStudy,renderCollectionExamSetup,beginCollectionExam,showInstallGuide,openTransfer,closeTransfer,generateTransferCode,copyTransferCode,previewTransferCode,resetTransferPreview,resetTransferOutput,describeTransferMode,applyTransferCode,undoTransferCode,downloadTransferBackup,chooseTransferFile,setReviewMode,reviewCurrentQuestion,reviewHistoryPaper,navHome,startStudy,startTodayReview,startBalancedReview,startTagStudy,renderFillStudySetup,startFillStudy,renderSpecialSetup,startSpecialRecite,beginSpecialExam,openCollection,renderWrongBook,startWrongCategory,getSourcePages,confirmDiscardSession,cancelDiscardSession,renderExamSetup,refreshExamCounts,beginExam,renderRealExamSetup,beginRealExam,startSprint,resumeLastSession,discardLastSession,chooseOption,setAnswer,checkStudy,showExplanation,showAnswer,viewPracticeAnswer,setConfidence,prevQ,nextQ,jumpQ,toggleAnswerPanel,toggleFav,setMastery,submitExam,retryWrongCurrent,retrySlowCurrent,reviewCurrentSession,reviewOne,redoCurrentPaper,redoHistoryPaper,reviewSlowCurrent:reviewHistorySlow,reviewHistorySlow,renderSearch,doSearch,renderHistory,renderMasteryMap,mapMove,openQuestionSource,openSource,closeSource,sourcePrev,sourceNext,openSettings,openShortcutSettings,saveShortcuts,markShortcutsCustomized,restoreDefaultShortcuts,saveSettings,resetData,exportData,dismissBackupReminder,importData,shareSite,installApp,$,__V22_TEST__:{getStore:()=>structuredClone(S),getSession:()=>session,duplicateGroups:DUPLICATE_GROUPS,coveragePick:(pool,n,blocked,balanced)=>coveragePick(pool,n,blocked,balanced),sprintPriority,sprintQuestions,backupReminder,normalizeShortcuts,shortcutCatalog:SHORTCUTS,migrationKey:QUICK_ENTRY_MIGRATION_KEY,recordExamRotation,stableOptionOrder,wrongCategory,flush:()=>{flushExamTimer();saveStore()}}});
window.matchMedia?.('(max-width:600px)')?.addEventListener?.('change',()=>toggleAnswerPanel(false));
document.addEventListener('keydown',event=>{
 const panel=$('#answerPanel');if(!panel?.classList.contains('open')||!window.matchMedia('(max-width:600px)').matches)return;
 if(event.key==='Escape'){event.preventDefault();toggleAnswerPanel(false);return;}
 if(event.key==='Tab'){const buttons=[...panel.querySelectorAll('button:not(:disabled),summary,[tabindex="0"]')].filter(el=>el.getClientRects().length),first=buttons[0],last=buttons[buttons.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
});
document.addEventListener('focusin',keepBlankVisible);window.visualViewport?.addEventListener('resize',keepBlankVisible);
window.STUDY_PLANS?.attach({getStore:()=>S,enterPage,pageBackButton,questions:()=>ALL_Q,bankIds:()=>BANK_RUNTIME?.scopeBankIds()||['hos_2026'],save:saveStore,toast,show:html=>{if(isTimedSession())pauseExamTimer();stopTimerTicker();view='plans';session=null;app('<div class="plan-content">'+html+'</div>')},start:(list,id,plannedFor='')=>{const banks=[...new Set(list.map(q=>q.bankId||'hos_2026'))].sort();if(BANK_RUNTIME&&banks.join('|')!==BANK_RUNTIME.ctx.scopeKey)return BANK_RUNTIME.applySelection(banks,{planStart:id,...(plannedFor?{planAhead:plannedFor}:{})});startStudySession(list,plannedFor?'定制计划 · 提前学新题':'定制计划 · 今日学习');session.planId=id;session.planSlot=plannedFor;session.planRoundDay=window.STUDY_PLAN_CORE.today(planNow());persistPractice();renderQuestion('question')}});
$('#requiredUpdate')?.addEventListener?.('cancel',event=>event.preventDefault());BANK_RUNTIME?.attachApp({markBackup:()=>{S.settings.lastBackup=Date.now();S.settings.backupDismissedUntil=0;S.settings.lastBackupMetrics=backupMetrics();return saveStore()},getStore:()=>S,getSession:()=>session,activeExam:isActiveExam,saveCurrent:saveCurrentProgress});migrateQuickEntries();$('#discardConfirm')?.addEventListener?.('cancel',event=>{event.preventDefault();cancelDiscardSession()});updateInstallUI();updatePwaNotice();$('#submitConfirm')?.addEventListener?.('cancel',event=>{event.preventDefault();cancelExamSubmit()});installPressFeedback();updateWatermark();initBackGuard();renderHome();if(!BANK_RUNTIME?.temporarySelection){setTimeout(restoreCrossBankSearch,0);setTimeout(restoreCollectionRoute,0);setTimeout(restoreRecentRoute,0);setTimeout(restoreContentTopicRoute,0);setTimeout(()=>{if(!window.STUDY_PLANS)return;const u=new URL(location.href),id=u.searchParams.get('planStart');if(id){const slot=u.searchParams.get('planAhead')||'';u.searchParams.delete('planStart');u.searchParams.delete('planAhead');history.replaceState(history.state,'',u.href);window.STUDY_PLANS?.start(id,slot)}},0);}
window.QBANK_BOOT?.ready();
// Full study-data sync applies only on the homepage after an account-isolated recovery checkpoint.
window.CLOUD_SYNC?.attach({getStore:()=>S,questions:()=>ALL_Q,apply:async next=>{
  if(view!=='home'||isActiveExam())return false;
  const previous=S,stamp=packStore(S),scopes=next.__cloudActivityScopes||[];let data={...next};delete data.__cloudActivityScopes;
  if(scopes.length){const scope=BANK_RUNTIME?.ctx?.scopeKey||'hos_2026';data.lastSession=(data.recentSessions||[]).filter(r=>r.kind==='exam'&&r.scopeKey===scope).sort((a,b)=>b.time-a.time)[0]?.snapshot||null;}
  const safe=hydrateStore(data);if(packStore(safe)===stamp)return true;
  try{
    const recoveryKey=window.CLOUD_SYNC.recoveryKey(),token=window.CLOUD_SYNC.sessionToken();if(!recoveryKey)throw Error('账号状态已变化');
    await window.CLOUD_SYNC_RECOVERY.save(recoveryKey,JSON.parse(stamp));
    if(view!=='home'||isActiveExam()||packStore(S)!==stamp||window.CLOUD_SYNC.sessionToken()!==token)return false;
    if(saveDebounceTimer){clearTimeout(saveDebounceTimer);saveDebounceTimer=null;}
    S=safe;if(BANK_RUNTIME)BANK_RUNTIME.persistCloudStore(S,scopes);else localStorage.setItem(STORE_KEY,packStore(S));
    applyContentTopic();renderHome();return true;
  }catch(error){S=previous;throw error;}
}});

})();
