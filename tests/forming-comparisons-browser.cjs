const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');

const root=path.resolve(process.env.PAIRED_TEST_ROOT||'dist');
const origin='https://comparisons.test';
const casting='forming_casting_2026', forging='forming_forging_2026';
const compact=text=>text.normalize('NFKC').replace(/\s+/gu,'');

async function state(page){
  return page.evaluate(()=>{
    const app=BANK_RUNTIME.app,s=app.getSession(),store=app.getStore();
    return {
      scope:BANK_RUNTIME.ctx.scopeKey, paper:s.paperId,
      stem:document.querySelector('.q-stem')?.textContent,
      questions:s.items.map(item=>[item.q.id,item.answer,item.checked,item.correct,item.assisted,item.attemptRecorded]),
      favorites:store.favorites, mastery:store.mastery, wrong:store.wrong,
      learning:store.learning, plans:store.learningPlans, scores:store.history.map(h=>[h.paperId,h.score])
    };
  });
}

async function assertComparison(page,details,bank,id,otherBank,otherId){
  const pair=await page.evaluate(({bank,id,otherBank,otherId})=>{
    const question=(b,n)=>BANK_RUNTIME.allQuestions.find(q=>q.bankId===b&&q.sourceQuestionId===n);
    const original=question(bank,id),other=question(otherBank,otherId);
    const link=window.FORMING_COMPARISONS.lookup(bank,id).find(row=>row.bankId===otherBank&&row.questionId===otherId);
    return {original,other,note:link?.note};
  },{bank,id,otherBank,otherId});
  assert(pair.note?.trim(),bank+'/'+id+' → '+otherBank+'/'+otherId);
  assert.match(await details.locator(':scope > summary').innerText(),/易混题对照\s*·\s*\d+\s*题/);
  const before=await state(page);
  await details.locator(':scope > summary').click();
  assert(await details.evaluate(el=>el.open));
  const peer=details.locator('.comparison-related[data-bank-id="'+otherBank+'"][data-question-id="'+otherId+'"]');
  for(const [card,q] of [[details.locator('.comparison-current'),pair.original],[peer,pair.other]]){
    const text=compact(await card.innerText());
    assert(text.includes(compact(q.stem)),q.stem);
    for(const answer of q.answers)assert(text.includes(compact(answer)),answer);
    if(q.analysis.status==='needs_source')assert.match(text,/待核验/,q.stem);
  }
  assert(compact(await peer.innerText()).includes(compact(pair.note)));
  assert.deepEqual(await state(page),before,'对照应保留原有题序、作答、掌握与成绩');
}

async function practice(page,bank,ids,peers){
  await page.goto(origin+'/?banks='+bank);
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(ids=>{
    startStudy('sequence',ids.map(id=>QUESTION_BANK.find(q=>q.sourceQuestionId===id)));
    setReciteAnswerMode('manual');
  },ids);
  for(let i=0;i<ids.length;i++){
    const details=page.locator('.forming-comparisons');
    assert.equal(await details.count(),0,'隐藏答案时不展示对照');
    if(i===0){
      await page.evaluate(()=>{
        revealStudyOptions();
        const item=BANK_RUNTIME.app.getSession().items[0];
        chooseOption(item.optionOrder.findIndex(option=>!item.q.answers.includes(option)));
        checkStudy();
      });
      assert.equal(await page.evaluate(()=>BANK_RUNTIME.app.getSession().items[0].correct),false);
    }else await page.evaluate(()=>showExplanation());
    await assertComparison(page,details,bank,ids[i],...peers[i]);
    if(i===0&&bank===forging){
      for(const width of [320,390,430,768,1366]){
        await page.setViewportSize({width,height:844});
        await details.scrollIntoViewIfNeeded();
        const layout=await details.evaluate(el=>{
          const box=el.getBoundingClientRect(), left=el.querySelector('.comparison-current').getBoundingClientRect();
          const right=el.querySelector('.comparison-related').getBoundingClientRect();
          return {
            fits:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
            columns:Math.abs(left.top-right.top)<=2&&right.left>=left.right-1&&right.right>=box.right-4,
            stacked:right.top>=left.bottom-1&&Math.abs(left.left-right.left)<=2
          };
        });
        assert(layout.fits,'内容横向溢出 '+width);
        assert(width>=901?layout.columns:layout.stacked,'对照栏位置错误 '+width+'px '+JSON.stringify(layout));
        if(process.env.FORMING_SCREENSHOTS){
          await fs.mkdir(process.env.FORMING_SCREENSHOTS,{recursive:true});
          await page.screenshot({path:path.join(process.env.FORMING_SCREENSHOTS,'comparisons-'+width+'.png')});
        }
      }
    }
    if(i+1<ids.length)await page.evaluate(()=>nextQ());
  }
}

