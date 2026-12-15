const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const root = path.resolve('dist'), origin='https://interaction.test';

async function checkQuestionBoxes(page) {
  await page.goto(origin+'/?banks=forming_casting_2026');
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(()=>{startStudy('sequence');setThinkBeforeSelect(false)});
  const sheet=page.locator('#answerPanel');
  const controls=page.locator('.is-graded button.btn');
  async function measure(buttons) {
    const sizes=await buttons.evaluateAll(nodes=>nodes.map(el=>{
      const rect=el.getBoundingClientRect(), range=document.createRange();
      range.selectNodeContents(el);
      const text=range.getBoundingClientRect();
      return {label:el.textContent,w:rect.width,h:el.offsetHeight,x:rect.x,y:rect.y,
        dx:Math.abs(text.left+text.right-rect.left-rect.right)/2,
        dy:Math.abs(text.top+text.bottom-rect.top-rect.bottom)/2,
        inset:Math.min(text.left-rect.left,rect.right-text.right,text.top-rect.top,rect.bottom-text.bottom)};
    }));
    for(const s of sizes)assert(s.h>=44&&s.inset>=1&&s.dx<=3&&s.dy<=3,JSON.stringify(s));
    return sizes;
  }
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});
    await page.locator('.quick-nav .index-btn').tap();
    await sheet.locator('.sheet-range select').selectOption('8');
    await sheet.locator('.sheet-item').filter({hasText:/^401$/}).first().waitFor();
    await sheet.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
    const header=await measure(sheet.locator('.answer-panel-head .btn'));
    assert.equal(header.length,2);
    assert.equal(header[0].h,header[1].h);
    await sheet.locator('.answer-panel-close').tap();
    await page.locator('#answerPanel.open').waitFor({state:'detached'});
  }
  await page.evaluate(()=>{
    const i=BANK_RUNTIME.app.getSession().items.findIndex(item=>item.q.sourceQuestionId===183);
    if(i<0)throw Error('铸造原题183缺失');
    jumpQ(i);
    document.querySelector('.option').click();
    checkStudy();
  });
  await controls.first().waitFor();
  for(const width of [320,390,430,600,601,768,844,1366]){
    await page.setViewportSize({width,height:844});
    for(let n=0;n<2;n++){
      const sizes=await measure(controls);
      assert.equal(sizes.length,3);
      const [source,feedback,favorite]=sizes;
      assert.equal(feedback.y,favorite.y);
      assert(Math.abs(feedback.w-favorite.w)<1&&feedback.x+feedback.w<favorite.x);
      assert.equal(source.h,feedback.h);
      assert.equal(feedback.h,favorite.h);
      if(source.y===feedback.y)assert(Math.abs(source.w-feedback.w)<1&&source.x+source.w<feedback.x);
      else assert(source.y+source.h<feedback.y);
      await controls.last().evaluate(el=>el.click());
    }
  }
}

async function checkGlassNavigation(page, cdp) {
  const defaultTransparency = [{name:'prefers-reduced-transparency',value:'no-preference'}];
  await cdp.send('Emulation.setEmulatedMedia',{features:defaultTransparency});
  const nav = page.locator('.quick-nav');
  const next = nav.locator('.primary');
  const counter = nav.locator('.index-btn');
  const sheet = page.locator('#answerPanel');
  const header = page.locator('#settingsModal .modal-head');
  const blur = el => el.evaluate(node => getComputedStyle(node).backdropFilter);
  async function screenshot(name) {
    if (!process.env.FORMING_SCREENSHOTS) return;
    await fs.mkdir(process.env.FORMING_SCREENSHOTS, {recursive:true});
    await page.screenshot({path:path.join(process.env.FORMING_SCREENSHOTS, name+'.png')});
  }
  await page.reload();
  await page.waitForFunction(() => !!window.BANK_RUNTIME?.app);
  await page.evaluate(() => {startStudy('sequence'); setReciteAnswerMode('always')});
  for (const width of [320,390,430,768,1366]) {
    await page.setViewportSize({width,height:844});
    await page.waitForFunction(w => matchMedia('(width: '+w+'px)').matches,width);
    if (width>600) {
      await page.evaluate(() => toggleDesktopSheet(false));
      await sheet.waitFor({state:'visible'});
      assert.equal(await blur(sheet),'none');
    } else {
      assert(await nav.isVisible());
      assert.equal(await nav.evaluate(el=>getComputedStyle(el).borderRadius),'32px');
      for (const btn of await nav.getByRole('button').all()) {
        const box = await btn.boundingBox();
        assert(box.width>=44 && box.height>=44);
      }
    }
    await screenshot('glass-reading-'+width);
  }
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(() => matchMedia('(width: 390px)').matches);
  await page.evaluate(() => {openSettings(); document.querySelector('#themeSetting').value='dark'; saveSettings()});
  await page.evaluate(() => {startStudy('sequence'); setReciteAnswerMode('always')});
  for (let i=0;i<10;i++) await next.tap();
  assert.match(await counter.innerText(),/\b11\s*\//);
  const explanation = page.locator('.structured-explanation').first();
  await explanation.waitFor();
  // Let the final tap position the new question before simulating the reader's scroll.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => {
    window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
    resolve();
  })));
  const readingBox = await explanation.boundingBox();
  assert(readingBox.y + readingBox.height <= (await nav.boundingBox()).y);
  await screenshot('glass-reading-dark-390');
  const box = await next.boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.quick-nav .primary')).scale==='0.98');
  assert.equal(await next.evaluate(el => getComputedStyle(el).transform),'none');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
  await counter.tap();
  await sheet.waitFor();
  assert.match(await blur(sheet),/blur/);
  await screenshot('glass-sheet-dark-390');
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  assert.equal(await blur(sheet),'none');
  assert.equal(await blur(nav),'none');
  await sheet.locator('.answer-panel-close').tap();
  await page.evaluate(() => openSettings());
  assert.equal(await blur(header),'none');
  await cdp.send('Emulation.setEmulatedMedia',{features:defaultTransparency});
  assert.match(await blur(header),/blur/);
  await screenshot('glass-settings-dark-390');
}

