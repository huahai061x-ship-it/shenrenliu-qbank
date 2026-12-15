// Local-only two-browser replay. All requests, including the test SDK, stay inside Playwright.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const {createService,syncRequest,cloudbaseRepository}=require('../cloud/build/sync/index.js');
const {createTestDatabase}=require('./fixtures/cloud-document-db.cjs');
const origin='https://sync.test',root=path.resolve(process.env.CLOUD_TEST_DIST||path.join(__dirname,'../dist'));
const out=process.env.CLOUD_DEVICE_OUTPUT;
if(out)fs.mkdirSync(out,{recursive:true});
const long='sinotruk_culture_2025_official',mixed='forming_casting_2026,forming_forging_2026';
const frames=[[320,740],[390,844],[430,932],[768,1024],[1366,850]];
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const synced=p=>p.waitForFunction(()=>CLOUD_SYNC.connected()&&CLOUD_SYNC.status().startsWith('已同步'));
const ready=p=>p.waitForFunction(()=>window.BANK_RUNTIME?.app&&window.CLOUD_SYNC);
async function capture(p,width,name,selectors=[]){
  const result=await p.evaluate(async selectors=>{
    await document.fonts.ready;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const issues=[];
    if(document.documentElement.scrollWidth>innerWidth+1)issues.push('page overflow');
    for(const selector of selectors){
      const el=document.querySelector(selector),box=el?.getBoundingClientRect();
      if(!box||box.width<1||box.left<-1||box.right>innerWidth+1||el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)issues.push(selector);
    }
    return issues;
  },selectors);
  if(out)await p.screenshot({path:path.join(out,width+'-'+name+'.png'),animations:'disabled'});
  assert.deepEqual(result,[],width+' '+name+' overflow: '+result);
}
async function run(browser,[width,height]){
  const errors=[],calls=[],contexts=[];
  const db=createTestDatabase(),serve=createService(cloudbaseRepository({database:()=>db},'test'));
  let favoriteSaved=false,unchanged=0,changed=0;
  const downloads={};
  const identity={uid:'synthetic-reader-'+width,email:'local.sync.device.check.'+width+'@qq.com',isAnonymous:false};
  const token='local-only-token';
  async function open(w,h,banks){
    const ctx=await browser.newContext({viewport:{width:w,height:h},hasTouch:w<1200,isMobile:w<1200,serviceWorkers:'block'});
    contexts.push(ctx);
    const device=contexts.length===1?'original':'peer';
    let phase='preview';
    await ctx.addInitScript({path:path.join(__dirname,'fixtures/cloud-sync-local-sdk.js')});
    await ctx.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==origin)return route.abort();
      if(url.pathname.startsWith('/__test/')){
        const data=request.postDataJSON();
        if(url.pathname==='/__test/send'&&data.email===identity.email)return route.fulfill({json:{id:'test'}});
        if(url.pathname==='/__test/verify'&&data.id==='test'&&data.code==='654321')return route.fulfill({json:{user:identity,token}});
        if(url.pathname!=='/__test/sync'||request.headers().authorization!=='Bearer '+token)return route.abort();
        try{
          const result=await serve(syncRequest(data),identity);
          calls.push(data.action);
          if(data.action==='getBlobs'){
            const stage=device+'-'+phase;
            downloads[stage]=(downloads[stage]||0)+1;
          }
          if(result.delta){
            if(result.records.length)changed++;
            else unchanged++;
          }
          if(data.action==='push')result.results?.forEach((r,i)=>{
            const op=data.operations[i];
            if(op.field==='favorite'&&r.status==='accepted')favoriteSaved=op.value===true;
          });
          return route.fulfill({json:{ok:true,...result}});
        }catch(e){errors.push(e.message);return route.fulfill({json:{ok:false,error:e.message}})}
      }
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
      if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.fulfill({status:404,body:''});
      return route.fulfill({path:file});
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(origin+'/?banks='+banks);
    await ready(p);
    await p.evaluate(()=>CLOUD_SYNC.open());
    const form=p.locator('#cloudAccountDialog');
    await form.locator('#cloudEmail').fill(identity.email);
    await form.locator('[data-action="send"]').click();
    await form.locator('#cloudCode').fill('654321');
    await form.locator('[data-action="verify"]').click();
    const approve=form.locator('[data-action="approve"]');
    await approve.waitFor();
    phase='approve';
    await approve.click();
    await synced(p);
    phase='connected';
    await button(form,'关闭').click();
    return p;
  }
  try{
    const p=await open(width,height,long);
    assert.match(await p.locator('.hero-bank-picker').innerText(),/中国重汽企业文化正式题库/);
    await capture(p,width,'home',['.hero-bank-picker','#cloudAccountButton']);
    await p.goto(origin+'/?banks='+mixed);
    await ready(p);
    await synced(p);
    assert.deepEqual(await p.evaluate(()=>BANK_RUNTIME.scopeBankIds().sort()),mixed.split(','));
    await capture(p,width,'mixed',['.hero-bank-picker','#cloudAccountButton']);
    await p.evaluate(()=>{startStudy('sequence');revealStudyOptions()});
    await p.locator('.options .option').first().click();
    await button(p,'提交答案').click();
    await p.locator('.immediate-feedback').waitFor();
    const fav=p.locator('[data-favorite-for]').first();
    await fav.evaluate(e=>e.scrollIntoView({block:'center'}));
    await capture(p,width,'before-favorite',['[data-favorite-for]','button[onclick^="openBugFeedback"]']);
    await fav.click();
    assert.equal(await fav.getAttribute('aria-pressed'),'true');
    await fav.evaluate(e=>e.scrollIntoView({block:'center'}));
    await capture(p,width,'graded',['[data-favorite-for]']);
    await button(p,'反馈本题问题').click();
    await p.locator('#bugFeedbackDialog[open]').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('#bugFeedbackDialog[open]').waitFor({state:'hidden'});
    for(let i=0;i<100&&!favoriteSaved;i++)await new Promise(r=>setTimeout(r,50));
    assert(favoriteSaved,'collect should be uploaded without waiting for the ordinary batch interval');
    await synced(p);
    const saved=await p.evaluate(()=>{const s=BANK_RUNTIME.app.getSession();return {id:s.paperId,first:s.items[0].q.id,answer:s.items[0].answer}});
    assert(saved.answer);
    await p.context().setOffline(true);
    await p.waitForFunction(()=>!navigator.onLine);
    const before=calls.length;
    if(width<=600)await p.locator('.quick-nav .index-btn').click();
    const range=p.locator('.sheet-range select');
    await range.selectOption('1');
    await button(p,'定位当前题').click();
    assert.equal(await range.inputValue(),'0');
    await capture(p,width,'sheet',['.sheet-item']);
    await p.locator('.sheet-item').nth(2).click();
    await p.waitForFunction(()=>document.querySelector('.question-position')?.innerText.match(/3\s*\//));
    await button(p,'暂停保存，回首页').click();
    await p.locator('.home-resume').waitFor();
    await p.waitForFunction(id=>BANK_RUNTIME.app.getStore().recentSessions.some(r=>r.id===id&&r.snapshot.current===2),saved.id);
    await p.waitForFunction(()=>document.querySelector('#cloudAccountButton')?.dataset.syncState==='pending');
    assert.equal(calls.length,before,'offline pause must not send requests');
    await p.locator('.home-resume').click();
    await capture(p,width,'resume',['.resume-banner .primary']);
    await button(p.locator('#recentActivityPicker'),'关闭').click();
    await p.context().setOffline(false);
    await p.waitForFunction(()=>navigator.onLine);
    await synced(p);
    assert(calls.slice(before).includes('push'),'online recovery should automatically push progress');
    const peer=await open(width<1000?1366:390,844,mixed);
    await peer.locator('.home-resume').click();
    await button(peer.locator('#recentActivityPicker'),'继续上次练习').click();
    await peer.locator('.question-position').waitFor();
    assert.match(await peer.locator('.question-position').innerText(),/3\s*\//);
    const restored=await peer.evaluate(()=>{const s=BANK_RUNTIME.app.getSession();return {id:s.paperId,first:s.items[0].q.id,answer:s.items[0].answer,favorite:BANK_RUNTIME.app.getStore().favorites.includes(s.items[0].q.id)}});
    assert.deepEqual(restored,{...saved,favorite:true});
    await capture(peer,width,'other-device',['.question-position']);
    if(width===390){
      await p.setViewportSize({width:844,height:390});
      await capture(p,width,'landscape',['.hero-bank-picker','#cloudAccountButton']);
    }
    // The other device can change a single favorite without disturbing the original answer.
    await peer.locator('.quick-nav button').filter({hasText:'上一题'}).click();
    await peer.locator('.quick-nav button').filter({hasText:'上一题'}).click();
    const peerFavorite=peer.locator('[data-favorite-for]').first();
    assert.equal(await peerFavorite.getAttribute('aria-pressed'),'true');
    await peerFavorite.click();
    for(let i=0;i<100&&favoriteSaved;i++)await new Promise(r=>setTimeout(r,50));
    assert(!favoriteSaved,'removing the favorite should sync promptly');
    await p.reload();
    await ready(p);
    await synced(p);
    await p.waitForFunction(id=>!BANK_RUNTIME.app.getStore().favorites.includes(id),saved.first);
    assert.equal(await p.evaluate(id=>BANK_RUNTIME.app.getStore().recentSessions.find(r=>r.id===id)?.snapshot.session.items[0].answer,saved.id),saved.answer);
    assert.deepEqual(errors,[]);
    assert(unchanged>0,'unchanged pulls should use the saved checkpoint');
    assert(changed>0,'peer changes should arrive through a delta pull');
    assert((downloads['peer-preview']||0)>0&&downloads['peer-preview']<=12,'batch the initial progress download');
    assert((downloads['original-connected']||0)<=2,'only download the changed blocks after reload');
    return {width,height,calls:calls.reduce((acc,c)=>{acc[c]=(acc[c]||0)+1;return acc},{}),unchanged,changed,downloads,cost:db.cost,crossDeviceResume:true};
  }catch(e){
    const p=contexts.at(-1)?.pages()[0];
    if(p&&!p.isClosed()){
      if(out)await p.screenshot({path:path.join(out,width+'-failure.png')});
      console.error(width,errors,await p.evaluate(()=>[window.CLOUD_SYNC?.status(),document.body.innerText.slice(0,450)]));
    }
    throw e;
  }finally{for(const ctx of contexts)await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_BIN||undefined});
  try{
    const results=[];
    for(const frame of frames){const result=await run(browser,frame);console.log(result);results.push(result)}
    if(out)fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({engine:browser.version(),results},null,2));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