async function strictExam(page){
  await page.evaluate(bank=>{
    navHome(true);
    const store=BANK_RUNTIME.app.getStore();
    store.favorites=QUESTION_BANK.filter(q=>[163,164].includes(q.sourceQuestionId)).map(q=>q.id);
    store.settings.collectionBanks={fav:[bank]};
    renderCollectionExamSetup('fav');
  },forging);
  await page.locator('#collectionRule').selectOption('strict');
  await page.evaluate(()=>beginCollectionExam('fav',true));
  const paper=await page.evaluate(()=>BANK_RUNTIME.app.getSession().items.map(i=>i.q.sourceQuestionId));
  assert.deepEqual([...paper].sort(),[163,164]);
  await page.evaluate(()=>{showAnswer();showExplanation();submitExam(true)});
  assert.equal(await page.locator('.forming-comparisons').count(),0);
  assert.equal(await page.evaluate(()=>BANK_RUNTIME.app.getStore().history.length),0);
  await page.evaluate(()=>{
    BANK_RUNTIME.app.getSession().items.forEach((item,i)=>{
      jumpQ(i);chooseOption(item.optionOrder.indexOf(item.q.answers[0]));
    });
    submitExam(true);closeEasterEgg();reviewCurrentSession();
  });
  assert.equal(await page.locator('.forming-comparisons').count(),0,'完整解析展开前不加载对照');
  const i=paper.indexOf(163),card=page.locator('#graded-'+i);
  const record=()=>page.evaluate(()=>BANK_RUNTIME.app.getStore().history[0]);
  const saved=await record();
  assert.equal(saved.score,100);
  assert(saved.paperNotes[i]?.why);
  await card.locator('.graded-explanation > summary').click();
  await assertComparison(page,card.locator('.forming-comparisons'),forging,163,forging,164);
  assert.deepEqual(await record(),saved,'对照不应修改已交卷快照');
}

async function archivedExam(page){
  await page.goto(origin+'/?banks='+casting);
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  const old=await page.evaluate(()=>{
    renderRealExamSetup();beginRealExam();
    const paper=BANK_RUNTIME.app.getSession(),current=QUESTION_BANK.find(q=>q.sourceQuestionId===322);
    const previous={...current,...current.previousEdition};
    paper.items=[{...paper.items[0],q:previous,renderType:previous.type,optionOrder:[...previous.options],presentationSnapshot:null,answer:[...previous.answers]}];
    pauseAndSave();
    return {paper:paper.paperId,answer:previous.answers};
  });
  await page.reload();
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(id=>resumeSavedActivity(id),old.paper);
  assert.equal(await page.evaluate(()=>BANK_RUNTIME.app.getSession().items[0].q.archivedEdition),true);
  await page.evaluate(()=>{submitExam(true);closeEasterEgg();reviewCurrentSession()});
  await page.locator('#graded-0 .graded-explanation > summary').click();
  assert.equal(await page.locator('#graded-0 .forming-comparisons').count(),0,'旧版铸造322的三项答案不能套用现行四项答案的对照');
  const saved=await page.evaluate(()=>BANK_RUNTIME.app.getStore().history[0]);
  assert.equal(saved.score,100);
  assert.deepEqual(saved.userAnswers[0],old.answer);
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    page.setDefaultTimeout(15000);
    await page.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()),file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(url.origin!==origin||!file.startsWith(root+path.sep))return route.abort();
      try{await route.fulfill({path:file})}catch{await route.fulfill({status:404,body:''})}
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await practice(page,casting,[12,68,315],[[casting,68],[casting,12],[forging,273]]);
    await practice(page,forging,[163,164,273],[[forging,164],[forging,163],[casting,315]]);
    await strictExam(page);
    await archivedExam(page);
    assert.deepEqual(errors,[]);
    console.log('PASS 铸锻同选项、跨库反向提问双向对照，待核验口径、五种屏宽、严格交卷与原始成绩快照。');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
