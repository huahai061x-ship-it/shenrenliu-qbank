const assert=require('assert/strict'),fs=require('fs'),vm=require('vm'),{boot}=require('./scripts/test-app-harness.cjs');const json=x=>JSON.parse(JSON.stringify(x));
const x=boot({favorites:[12],mastery:{171:'mastered'},history:[{mode:'保留成绩',count:45,score:80}],settings:{quickEntryMigration:'quick-entry-migrated-v2.2.9-fengshen-r3',homeShortcuts:['history','mastery','sequence','search'],quickEntryCustomized:true,allModesOpen:true}}),before=json(x.t.getStore());
assert(x.main.innerHTML.includes('id="luluHomeButton"'));assert(x.main.innerHTML.includes('hero-caption'));const all=x.main.innerHTML.match(/<details class="more-modes[\s\S]*?<\/details>/)[0];assert(!all.includes('学习记录'));assert(!all.includes('507题掌握地图'));assert.deepEqual(json(x.t.getStore().settings.homeShortcuts),['sequence','search','real','specialExam'],'保留仍可用的自定义入口并补足四项');
x.w.openLuluRoom();assert(x.main.innerHTML.includes('噜噜的学习小屋'));for(const t of ['学习记录','掌握地图'])assert(x.main.innerHTML.includes(t));assert.deepEqual(json(x.t.getStore()),before);x.w.openLuluPage('history');x.w.renderHistory('all');assert(x.main.innerHTML.includes('保留成绩'));assert.deepEqual(json(x.t.getStore()),before);x.w.openLuluRoom();x.w.openLuluPage('mastery');assert(x.main.innerHTML.includes('507 题'));assert(x.main.innerHTML.includes('class="map-stop"'));assert(!x.main.innerHTML.includes('class="map-stem"'));x.w.mapMove('browse');assert.equal((x.main.innerHTML.match(/class="map-question"/g)||[]).length,6);assert.deepEqual(json(x.t.getStore()),before);x.w.navHome(true);assert(x.t.getStore().settings.allModesOpen);
x.w.beginRealExam('fillStrong');const session=x.t.getSession(),snapshot=json(x.t.getStore().lastSession);x.w.openLuluRoom();assert.equal(x.t.getSession(),session);assert.deepEqual(json(x.t.getStore().lastSession),snapshot,'不得丢失正在进行的考试');
// Speech lifecycle with a deterministic clock, independently of real time.
let timers=new Map(),serial=0,events={},connected=true;const bubble={textContent:'',quiet:true,classList:{add(){bubble.quiet=true},remove(){bubble.quiet=false}}},doc={hidden:false,querySelector:s=>s==='#luluSpeech'?bubble:s==='#luluHomeButton'?{isConnected:connected}:null,addEventListener:(k,f)=>events[k]=f},ctx={window:{},document:doc,setTimeout:(fn,ms)=>{let id=++serial;timers.set(id,{fn,ms});return id},clearTimeout:id=>timers.delete(id),Math};vm.createContext(ctx);vm.runInContext(fs.readFileSync('lulu.js','utf8'),ctx);ctx.window.LULU.mount();assert(bubble.textContent.includes('点击我'));assert.equal(timers.size,2);const [hideId,hide]=[...timers].find(([,t])=>t.ms===6500);timers.delete(hideId);hide.fn();assert(bubble.quiet);let [scheduledId,scheduled]=[...timers].find(([,t])=>t.ms>=22000);assert(scheduled.ms<=36000);timers.delete(scheduledId);scheduled.fn();assert(ctx.window.LULU.LINES.includes(bubble.textContent));ctx.window.LULU.stop();assert(bubble.quiet);doc.hidden=true;events.visibilitychange();assert.equal(timers.size,0);doc.hidden=false;connected=false;events.visibilitychange();assert.equal(timers.size,0);connected=true;events.visibilitychange();assert.equal(timers.size,2);ctx.window.LULU.stop();assert.equal(timers.size,0);
for(let i=0,last='';i<100;i++){let next=ctx.window.LULU.nextLine();assert.notEqual(next,last);last=next}
const image=fs.readFileSync('lulu-mascot.png');assert(image.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert([4,6].includes(image[25]),'头像必须含透明通道');for(const f of ['lulu.js','lulu-mascot.png']){assert(fs.readFileSync('sw.js','utf8').includes(f));assert(fs.readFileSync('scripts/build-release.mjs','utf8').includes(f))}assert(fs.readFileSync('styles.css','utf8').includes('prefers-reduced-motion'));assert(!fs.readFileSync('lulu.js','utf8').includes('fetch('));console.log('噜噜校验通过：透明头像/主标题布局/两入口移位/自定义快捷项与所有记录保留/考试保护/随机不连说/离开首页与后台停说/离线资源/减少动态支持。');

const speech=fs.readFileSync('lulu.js','utf8');
vm.runInContext(speech,ctx);
const mascot=ctx.window.LULU;
assert.equal(mascot.LINES.length,28);
let lines=Array.from({length:28},()=>mascot.nextLine());
assert.equal(new Set(lines).size,28);
assert.notEqual(mascot.nextLine(),lines.at(-1));
const reactions=new Set();
for(const action of ['tilt','leaf','dip','shake']){
  const seen=new Set();let last;
  for(let i=0;i<4;i++){
    last=mascot.react(action);assert.equal(bubble.textContent,last);seen.add(last);reactions.add(last);
  }
  assert.equal(seen.size,4);assert.notEqual(mascot.react(action),last);
}
assert.equal(reactions.size,16);
assert.equal(mascot.react('unknown'),'');
mascot.stop();
assert.equal(timers.size,0);

const pairBoot=boot(),pairContext=pairBoot.c;
vm.runInContext(fs.readFileSync('forming-comparisons.js','utf8'),pairContext);
const casting='forming_casting_2026',forging='forming_forging_2026';
const question=(bankId,sourceQuestionId,properties={})=>({q:{bankId,sourceQuestionId},correct:true,answer:'示例',...properties});
function earned(...items){
  return pairBoot.t.solvedFormingPair(items);
}
assert(earned(question(casting,5),question(casting,84)));
assert(earned(question(casting,315),question(forging,273)));
for(const variant of [{correct:false},{assisted:true},{confidence:'guess'}])assert(!earned(question(casting,5),question(casting,84,variant)));
assert(!earned(question(casting,5),question(casting,5)));
assert(!earned(question(casting,5),question('another_bank',84)));
assert(!earned(null,{correct:true},question(casting,5)));
const archived=question(casting,84);archived.q.archivedEdition=true;
assert(!earned(question(casting,5),archived));
function settle(items,muted=false){
  pairBoot.w.beginSpecialExam('single');
  const session=pairBoot.t.getSession();
  session.items=session.items.slice(0,items.length);
  for(const [i,row] of items.entries()){
    const item=session.items[i];
    item.q={...item.q,...row.q};
    item.answer=row.answer===''?'':item.q.answers[0];
    item.timeMs=5000;
  }
  pairBoot.t.getStore().settings.eggMuted=muted;
  pairContext.setTimeout=(fn,ms)=>{if(ms===80)fn();return 0;};
  pairBoot.w.submitExam(true);
}
const pairItems=[question(casting,5),question(casting,84)];
settle([...pairItems,question(casting,4,{answer:''})]);
settle(pairItems,true);
assert(!pairBoot.t.getStore().easterEggs.discovered.includes('keenPair'));
settle(pairItems);
assert(pairBoot.t.getStore().easterEggs.discovered.includes('keenPair'));
assert(pairBoot.nodes['#eggBody'].innerHTML.includes('火眼辨双题'));
settle(pairItems);
assert(!pairBoot.nodes['#eggBody'].innerHTML.includes('火眼辨双题'));
pairBoot.w.renderEggAtlas();assert(pairBoot.main.innerHTML.includes('同一份完整试卷里，独立答对一对'));
const eggState=pairBoot.t.getStore().easterEggs;
eggState.recentCopyKeys=['score90-2','score90-3','score90-4','score90-1'];
const copyAPI=pairBoot.w.__V223_TEST__;
assert.equal(copyAPI.pickEggCopy('score90',()=>0).key,'score90-2');
const legacyCopyOrder=['score90-1','score90-2','score90-3','score90-4','score90-1'];
assert.deepEqual(json(copyAPI.sanitizeEggState({recentCopyKeys:legacyCopyOrder}).recentCopyKeys),['score90-2','score90-3','score90-4','score90-1']);
console.log('PASS 首页28句、四种动作16句、真实易混题对及完整交卷/静音/首次发现、结算文案轮换');
