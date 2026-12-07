const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  for(const width of [320,390,430,768,1366]){
   const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   await ctx.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));
   await ctx.route('**/*',r=>{
    const url=new URL(r.request().url()),file=path.resolve('dist','.'+(url.pathname==='/'?'/index.html':url.pathname));
    return url.hostname==='study.test'&&fs.existsSync(file)?r.fulfill({path:file}):r.abort();
   });
   const page=await ctx.newPage(),ready=()=>page.waitForFunction(()=>window.BANK_RUNTIME?.app),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('https://study.test/?banks=forming_casting_2026');await ready();
   // Fill the origin's actual Web Storage quota, leaving 180k characters for new progress.
   await page.evaluate(()=>{
    let lo=0,hi=6*1024*1024;
    while(hi-lo>100){const n=Math.floor((lo+hi)/2);try{localStorage.setItem('test-quota','x'.repeat(n));lo=n}catch(e){if(e.name!=='QuotaExceededError')throw e;hi=n}}
    localStorage.setItem('test-quota','x'.repeat(Math.max(0,lo-180000)));
   });
   await page.evaluate(()=>{startStudy('random');const s=BANK_RUNTIME.app.getSession();const i=s.items.findIndex((x,n)=>n>0&&x.q.type==='single'&&x.q.analysis?.topic);jumpQ(i);chooseOption(0);showExplanation();window.savedIndex=i});
   const font=await page.locator('.option-analysis li span').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
   assert(font>=16);
   const output=process.env.TRAINING_TEST_OUTPUT;
   if(output){fs.mkdirSync(output,{recursive:true});await page.locator('.structured-explanation').screenshot({path:path.join(output,'analysis-'+width+'.png')})}
   const expected=await page.evaluate(()=>{const s=BANK_RUNTIME.app.getSession();return {ids:s.items.map(i=>i.q.id),answer:s.items[savedIndex].answer,order:s.items[savedIndex].optionOrder,index:savedIndex}});
   assert.equal(expected.ids.length,460);

   await page.getByRole('button',{name:'暂停保存，回首页',exact:true}).click();await page.locator('.home-content').waitFor();
   const compact=await page.evaluate(()=>{const raw=localStorage.getItem(BANK_CORE.KEY);return {codec:JSON.parse(raw).codec,size:raw.length,plain:JSON.stringify(BANK_CORE.decodeStored(JSON.parse(raw))).length}});
   assert.equal(compact.codec,'zlib');
   await page.reload();await ready();
   await page.locator('.home-resume').click();await page.locator('.recent-activities button[onclick^="resumeSavedActivity"]').first().click();
   const restored=await page.evaluate(index=>{const s=BANK_RUNTIME.app.getSession();return {ids:s.items.map(i=>i.q.id),answer:s.items[index].answer,order:s.items[index].optionOrder,index}},expected.index);
   assert.deepEqual(restored,expected);assert.equal(parseInt(await page.locator('.question-position').innerText()),expected.index+1);
   await page.evaluate(()=>{navHome(true);renderPracticeSetup('random')});
   await page.evaluate(()=>startStudy('random'));await page.getByRole('button',{name:'返回上一页',exact:true}).click();
   assert.equal(await page.locator('.question-card').count(),0);
   await page.evaluate(()=>localStorage.removeItem('test-quota'));
   await page.evaluate(()=>{
    const C=STUDY_PLAN_CORE,d=C.today(),y=C.add(d,-1),keys=QUESTION_BANK.slice(0,8).map(C.questionKey);
    let p=C.create({id:'plan_ordercheck',keys,start:y,end:C.add(d,2),dailyNew:3});
    p=C.record(p,{key:keys[0],id:'test_event_01',rating:'remembered',at:Date.parse(y+'T12:00:00+08:00')});
    BANK_RUNTIME.app.getStore().learningPlans={[p.id]:p};STUDY_PLANS.detail(p.id);
   });
   await page.getByLabel('学习顺序').selectOption('new');
   if(output)await page.screenshot({path:path.join(output,'plan-'+width+'.png')});
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   await page.locator('.plan-day summary').first().click();assert.match(await page.locator('.plan-day[open] li').first().innerText(),/顺延/);
   await page.locator('.plan-day summary').first().click();
   await page.getByRole('button',{name:/开始今天的学习/}).click();
   assert(await page.evaluate(()=>BANK_RUNTIME.app.getSession().items[0].q.id===QUESTION_BANK[1].id));
   const durable=await page.evaluate(()=>{
    if(!retryLocalSave())throw Error('initial checkpoint failed');
    const key=BANK_CORE.KEY,before=localStorage.getItem(key),write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k===key)throw new DOMException('test quota','QuotaExceededError');return write.call(this,k,v)};
    jumpQ(1);setAnswer('unsaved choice');retryLocalSave();return before;
   });
   const exit=page.locator('#deviceStorageDialog').getByRole('button',{name:'不保存，回首页',exact:true});
   page.once('dialog',d=>d.dismiss());await exit.click();
   assert(await exit.isVisible(),'取消退出后仍能导出或继续');
   page.once('dialog',d=>d.accept());await exit.click();await page.locator('.home-content').waitFor();
   assert.equal(await page.evaluate(()=>localStorage.getItem(BANK_CORE.KEY)),durable);
   await page.reload();await ready();
   await page.evaluate(()=>startStudy('sequence'));
   page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'不保存，回首页',exact:true}).click();
   assert(await page.locator('.home-content').isVisible(),'题目页可显式退出');
   console.log({width,font,before:compact.plain,compressed:compact.size});assert.deepEqual(errors,[]);await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
