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

// Derive expectations from the two source collections independently of the UI merge.
async function expectedRelations(page,bank,id){
  return page.evaluate(({bank,id})=>{
    const original=BANK_RUNTIME.allQuestions.find(q=>q.bankId===bank&&q.sourceQuestionId===id);
    const analysis=original.analysis||(bank==='hos_2026'?window.HOS_ANALYSIS?.[id]:null);
    const byKey=new Map();
    function target(bankId,number){
      const key=bankId+'/'+number;
      if(!byKey.has(key))byKey.set(key,{key,notes:[],reasons:[],rank:2});
      return byKey.get(key);
    }
    const normalized=list=>JSON.stringify(list.map(text=>text.normalize('NFKC').replace(/\s+/g,'')).sort());
    for(const link of window.FORMING_COMPARISONS.lookup(bank,id)){
      const row=target(link.bankId,link.questionId);
      const other=BANK_RUNTIME.allQuestions.find(q=>q.bankId===link.bankId&&q.sourceQuestionId===link.questionId);
      row.notes.push(link.note);
      row.rank=original.type!=='judge'&&other.type!=='judge'&&normalized(original.options)===normalized(other.options)&&normalized(original.answers)!==normalized(other.answers)?0:1;
    }
    for(const link of analysis?.connections||[])target(bank,link.questionId).reasons.push(link.reason);
    return [...byKey.values()];
  },{bank,id});
}
async function assertMerged(page,details,bank,id){
  const expected=await expectedRelations(page,bank,id);
  assert.equal(await details.count(),expected.length?1:0,bank+'/'+id+' 单入口');
  assert.equal(await page.locator('details.library-connections').count(),0,'旧的独立关联入口重复出现');
  if(!expected.length)return;
  const summary=details.locator(':scope > summary');
  assert.equal(compact(await summary.innerText()),'易混与关联题·'+expected.length+'题');
  assert(!await details.evaluate(el=>el.open),'展开前默认收起');
  await summary.click();
  const actual=await details.locator('.comparison-related').evaluateAll(nodes=>nodes.map(node=>({
    key:node.dataset.bankId+'/'+node.dataset.questionId,
    buttons:node.querySelectorAll('.comparison-open').length,
    note:[...node.querySelectorAll('.comparison-note')].map(n=>n.textContent).join(' '),
    reasons:[...node.querySelectorAll('.comparison-reason'),
      ...(node.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)).filter(Boolean)
    ].map(n=>n.textContent).join(' ')
  })));
  assert.deepEqual(actual.map(row=>row.key).sort(),expected.map(row=>row.key).sort(),'每个库+原题号只显示一次');
  const byKey=new Map(expected.map(row=>[row.key,row]));
  const ranks=actual.map(row=>byKey.get(row.key).rank);
  assert.deepEqual(ranks,[...ranks].sort((a,b)=>a-b),'同选项异答案优先，其次其他易混，最后普通知识关联');
  for(const row of actual){
    assert.equal(row.buttons,1,row.key+' 跳转入口数');
    const raw=byKey.get(row.key);
    for(const note of raw.notes)assert(compact(row.note).includes(compact(note)),row.key+' 缺少区分要点');
    for(const reason of raw.reasons)assert(compact(row.reasons).includes(compact(reason)),row.key+' 缺少对应关联理由');
  }
  const renderedReasons=(await details.locator('.comparison-reason').allTextContents()).map(compact);
  for(const reason of new Set(expected.flatMap(row=>row.reasons))){
    assert.equal(renderedReasons.filter(text=>text.includes(compact(reason))).length,1,'同一句关联理由应只印一次');
  }
}

async function assertComparison(page,details,bank,id,otherBank,otherId){
  const pair=await page.evaluate(({bank,id,otherBank,otherId})=>{
    const question=(b,n)=>BANK_RUNTIME.allQuestions.find(q=>q.bankId===b&&q.sourceQuestionId===n);
    const original=question(bank,id),other=question(otherBank,otherId);
    const link=window.FORMING_COMPARISONS.lookup(bank,id).find(row=>row.bankId===otherBank&&row.questionId===otherId);
    return {original,other,note:link?.note};
  },{bank,id,otherBank,otherId});
  assert(pair.note?.trim(),bank+'/'+id+' → '+otherBank+'/'+otherId);
  const before=await state(page);
  await assertMerged(page,details,bank,id);
  const peer=details.locator('.comparison-related[data-bank-id="'+otherBank+'"][data-question-id="'+otherId+'"]');
  const source=await details.evaluate(el=>(el.closest('.graded-card')?.querySelector(':scope > h3')||document.querySelector('.q-stem'))?.textContent);
  assert(compact(source).includes(compact(pair.original.stem)));
  if(bank===forging&&id===163){
    const choices=details.locator('.comparison-options');
    assert.equal(await choices.count(),1);
    const printed=await choices.evaluate(node=>{
      const copy=node.cloneNode(true);
      copy.querySelector('.comparison-current-key')?.remove();
      copy.querySelector('b')?.remove();
      return copy.textContent.split('／').map(part=>part.trim());
    });
    assert.deepEqual(printed.map(compact),pair.original.options.map(compact),'共同选项列一遍，并保留原始顺序');
    assert(compact(await choices.locator('.comparison-current-key').innerText()).includes(compact(pair.original.answers.join('、'))));
    assert(!compact(await details.innerText()).includes(compact(pair.original.stem)),'已展示的本题题干不在关联区重复');
  }
  const text=compact(await peer.innerText());
  assert(text.includes(compact(pair.other.stem)),pair.other.stem);
  for(const answer of pair.other.answers)assert(text.includes(compact(answer)),answer);
  if(pair.other.analysis.status==='needs_source')assert.match(text,/待核验/,pair.other.stem);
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
          const box=el.getBoundingClientRect();
          const buttons=[el.querySelector('summary'),...el.querySelectorAll('.comparison-open')];
          const lines=[...el.querySelectorAll('.comparison-stem,.comparison-note,.comparison-reason')];
          return {
            fits:el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1,
            reachable:buttons.every(node=>{const r=node.getBoundingClientRect();return r.height>=44&&r.left>=box.left-1&&r.right<=box.right+1;}),
            readable:lines.every(node=>{
              const style=getComputedStyle(node),font=parseFloat(style.fontSize);
              return font>=14&&parseFloat(style.lineHeight)>=1.3*font&&node.getBoundingClientRect().width>150;
            })
          };
        });
        assert(layout.fits&&layout.reachable&&layout.readable,'列表、可读字号行距和触控区域 '+width+'px '+JSON.stringify(layout));
        if(process.env.FORMING_SCREENSHOTS){
          await fs.mkdir(process.env.FORMING_SCREENSHOTS,{recursive:true});
          await page.screenshot({path:path.join(process.env.FORMING_SCREENSHOTS,'comparisons-'+width+'.png')});
        }
      }
    }
    if(i+1<ids.length)await page.evaluate(()=>nextQ());
  }
}

