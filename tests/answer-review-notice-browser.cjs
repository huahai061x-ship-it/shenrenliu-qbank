const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const origin = 'https://review-notice.test';
const root = path.resolve(process.env.REVIEW_TEST_ROOT || 'dist');
const casting = 'forming_casting_2026';

async function noticeCount(container, expected, phase) {
  const box = container.locator('.answer-review-notice');
  assert.equal(await box.count(), expected, phase);
  // Detect both the canonical element and an accidental second, old-style callout.
  assert.equal(await container.locator('.notice').filter({hasText: /待核验/}).count(), expected, phase);
  if (expected) {
    assert(await box.isVisible(), phase);
    assert.match(await box.innerText(), /答案待核验/);
    assert.match(await box.innerText(), /按原题答案判分/);
  }
}

async function gapAtAllWidths(page) {
  for (const theme of ['light', 'dark']) {
    await page.evaluate(theme => {document.documentElement.dataset.theme = theme;}, theme);
    for (const width of [320, 390, 430, 768, 1366]) {
      await page.setViewportSize({width, height: 900});
      const metrics = await page.locator('.question-card').evaluate(card => {
        const notice = card.querySelector('.answer-review-notice').getBoundingClientRect();
        const option = card.querySelector('.option').getBoundingClientRect();
        return {gap: option.top - notice.bottom, fits: document.documentElement.scrollWidth <= innerWidth + 1};
      });
      assert(metrics.gap >= 8 && metrics.fits, theme+' '+width+'px '+JSON.stringify(metrics));
      if (theme === 'dark' && process.env.REVIEW_SCREENSHOTS) {
        await fs.mkdir(process.env.REVIEW_SCREENSHOTS, {recursive: true});
        await page.locator('.q-stem').evaluate(node => node.scrollIntoView({block: 'start', behavior: 'instant'}));
        await page.screenshot({path: path.join(process.env.REVIEW_SCREENSHOTS, 'review-'+width+'.png')});
      }
    }
  }
  await page.setViewportSize({width:390, height:844});
}

async function searchAndPractice(page) {
  const card = page.locator('.question-card');
  await page.evaluate(() => renderSearch());
  await page.locator('#searchInput').fill('浇包准备的金属液');
  const result = page.locator('.search-item').filter({hasText:'原题45'});
  await result.scrollIntoViewIfNeeded();
  await result.getByText(/原题参考答案（待核验）/).waitFor({state:'visible'});
  assert.equal((await result.innerText()).match(/待核验/g)?.length, 1, '搜索命中项只标一次');
  await result.getByRole('button', {name:'打开题目练习'}).click();
  await noticeCount(card, 1, '答前');
  assert.equal(await card.locator('.option.correct,.immediate-feedback,.explanation').count(), 0);
  await gapAtAllWidths(page);
  await card.locator('.option').filter({hasText:'1%～10%'}).click();
  await card.getByRole('button',{name:'提交答案',exact:true}).click();
  await noticeCount(card, 1, '答错后完整解析');
  const feedback = await card.locator('.immediate-feedback').innerText();
  assert.match(feedback,/回答错误/);
  assert.match(feedback,/原题参考答案/);
  assert.doesNotMatch(feedback,/待核验|按原(?:题)?答案判/);
  assert.match(await card.locator('.option.correct').innerText(), /原题标注/);
  assert.doesNotMatch(await card.locator('.option.correct').innerText(), /正确选项/);
  const state = await page.evaluate(() => {
    const app=BANK_RUNTIME.app, item=app.getSession().items.find(i=>i.q.sourceQuestionId===45);
    return {expected:item.q.answers, gap:item.q.analysis.reviewBoundary, checked:item.checked, correct:item.correct,
      attempts:app.getStore().learning[item.q.id].attempts, wrong:app.getStore().wrong[item.q.id].wrongTotal};
  });
  assert.equal(state.checked, true); assert.equal(state.correct, false);
  assert.equal(state.attempts, 1); assert.equal(state.wrong, 1);
  assert(feedback.includes(state.expected[0]));
  assert((await card.locator('.explanation').innerText()).includes(state.gap), '保留该题的百分比口径及资料缺口');
}