async function checkNativeChoiceLabels(page,cdp) {
  await page.reload();
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(()=>BANK_RUNTIME.openSelector());
  const row=page.locator('#bankDialog .bank-choice').first(),box=row.locator('input');
  await row.scrollIntoViewIfNeeded();
  await box.evaluate(el=>{el.dataset.changes='0';el.addEventListener('change',()=>el.dataset.changes=String(+el.dataset.changes+1))});
  const changes=()=>box.getAttribute('data-changes');
  const checked=await box.isChecked(),bounds=await row.boundingBox(),x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
  const point=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[{x,y}]});
  const end=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const color=()=>row.evaluate(el=>getComputedStyle(el).backgroundColor);
  const rest=await color();
  await point('touchStart',x,y);
  assert.notEqual(await color(),rest);
  assert.equal(await box.isChecked(),checked);
  assert.equal(await changes(),'0');
  await end();
  assert.equal(await box.isChecked(),!checked);assert.equal(await changes(),'1');
  await box.focus();await page.keyboard.down('Space');
  assert.equal(await row.getAttribute('data-pressing'),'');assert.equal(await box.isChecked(),!checked);
  await page.keyboard.up('Space');
  assert.equal(await row.getAttribute('data-pressing'),null);assert.equal(await box.isChecked(),checked);assert.equal(await changes(),'2');
  await point('touchStart',bounds.x+bounds.width-2,y);
  await point('touchMove',bounds.x+bounds.width+3,y);
  await end();
  assert.equal(await box.isChecked(),checked);assert.equal(await changes(),'2');
  await box.tap();assert.equal(await changes(),'3');
  await page.evaluate(()=>{document.querySelector('#bankDialog').close();STUDY_PLANS.createForm();document.querySelector('#planForm details').open=true;STUDY_PLANS.filter()});
  const list=page.locator('#planQuestions'),planRow=list.locator('label').nth(1),planBox=planRow.locator('input');
  await list.evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.scrollTop=0});
  const initial=await planBox.isChecked(),rect=await planRow.boundingBox(),px=rect.x+rect.width/2,py=rect.y+rect.height/2;
  await point('touchStart',px,py);
  assert.equal(await planRow.getAttribute('data-pressing'),'');
  for(const offset of [10,30,60,90])await point('touchMove',px,py-offset);
  await end();
  assert.equal(await planRow.getAttribute('data-pressing'),null);assert.equal(await planBox.isChecked(),initial);
  await page.waitForFunction(()=>document.querySelector('#planQuestions').scrollTop>0);
}

