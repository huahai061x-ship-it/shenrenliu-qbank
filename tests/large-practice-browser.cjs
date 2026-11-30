const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const root=path.resolve('dist'),origin='https://large-practice.test';

async function check(browser,width,height,random){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:width<1024,hasTouch:width<1024,serviceWorkers:'block'});
 try{
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url()),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':u.pathname));
   if(u.origin!==origin||!file.startsWith(root+path.sep))return route.abort();
   try{await route.fulfill({path:file})}catch{await route.fulfill({status:404,body:''})}
  });
  const ready=()=>page.waitForFunction(()=>window.BANK_RUNTIME?.app);
  await page.goto(origin+'/?banks=forming_casting_2026');await ready();
  await page.evaluate(()=>{const s=BANK_RUNTIME.app.getStore(),qs=BANK_RUNTIME.ctx.allQuestions.filter(q=>q.bankId==='forming_casting_2026');s.mastery[qs[0].id]='mastered';s.mastery[qs[1].id]='fuzzy';BANK_RUNTIME.openSelector()});
  assert.match(await page.locator('.bank-choice').filter({hasText:'铸造知识'}).innerText(),/已标记掌握 1 题/);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.evaluate(random=>random?startPracticeBatch(460):startStudy('sequence'),random);
  const count=await page.evaluate(()=>BANK_RUNTIME.app.getSession().items.length);
  assert.equal(count,460);assert.equal(await page.locator('.sheet-item').count(),50);
  if(width<=600)await page.locator('.quick-nav .index-btn').click();
  const selector=page.locator('.sheet-range select');
  await selector.selectOption('9');assert.equal(await page.locator('.sheet-item').count(),10);
  await page.getByRole('button',{name:'定位当前题'}).click();
  assert.equal(await selector.inputValue(),'0');
  await selector.selectOption('8');
  const jump=page.locator('.sheet-item').last();
  assert.match(await jump.getAttribute('aria-label'),/第450题/);
  await jump.click();
  assert.match(await page.locator('.question-position').innerText(),/450\s*\/\s*460/);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  const expected=await page.evaluate(()=>{
   const s=BANK_RUNTIME.app.getSession(),item=s.items[449];
   setAnswer(item.renderType==='multiple'?item.q.answers:item.q.answers[0]);
   checkStudy();nextQ();
   return {paper:s.paperId,ids:s.items.map(x=>x.q.id),answer:item.answer};
  });
  await page.reload();await ready();
  await page.locator('.home-resume').click();
  await page.locator('#recentActivityPicker .resume-banner').first().getByRole('button',{name:'继续上次练习'}).click();
  assert.match(await page.locator('.question-position').innerText(),/451\s*\/\s*460/);
  const restored=await page.evaluate(()=>{const s=BANK_RUNTIME.app.getSession(),item=s.items[449];return {paper:s.paperId,ids:s.items.map(x=>x.q.id),answer:item.answer,checked:item.checked}});
  assert.deepEqual(restored,{...expected,checked:true});
  await page.getByRole('button',{name:'暂停保存，回首页'}).click();
  assert.equal(await page.locator('.home-resume').count(),1);
  assert.deepEqual(errors,[]);console.log('PASS',width,height,random?'random':'sequence');
 }finally{await ctx.close()}
}

(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{for(const [w,h] of [[390,844],[768,1024],[844,390],[1366,900]])await check(b,w,h,w!==768)}finally{await b.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