async function openPracticeQuestion(page,bank,id){
  await page.goto(origin+'/?banks='+bank);
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  await page.evaluate(id=>{
    const q=QUESTION_BANK.find(q=>q.sourceQuestionId===id);
    startStudy('sequence',[q]);setReciteAnswerMode('manual');
  },id);
  assert.equal(await page.locator('.forming-comparisons').count(),0);
  await page.evaluate(()=>showExplanation());
}
async function ordinaryAndEmpty(page){
  for(const [bank,id] of [[casting,10],[casting,3],['hos_2026',4],['hos_2026',60],['sinotruk_culture_2025_official',1],[forging,2],[forging,181]]){
    await openPracticeQuestion(page,bank,id);
    const panel=page.locator('.forming-comparisons');
    await assertMerged(page,panel,bank,id);
    if(bank==='hos_2026'&&id===60)assert((await panel.innerText()).includes('标准手持'));
    if(bank===casting&&id===10){
      const source=await state(page);
      const first=panel.locator('.comparison-related').first(),target=Number(await first.getAttribute('data-question-id'));
      await first.locator('.comparison-open').click();
      assert.equal(await page.evaluate(()=>BANK_RUNTIME.app.getSession().items[0].q.sourceQuestionId),target);
      await page.locator('button[onclick^="returnToPracticeSource("]').first().click();
      const after=await state(page);
      const targetKey=await page.evaluate(id=>QUESTION_BANK.find(q=>q.sourceQuestionId===id).id,target);
      assert.equal(after.learning[targetKey].attempts,source.learning[targetKey]?.attempts||0);
      assert.equal(after.learning[targetKey].regularExposure,(source.learning[targetKey]?.regularExposure||0)+1);
      delete after.learning[targetKey];delete source.learning[targetKey];
      assert.deepEqual(after,source,'常规关联题可进入单题练习，并返回原作答');
    }
  }
}
async function equalNumbersAcrossBanks(page){
  await page.goto(origin+'/?banks='+casting);
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  // The reviewed data currently has no collision. Add a second target to an actual cross-bank source in this page only.
  await page.evaluate(()=>{
    const q=QUESTION_BANK.find(q=>q.sourceQuestionId===315);
    const fixture={questionId:273,reason:'同库测试关联保留在铸造第273题，仅用于核验跨库同号定位。'};
    q.analysis={...q.analysis,connections:[...(q.analysis.connections||[]),fixture]};
    startStudy('sequence',[q]);setReciteAnswerMode('manual');showExplanation();
  });
  const details=page.locator('.forming-comparisons');
  await assertMerged(page,details,casting,315);
  const peer=bank=>details.locator('.comparison-related[data-bank-id="'+bank+'"][data-question-id="273"]');
  assert.equal(await peer(casting).count(),1);assert.equal(await peer(forging).count(),1);
  const before=await state(page);
  await peer(forging).locator('.comparison-open').click();
  const dialog=page.locator('#comparisonReviewDialog');
  await dialog.waitFor({state:'visible'});
  const other=await page.evaluate(bank=>BANK_RUNTIME.allQuestions.find(q=>q.bankId===bank&&q.sourceQuestionId===273),forging);
  const text=compact(await dialog.innerText());
  for(const fragment of [other.stem,...other.options,...other.answers])assert(text.includes(compact(fragment)),fragment);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(await state(page),before,'跨库查看和返回不改原题、选项、成绩及范围');
  await peer(casting).locator('.comparison-open').click();
  await page.locator('button[onclick^="returnToPracticeSource("]').first().click();
  assert(await details.evaluate(node=>node.open));
  assert(await peer(casting).locator('.comparison-open').evaluate(node=>node===document.activeElement),'同号关联跳回后聚焦刚才打开的同库题');
  await page.reload();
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
    await ordinaryAndEmpty(page);
    await equalNumbersAcrossBanks(page);
    await page.goto(origin+'/?banks='+forging);
    await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
    await strictExam(page);
    await archivedExam(page);
    assert.deepEqual(errors,[]);
    console.log('PASS 四库统一关联，双来源及共用理由去重、优先次序、同号跨库、单题练习和焦点返回、五种屏宽、严格考试保密、已交与旧版快照。');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