async function checkTouchChoicePreview(page,cdp) {
  const index=await page.evaluate(()=>{
    const i=BANK_RUNTIME.app.getSession().items.findIndex(item=>item.renderType==='multiple'&&item.q.options.length>=4);
    jumpQ(i);return i;
  });
  assert(index>=0);
  const options=page.locator('.options .option');
  const start=(x,y)=>cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  const move=(x,y)=>cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
  const end=()=>cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  const paint=button=>button.evaluate(b=>[getComputedStyle(b).backgroundColor,getComputedStyle(b.querySelector('.letter')).backgroundColor]);
  const answers=()=>page.evaluate(i=>BANK_RUNTIME.app.getSession().items[i].answer||[],index);

  for(const n of [0,1,2,0,3,2,3,1]){
    const button=options.nth(n),before=await answers(),previous=await paint(button);
    await button.scrollIntoViewIfNeeded();
    const r=await button.boundingBox();
    await start(r.x+r.width/2,r.y+r.height/2);
    const preview=await paint(button);
    assert.notDeepEqual(preview,previous);
    assert.deepEqual(await answers(),before,'按下期间不能先改答案');
    assert.equal(await button.getAttribute('aria-pressed'),String(await button.evaluate(b=>b.classList.contains('selected'))));
    await end();
    assert.deepEqual(await paint(button),preview,'松手确认时颜色应当连续');
    assert.equal(await button.getAttribute('data-choice-preview'),null);
    assert.notDeepEqual(await answers(),before);
  }
  assert.deepEqual(await answers(),[]);
  const first=options.first();
  await first.scrollIntoViewIfNeeded();
  const r=await first.boundingBox(),cy=r.y+r.height/2;
  const before=await paint(first);
  // A short drag just outside the edge can remain under the browser's own tap slop.
  await start(r.x+r.width-2,cy);
  await move(r.x+r.width+3,cy);
  await end();
  assert.deepEqual(await paint(first),before);
  assert.deepEqual(await answers(),[]);
  await start(r.x+r.width/2,cy);
  await page.waitForTimeout(550);
  await move(r.x+r.width/2,cy-55);
  await end();
  assert.equal(await first.getAttribute('data-choice-preview'),null);
  assert.deepEqual(await answers(),[],'长按后滑动不能记为作答');
  // Neither a cancelled gesture nor its cleanup may consume the next real tap.
  await first.tap();assert.equal((await answers()).length,1);
  await first.focus();await page.keyboard.press('Space');assert.deepEqual(await answers(),[]);
  await page.evaluate(()=>jumpQ(0));
}

async function checkRevealedChoices(page,cdp) {
  const press=async button=>{
    await button.scrollIntoViewIfNeeded();
    const r=await button.boundingBox();
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
  };
  const finish=type=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:[]});
  const marker=button=>button.locator('.letter').evaluate(e=>getComputedStyle(e).backgroundColor);
  for(const mode of ['always','manual']){
    await page.evaluate(mode=>{
      startStudy('sequence');
      const s=BANK_RUNTIME.app.getSession();
      jumpQ(s.items.findIndex(i=>i.q.type==='multiple'&&i.q.answers.length<i.q.options.length));
      setThinkBeforeSelect(false);setReciteAnswerMode(mode);
      if(mode==='manual')showExplanation();
    },mode);
    const wrong=page.locator('.options .option:not(.correct)').first(),right=page.locator('.options .correct').first();
    const neutral=await marker(wrong),green=await right.evaluate(e=>getComputedStyle(e).backgroundColor);
    for(const b of [wrong,right]){
      const grade=b.locator('.option-result'),text=await grade.textContent();
      await press(b);
      assert.notEqual(await marker(b),neutral,'已显示答案也应有即时选择反馈');
      assert.equal(await grade.textContent(),text,'按住时保留已确认的对错标记');
      assert.equal(await b.getAttribute('aria-pressed'),'false');
      if(b===right)assert.equal(await b.evaluate(e=>getComputedStyle(e).backgroundColor),green);
      const selected=await marker(b);
      await finish('touchEnd');
      assert.equal(await marker(b),selected);
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      assert.match(await grade.textContent(),b===right?/正确选项/:/你的选择/);
      await press(b);assert.equal(await marker(b),neutral);
      await finish('touchCancel');assert.equal(await marker(b),selected);
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      await b.tap();assert.equal(await marker(b),neutral);
      assert.equal(await grade.textContent(),text);
    }
    await page.evaluate(()=>pauseAndSave());
  }
  await page.evaluate(()=>{
    startStudy('sequence');
    const s=BANK_RUNTIME.app.getSession();
    jumpQ(s.items.findIndex(i=>i.renderType==='single'));revealStudyOptions();
  });
  const opts=page.locator('.options .option'),a=opts.nth(0),b=opts.nth(1),neutral=await marker(a);
  await a.tap();
  const selected=await marker(a);
  await press(b);assert.equal(await marker(a),neutral);assert.equal(await marker(b),selected);
  assert.equal(await a.getAttribute('aria-pressed'),'true');
  await finish('touchCancel');assert.equal(await marker(a),selected);assert.equal(await marker(b),neutral);
  await b.tap();assert.equal(await a.getAttribute('aria-pressed'),'false');assert.equal(await b.getAttribute('aria-pressed'),'true');
  await page.evaluate(()=>pauseAndSave());
}