async function recite(page) {
  await page.evaluate(() => {
    navHome(true);
    const disputed=QUESTION_BANK.find(q=>q.sourceQuestionId===45);
    const ready=QUESTION_BANK.find(q=>q.type==='single'&&q.analysis.status==='ready');
    startStudy('sequence',[disputed,ready]); setReciteAnswerMode('manual');
  });
  const card=page.locator('.question-card');
  for (const mode of ['查看答案与解析','收起答案与解析','查看答案与解析']) {
    await card.getByRole('button',{name:mode,exact:true}).click();
    await noticeCount(card,1,'背题 '+mode);
    if (mode==='查看答案与解析') {
      assert.match(await card.locator('.immediate-feedback').innerText(),/原题参考答案/);
      assert.doesNotMatch(await card.locator('.immediate-feedback').innerText(),/待核验|按原(?:题)?答案判/);
    }
  }
  await page.evaluate(()=>nextQ());
  await card.getByRole('button',{name:'查看答案与解析',exact:true}).click();
  await noticeCount(card,0,'已核验普通题');
  assert.match(await card.locator('.option.correct').innerText(),/正确选项/);
}

async function strictPaper(page) {
  await page.evaluate(bank => {
    navHome(true);
    const store=BANK_RUNTIME.app.getStore(), q=QUESTION_BANK.find(q=>q.sourceQuestionId===45);
    store.favorites=[q.id]; store.settings.collectionBanks={fav:[bank]}; renderCollectionExamSetup('fav');
  },casting);
  await page.locator('#collectionRule').selectOption('strict');
  await page.getByRole('button',{name:/全部测试/}).click();
  const active=page.locator('.question-card');
  await noticeCount(active,1,'未交严格试卷');
  await page.evaluate(()=>{showExplanation();submitExam(true);});
  assert.equal(await active.locator('.option.correct,.explanation,.immediate-feedback').count(),0,'未答交卷仍隐藏答案');
  await active.locator('.option').filter({hasText:'5%～15%'}).click();
  await page.evaluate(()=>{submitExam(true);closeEasterEgg();reviewCurrentSession();});
  const card=page.locator('#graded-0');
  const saved=await page.evaluate(()=>BANK_RUNTIME.app.getStore().history[0]);
  assert.equal(saved.score,100); assert.equal(saved.paperNotes[0].status,'needs_source');
  for (const withSnapshot of [true,false]) {
    if (!withSnapshot) {
      // Older records predate paperNotes. Reopen through the normal history path.
      await page.evaluate(()=>{
        const record=BANK_RUNTIME.app.getStore().history[0];
        delete record.paperNotes;
        reopenExamPaper(0);
      });
    }
    await noticeCount(card,1,'考后收起，快照 '+withSnapshot);
    const detail=card.locator('details.graded-explanation');
    if (!await detail.evaluate(el=>el.open)) await detail.locator(':scope > summary').click();
    await detail.locator('.explanation').waitFor({state:'visible'});
    await noticeCount(card,1,'考后展开，快照 '+withSnapshot);
    assert.match(await card.locator('.graded-options .graded-right').innerText(),/原题标注/);
    const rationale=saved.paperNotes[0].why;
    assert.equal((await card.innerText()).split(rationale).length-1,1,'本场依据只在摘要或完整解析显示一次');
    assert.deepEqual(await page.evaluate(()=>{
      const r=BANK_RUNTIME.app.getStore().history[0];return [r.score,r.userAnswers];
    }),[saved.score,saved.userAnswers]);
  }
}

// These two real fill variants have different key provenance. Only the in-memory source flag is synthetic.
async function derivedFill(page) {
  await page.goto(origin+'/?banks=hos_2026');
  await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
  for(const [id,level,expected] of [[4,'standard',1],[27,'enhanced',0]]) {
    await page.evaluate(({id,level})=>{
      const original=QUESTION_BANK.find(q=>q.sourceQuestionId===id);
      const q={...original,analysis:{...original.analysis,status:'needs_source'}};
      startStudy('sequence',[q]);
      const item=BANK_RUNTIME.app.getSession().items[0];
      item.renderType='fill';item.fillLevel=level;item.presentationSnapshot=null;
      showExplanation();
    },{id,level});
    const card=page.locator('.question-card[data-input-kind="fill"]');
    await noticeCount(card,expected,'填空来源 '+id);
    assert.match(await card.locator('.feedback-answer').innerText(),expected?/原题参考答案/:/正确答案/);
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
    const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('shenrenliu_device_mode_v1','guest'));
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));
      if(url.origin!==origin||!file.startsWith(root+path.sep))return route.abort();
      try {await route.fulfill({path:file});} catch {await route.fulfill({status:404,body:''});}
    });
    await page.goto(origin+'/?banks='+casting);
    await page.waitForFunction(()=>!!window.BANK_RUNTIME?.app);
    await searchAndPractice(page);
    await recite(page);
    await strictPaper(page);
    await derivedFill(page);
    assert.deepEqual(errors,[]);
    console.log('PASS 铸造45待核验提示在搜索、练习、背题、严格试卷及新旧答卷中唯一，判分及依据保留，五档屏宽两种主题间距正常。');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
