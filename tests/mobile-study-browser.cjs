const assert=require('node:assert/strict'), fs=require('fs'), path=require('path'), {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const dest=process.env.QBANK_SCREENSHOTS, root=path.resolve(__dirname,'../dist'), site='https://study.test', errors=[];
if(dest)fs.mkdirSync(dest,{recursive:true});
async function open(browser,w=390,h=844,banks='forming_casting_2026',init){
const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:w<1200,isMobile:w<1200,serviceWorkers:'block'});
p.setDefaultTimeout(8500);p.on('pageerror',e=>errors.push(e.message));
await p.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));if(init)await p.addInitScript(init);
await p.route('**/*',async r=>{let url=new URL(r.request().url()),f=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(url.origin!==site||!f.startsWith(root+path.sep))return r.abort();try{await r.fulfill({path:f})}catch{await r.fulfill({status:404,body:''})}});
await p.goto(site+'/?banks='+banks);await p.waitForFunction(()=>window.BANK_RUNTIME?.app);return p}
async function run(fn){const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});try{await fn(browser);assert.deepEqual(errors,[])}finally{await browser.close()}}
async function snap(p,name){if(dest)await p.screenshot({path:dest+'/'+name+'.png'})}
async function sensor(p,w){
 const scene=p.locator('.lulu-scene'),button=p.locator('#luluMotionButton');
 await p.waitForSelector('.lulu-scene[data-live]');
 await button.click();
 assert.equal(await button.getAttribute('aria-pressed'),'true');
 const emit=x=>p.evaluate(x=>window.dispatchEvent(new DeviceMotionEvent('devicemotion',{accelerationIncludingGravity:{x,y:0,z:9.8},rotationRate:{alpha:0,beta:20,gamma:0},acceleration:{x,y:0,z:0}})),x);
 await emit(0);await emit(4);
 await p.waitForSelector('.lulu-scene[data-lean]');await p.waitForTimeout(250);
 console.log(w,await scene.evaluate(e=>[getComputedStyle(e.querySelector('.lulu-figure')).rotate,getComputedStyle(e.querySelector('.lulu-gaze')).opacity]));
 await snap(p,'tilt'+w);
 await emit(12);await p.waitForSelector('.lulu-scene[data-startled]');await p.waitForTimeout(150);await snap(p,'shake'+w);
 await button.click();assert.equal(await scene.getAttribute('data-lean'),null);
 await emit(-12);assert.equal(await scene.getAttribute('data-startled'),null);
 await p.evaluate(()=>DeviceMotionEvent.requestPermission=async()=>'denied');
 await button.click();assert.equal(await button.getAttribute('aria-pressed'),'false');
 assert.match(await p.locator('#luluTouchHint').innerText(),/未获/);
 await p.emulateMedia({reducedMotion:'reduce'});await button.click();
 assert.equal(await button.getAttribute('aria-pressed'),'false');
 await p.emulateMedia({reducedMotion:'no-preference'});
}
async function more(b){
 const p=await open(b,390,844,'forming_casting_2026,forming_forging_2026');
 await p.evaluate(()=>openSettings());
 assert.equal(await p.locator('#settingsModal .shortcutSetting').count(),0);
 const note=p.locator('.account-policy-note');
 assert.equal(await note.evaluate(d=>d.open),false);await note.locator('summary').click();assert(await note.locator('p').first().isVisible());
 await note.locator('summary').click();await snap(p,'settings');
 await p.locator('#themeSetting').selectOption('dark');
 await p.locator('#settingsModal [onclick="saveSettings()"]').click();
 await p.locator('[onclick="openShortcutSettings()"]').first().click();
 await p.waitForSelector('.toast',{state:'detached'});await snap(p,'editor');
 const entries=p.locator('#shortcutModal .shortcutSetting');
 assert.equal(await entries.count(),4);
 const old=await entries.evaluateAll(e=>e.map(x=>x.value));
 await entries.nth(0).selectOption(old[1]);await entries.nth(1).selectOption(old[0]);await p.locator('#shortcutModal [onclick="saveShortcuts()"]').click();
 assert.equal(await p.evaluate(()=>__V22_TEST__.getStore().settings.homeShortcuts[0]),old[1]);
 await p.waitForSelector('.toast',{state:'detached'});await p.evaluate(()=>{openLuluRoom();openLuluPage('mastery')});await snap(p,'banks');
 assert.equal(await p.locator('.map-stop').count(),2);
 await p.locator('.map-stop').last().click();assert(await p.locator('.map-stop').count()>2);await snap(p,'mixed');
 await p.locator('.map-stop').first().click();await p.locator('.map-pages button').last().click();
 const key=await p.locator('.map-question .map-stem').first().innerText();
 await p.locator('.map-question').first().click();
 await p.getByRole('button',{name:'返回来源'}).first().click();
 assert.equal(await p.locator('.map-question .map-stem').first().innerText(),key);
 await p.locator('.map-summary button').last().click();
 assert.equal(await p.locator('.map-detail h3').innerText(),'全部题目');
 for(const title of ['返回地图','返回全部题库','返回噜噜小屋'])await p.getByRole('button',{name:title,exact:true}).first().click();
 assert.match(await p.locator('#main h2').first().innerText(),/小屋/);
 await p.close();
}
async function favorites(b){
 const p=await open(b);
 await p.evaluate(()=>{
  const qs=BANK_RUNTIME.allQuestions.filter(q=>q.bankId==='forming_forging_2026').slice(0,7);
  qs.forEach(q=>toggleFav(q.id));
  renderFavoriteBook();
 });
 assert.equal(await p.locator('.favorite-questions .map-question').count(),6);
 await p.waitForSelector('.toast',{state:'detached'});
 await p.locator('.map-pages .btn').last().click();
 assert.equal(await p.locator('.favorite-questions .map-question').count(),1);
 const row=p.locator('.favorite-questions .map-stem').first(),stem=await row.innerText();
 await row.click();
 await p.waitForURL(/banks=forming_forging_2026/);
 const favorite=p.locator('[data-favorite-for]').first();
 await favorite.waitFor();assert.equal(await favorite.getAttribute('aria-pressed'),'true');
 await p.getByRole('button',{name:'返回来源'}).first().click();
 await p.waitForURL(/banks=forming_casting_2026/);
 assert.equal(await row.innerText(),stem);
 assert.equal(await p.locator('.favorite-questions .map-question').count(),1);
 await p.close();console.log('PASS favorites across banks')
}
async function layouts(browser){
 await favorites(browser);
 for(const [w,h] of [[390,844],[320,700],[430,900],[768,1024],[844,390],[1366,830]]){
  const p=await open(browser,w,h);
  const check=async name=>{
   await p.waitForTimeout(220);
   const bad=await p.evaluate(()=>{
    const controls=document.querySelectorAll('button:not(.map-stop,.lulu-button),select,h2,.map-stop strong,.brand,.top-actions');
    return [document.documentElement.scrollWidth-innerWidth,...Array.from(controls).filter(b=>{
     const r=b.getBoundingClientRect();
     return b.offsetWidth&&(b.scrollWidth>b.clientWidth+2||r.right>innerWidth+1||r.left< -1)
    }).map(b=>b.className+' '+b.textContent.slice(0,10))]
   });
   assert.deepEqual(bad,[0],w+' '+name+': '+bad);
   await snap(p,name+w);
  };
  await check('home');
  assert.equal(await p.locator('.latest-entry-link').count(),0);
  assert.equal(await p.locator('.personal-entry').count(),1);
  assert(await p.locator('.topbar .brand').evaluate(b=>b.offsetHeight<75));
  const [account,update]=await Promise.all(['#cloudAccountButton','#siteUpdateButton'].map(s=>p.locator(s).boundingBox()));
  assert(Math.abs(account.y-update.y)<3);
  if(w===390||w===768)await sensor(p,w);
  if(w===1366)assert(await p.locator('#luluMotionButton').isHidden());
  await p.evaluate(()=>{
   const b=document.querySelector('#cloudAccountButton');
   b.dataset.syncState='syncing';
   b.querySelector('.cloud-account-identity').textContent='very.long.account@example.com';
   b.querySelector('.cloud-account-state').textContent='同步中';
  });
  await check('email');
  await p.evaluate(()=>{renderRealExamSetup();beginRealExam();scrollTo(0,0)});
  await p.waitForTimeout(160);await p.evaluate(()=>scrollTo(0,0));await check('exam');
  assert(await p.locator('.question-session-header').evaluate(b=>b.offsetHeight<115));
  const fav=p.locator('[data-favorite-for]').first();
  assert.match(await fav.innerText(),/收藏至错题本/);await fav.click();
  assert.equal(await fav.getAttribute('aria-pressed'),'true');
  await p.evaluate(()=>{
   const s=window.__V22_TEST__.getSession();
   s.items.forEach((i,n)=>{
    const wrong=i.q.options.find(o=>!i.q.answers.includes(o));
    i.answer=n===1?(i.renderType==='multiple'?[wrong||i.q.options[0]]:wrong):n===2?null:i.renderType==='multiple'?[...i.q.answers]:i.q.answers[0];
   });
   submitExam(true);closeEasterEgg()
  });
  await p.waitForSelector('.toast',{state:'detached'});
  assert.deepEqual(await p.locator('.result-group>summary').allTextContents(),['答错 · 1题','答对 · 48题','未作答 · 1题']);
  await check('result');
  await p.locator('.review-actions .primary').click();
  const detail=p.locator('#graded-0 .graded-explanation');
  await detail.locator('summary').first().click();await detail.evaluate(el=>el.scrollIntoView());
  await p.evaluate(()=>scrollBy(0,-100));await check('graded');
  await p.evaluate(()=>{navHome(true);renderRealExamSetup();openExamHistory('real')});await check('history');
  await p.evaluate(()=>navHome(true));await p.locator('.notebook-entry').click();await check('wrong');
  await p.locator('.book-tabs button').last().click();await check('fav');
  assert.equal(await p.locator('.favorite-questions .map-question').count(),1);
  assert.deepEqual(await p.locator('.book-tabs button').allTextContents(),['错题 1','收藏的题目 1']);
  await p.evaluate(()=>{navHome(true);openLuluRoom();openLuluPage('mastery')});await check('map');
  assert.equal(await p.locator('.map-stop').count(),6);
  assert.equal(await p.locator('.map-question').count(),0);
  await p.locator('.map-stop').first().click();await check('detail');
  assert.equal(await p.locator('.map-question').count(),6);
  await p.close();console.log('PASS',w,h)
 }
}
run(async browser=>{await more(browser);await layouts(browser)});