async function checkPracticeBurst(page) {
  await page.evaluate(() => {
    navHome(true);
    startStudy('sequence');
    const paper=BANK_RUNTIME.app.getSession();
    jumpQ(paper.items.findIndex(item=>item.renderType==='multiple'&&item.q.options.length>=4));
    revealStudyOptions();
  });
  const result=await page.evaluate(() => {
    const app=BANK_RUNTIME.app, paper=app.getSession(), currentCell=document.querySelector('.sheet-item.current');
    const index=Number(currentCell.querySelector('span').textContent)-1, item=paper.items[index];
    const options=Array.from(document.querySelectorAll('.options .option')), expected=new Set();
    const card=document.querySelector('.question-card'), favorite=card.querySelector('[data-favorite-for]');
    let tapWrites=0;
    const persist=BANK_RUNTIME.persistStore;
    BANK_RUNTIME.persistStore=function(...args){tapWrites++;return persist.apply(this,args)};
    for(let i=0;i<100;i++){
      const choice=[0,2,1,3,0][i%5],value=item.optionOrder[choice];
      options[choice].click();
      if(expected.has(value))expected.delete(value);else expected.add(value);
      if(options.some((b,j)=>(b.getAttribute('aria-pressed')==='true')!==expected.has(item.optionOrder[j])))throw Error('多选状态与点按顺序不一致');
    }
    BANK_RUNTIME.persistStore=persist;
    for(const choice of [0,2,1,3])options[choice].click();
    const answers=item.answer.slice();
    favorite.click();
    if(!favorite.isConnected||favorite.getAttribute('aria-pressed')!=='true'||!app.getStore().favorites.includes(item.q.id))throw Error('收藏替换了题目或没有生效');
    favorite.click();
    if(favorite.getAttribute('aria-pressed')!=='false'||app.getStore().favorites.includes(item.q.id))throw Error('取消收藏失败');
    return {index,id:paper.paperId,answers,tapWrites,same:card===document.querySelector('.question-card')};
  });
  assert(result.same);
  assert.equal(result.tapWrites,0);
  // No wait for a checkpoint between the last tap, a page turn and reload.
  await Promise.all([page.waitForNavigation(),page.evaluate(()=>{
    document.querySelectorAll('.option')[0].click();
    nextQ();
    location.reload();
  })]);
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(id=>resumeSavedActivity(id),result.id);
  const restored=await page.evaluate(index=>{
    const item=BANK_RUNTIME.app.getSession().items[index];
    return {answer:item.answer,first:item.optionOrder[0],position:document.querySelector('.question-position').textContent};
  },result.index);
  assert.deepEqual(restored.answer,result.answers.filter(value=>value!==restored.first));
  assert.match(restored.position,new RegExp('^'+(result.index+2)+' /'));
  await page.evaluate(()=>pauseAndSave());
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>d.accept());
    await page.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()), file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(url.origin!==origin||!file.startsWith(root+path.sep))return route.abort();
      try {await route.fulfill({path:file});} catch {await route.fulfill({status:404,body:''});}
    });
    const ready=()=>page.waitForFunction(()=>window.BANK_RUNTIME?.app);
    await page.goto(origin+'/?banks=forming_forging_2026');await ready();
    const plan=page.locator('.plan-express');
    await plan.scrollIntoViewIfNeeded();
    const box=await plan.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    assert(await plan.evaluate(e=>e.hasAttribute('data-pressing')&&getComputedStyle(e).filter!=='none'));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-45}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    assert(await plan.evaluate(e=>!e.hasAttribute('data-pressing')));
    await page.emulateMedia({reducedMotion:'reduce'});
    await plan.focus();await page.keyboard.down('Space');
    assert(await plan.evaluate(e=>e.hasAttribute('data-pressing')&&getComputedStyle(e).scale==='none'));
    await page.keyboard.up('Space');await page.getByRole('heading',{name:'新建学习计划'}).waitFor();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.evaluate(()=>{navHome(true);renderRealExamSetup();beginRealExam()});
    await checkTouchChoicePreview(page,cdp);
    // Recover from the tab journal alone, before pagehide or the queued full save.
    const rapid=await page.evaluate(()=>{
      const app=BANK_RUNTIME.app,paper=app.getSession(),saved=app.getStore().lastSession;
      const indexes=paper.items.map((item,i)=>item.renderType==='single'?i:-1).filter(i=>i>=0).slice(0,3);
      const sheet=document.querySelector('.answer-sheet');
      jumpQ(indexes[0]);chooseOption(0);jumpQ(indexes[1]);chooseOption(1);jumpQ(indexes[2]);
      const answers=indexes.map(i=>paper.items[i].answer);
      const reused=sheet===document.querySelector('.answer-sheet');
      const deferred=app.getStore().lastSession===saved;
      resumeLastSession();
      const restored=app.getSession();
      return {reused,deferred,answers,after:indexes.map(i=>restored.items[i].answer),position:document.querySelector('.question-position').textContent,number:indexes[2]+1};
    });
    assert(rapid.reused&&rapid.deferred);
    assert.deepEqual(rapid.after,rapid.answers);
    assert.equal(Number(rapid.position.split('/')[0]),rapid.number);
    let option=page.locator('.option').first();await option.tap();
    assert.equal(await option.getAttribute('aria-pressed'),'true');
    const result=await page.evaluate(()=>{
      const app=BANK_RUNTIME.app,s=app.getSession();
      const index=s.items.findIndex(i=>i.renderType==='multiple'&&i.q.options.length>=3);
      if(index<0)throw Error('本卷缺少多选题');
      jumpQ(index);
      window.examWrites=0;
      const persist=BANK_RUNTIME.persistStore;
      BANK_RUNTIME.persistStore=function(...args){window.examWrites++;return persist.apply(this,args)};
      const opts=Array.from(document.querySelectorAll('.options .option')),item=s.items[index],order=item.optionOrder;
      let times=[];
      for(const n of [0,1,0,2]){
        const start=performance.now();opts[n].click();times.push(performance.now()-start);
      }
      return {index,paper:s.paperId,selected:opts.map(b=>b.getAttribute('aria-pressed')),answers:[order[1],order[2]],actual:item.answer,same:opts[0]===document.querySelector('.option'),writes:window.examWrites,times};
    });
    assert.deepEqual(result.actual,result.answers);
    assert.deepEqual(result.selected.slice(0,3),['false','true','true']);
    assert(result.same);assert.equal(result.writes,0);
    await page.waitForFunction(()=>window.examWrites>=1);
    assert.equal(await page.evaluate(()=>window.examWrites),1);
    assert.deepEqual(await page.evaluate(i=>BANK_RUNTIME.app.getStore().lastSession.answers[i],result.index),result.answers);
    const immediate=await page.evaluate(i=>{
      document.querySelectorAll('.option')[1].click();
      window.dispatchEvent(new Event('pagehide'));
      return BANK_RUNTIME.app.getStore().lastSession.answers[i];
    },result.index);
    assert.deepEqual(immediate,[result.answers[1]]);
    // Reload from the same event turn as a last-minute change.
    await Promise.all([page.waitForNavigation(),page.evaluate(()=>{
      document.querySelectorAll('.option')[1].click();location.reload();
    })]);
    await ready();await page.evaluate(id=>resumeSavedActivity(id),result.paper);
    assert.deepEqual(await page.evaluate(i=>BANK_RUNTIME.app.getSession().items[i].answer,result.index),[result.answers[1],result.answers[0]]);
    await page.evaluate(()=>{
      const s=BANK_RUNTIME.app.getSession(),n=s.items.findIndex(i=>i.renderType==='single');
      jumpQ(n);
      const opts=document.querySelectorAll('.option');opts[0].click();opts[1].click();
      if(opts[0].getAttribute('aria-pressed')!=='false'||opts[1].getAttribute('aria-pressed')!=='true')throw Error('单选改选');
      submitExam(true);submitExam(true);
    });
    await page.waitForTimeout(550);
    const record=await page.evaluate(()=>{const s=BANK_RUNTIME.app.getStore();return [s.history.length,s.lastSession]});
    assert.deepEqual(record,[1,null]);assert.deepEqual(errors,[]);
    if(process.env.FORMING_SCREENSHOTS)await fs.writeFile(path.join(process.env.FORMING_SCREENSHOTS,'exam-tap-timings.json'),JSON.stringify(result.times));
    await checkPracticeBurst(page);
    await checkRevealedChoices(page,cdp);
    await checkNativeChoiceLabels(page,cdp);
    await checkGlassNavigation(page,cdp);
    await checkQuestionBoxes(page);
    assert.deepEqual(errors,[]);
    console.log('PASS 真触摸预显、边缘拖出和长按取消、单选改选恢复、显示解析时保留判分色、键盘与减少动效。考试多选四次点选同步整卷写入 0 次，合并后 1 次。立即刷新、切后台和重复交卷通过。单次点击处理耗时（Chrome，毫秒）',result.times);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
