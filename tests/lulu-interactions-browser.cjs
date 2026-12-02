'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(process.env.PAIRED_TEST_ROOT || 'dist');
const origin = 'https://lulu.test';
const scene = '#luluHomeButton .lulu-scene';
const playButton = '#luluPlayButton';
const homeButton = '#luluHomeButton';
const quietHour = '2026-12-02T02:00:00Z';
const lunch = '2026-12-02T03:45:00Z';
const actions = ['dip', 'leaf', 'shake', 'tilt'];

async function home(browser, { mobile = false, time = quietHour } = {}) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1366, height: 850 },
    isMobile: mobile,
    hasTouch: mobile,
    serviceWorkers: 'block'
  });
  page.setDefaultTimeout(7000);
  await page.clock.setFixedTime(new Date(time));
  await page.addInitScript(() => localStorage.setItem('shenrenliu_device_mode_v1', 'guest'));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    const file = path.resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
    if (url.origin !== origin || !file.startsWith(root + path.sep)) return route.abort();
    if (url.searchParams.has('_clock')) return route.fulfill({ status: 503, body: '' });
    try { await route.fulfill({ path: file }); }
    catch { await route.fulfill({ status: 404, body: '' }); }
  });
  await page.goto(origin + '/?banks=forming_forging_2026');
  await page.locator(playButton).waitFor();
  await page.locator(scene + '[data-live]').waitFor({ state: 'attached' });
  return page;
}

async function learning(page) {
  return page.evaluate(() => {
    const store = BANK_RUNTIME.app.getStore();
    return Object.fromEntries(['learning', 'mastery', 'wrong', 'favorites', 'seen', 'history', 'recentSessions']
      .map(key => [key, store[key]]));
  });
}

async function action(page) {
  const active = page.locator(scene + '[data-action]');
  await active.waitFor({ state: 'attached', timeout: 1800 });
  const id = await active.getAttribute('data-action');
  assert(actions.includes(id), '动作应当来自四个有效动作');
  assert((await page.locator('#luluActionStatus[role="status"]').textContent()).trim(), '操作应提供读屏反馈');
  const speech = page.locator('#luluSpeech:not(.lulu-quiet)');
  assert(await speech.isVisible() && (await speech.innerText()).trim(), '动作文字应当可见');
  return id;
}

async function settled(page) {
  await page.locator(scene + '[data-action]').waitFor({ state: 'detached', timeout: 2500 });
}

async function roomAndBack(page) {
  await page.getByRole('heading', { name: '噜噜的学习小屋' }).waitFor();
  assert.equal(await page.locator(playButton).count(), 0);
  await page.getByRole('button', { name: /^返回(上一页|题库)$/ }).first().click();
  await page.locator(playButton).waitFor();
  assert.equal(await page.locator(scene + '[data-action]').count(), 0, '返回首页没有上次动作的残留');
}

async function desktopControls(browser) {
  const page = await home(browser);
  try {
    const saved = await learning(page);
    const button = page.getByRole('button', { name: '逗逗噜噜' });
    const seen = [];
    for (const input of ['click', 'Enter', 'Space', 'click']) {
      if (input === 'click') await button.click();
      else await button.press(input);
      const name = await action(page);
      seen.push(name);
      const animated = await page.locator(scene).evaluate((node, expected) =>
        node.getAnimations({ subtree: true }).some(animation => animation.animationName === 'lulu-play-' + expected &&
          animation.effect.getKeyframes().some(frame => frame.transform && frame.transform !== 'none')), name);
      assert(animated, '动作应有实际改变画面的动画：' + name);
      if (seen.length === 1) {
        for (let i = 0; i < 4; i++) await button.press('Enter');
        assert.equal(await action(page), seen[0], '同一动作期间连点不排队切换');
      }
      await settled(page);
    }
    assert.deepEqual(seen.sort(), actions, '一轮应看到四种不同动作');
    await button.click();
    await action(page);
    await page.locator(homeButton).press('Space');
    await roomAndBack(page);
    await page.locator(homeButton).press('Enter');
    await roomAndBack(page);
    await page.locator(homeButton).click();
    await roomAndBack(page);
    assert.deepEqual(await learning(page), saved, '逗噜噜和进出小屋不改学习记录');
  } finally { await page.close(); }
}

async function touchControls(browser) {
  const page = await home(browser, { mobile: true });
  try {
    const saved = await learning(page);
    await page.evaluate(() => window.scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' }));
    await page.locator(scene + '[data-live]').waitFor({ state: 'detached' });
    await page.locator(homeButton).scrollIntoViewIfNeeded();
    await page.locator(scene + '[data-live]').waitFor({ state: 'attached' });
    await page.locator(playButton).tap();
    await action(page);
    await settled(page);
    const button = page.locator(homeButton);
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

    await touch('touchStart', [point]);
    await page.locator(scene + '[data-pressed]').waitFor({ state: 'attached' });
    await action(page);
    await touch('touchEnd', []);
    await settled(page);
    assert.equal(await page.locator(homeButton).count(), 1, '长按后抬手应留在首页');
    assert.equal(await page.locator(scene + '[data-pressed]').count(), 0);

    // Observe the entire gesture, including potential timer callbacks after cancellation.
    await page.evaluate(selector => {
      window.luluActionStarts = [];
      new MutationObserver(records => {
        for (const record of records) if (record.oldValue === null) window.luluActionStarts.push(record.type);
      }).observe(document.querySelector(selector), { attributes: true, attributeFilter: ['data-action'], attributeOldValue: true });
    }, scene);
    await touch('touchStart', [point]);
    await touch('touchCancel', []);
    await touch('touchStart', [point]);
    await touch('touchMove', [{ x: point.x, y: point.y - 45 }]);
    await page.waitForTimeout(700);
    await touch('touchEnd', []);
    assert.equal(await page.locator(homeButton).count(), 1, '滚动和取消触摸不进小屋');
    assert.equal(await page.locator(scene + '[data-pressed]').count(), 0);
    assert.deepEqual(await page.evaluate(() => window.luluActionStarts), [], '滚动和取消不得误触长按彩蛋');
    await button.tap();
    await roomAndBack(page);
    assert.deepEqual(await learning(page), saved);
  } finally { await page.close(); }
}

async function motionAndVisibility(browser) {
  const page = await home(browser);
  try {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator(scene + '[data-live]').waitFor({ state: 'detached' });
    await page.locator(playButton).click();
    await action(page);
    assert.equal(await page.locator(scene).evaluate(node =>
      node.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running' &&
        animation.effect?.getKeyframes().some(frame => frame.transform && frame.transform !== 'none')).length),
    0, '减少动态效果时仍有文字反馈，画面保持静止');
    await settled(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.locator(scene + '[data-live]').waitFor({ state: 'attached' });
    await page.locator(playButton).click();
    await action(page);
    // Headless Chromium keeps all foreground tabs "visible". Exercise the same
    // visibility properties and events delivered by a background/foreground transition.
    const visibility = hidden => page.evaluate(value => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: value ? 'hidden' : 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    await visibility(true);
    assert.equal(await page.locator(scene + '[data-live], ' + scene + '[data-action]').count(), 0);
    await visibility(false);
    await page.locator(scene + '[data-live]').waitFor({ state: 'attached' });
    await page.locator(playButton).press('Enter');
    await action(page);
    await settled(page);
  } finally { await page.close(); }
}

async function routineAndSettings(browser) {
  const page = await home(browser, { mobile: true, time: lunch });
  try {
    const bubble = page.locator('#routineBubble');
    await bubble.waitFor();
    const quote = bubble.getByRole('button', { name: '点点气泡，再听一句' });
    const before = await quote.textContent();
    await quote.tap();
    assert.notEqual(await quote.textContent(), before);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator(playButton).tap();
    await action(page);
    await settled(page);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.evaluate(() => localStorage.removeItem(window.ROUTINE_EGGS.storageKey));
    await page.reload();
    await bubble.waitFor();
    // Test the original portrait link while a routine bubble shares its container.
    await page.locator(homeButton).tap();
    await roomAndBack(page);

    await page.evaluate(() => openSettings());
    await page.locator('#eggMuteSetting').check();
    await page.getByRole('button', { name: '保存设置' }).click();
    await page.evaluate(() => localStorage.removeItem(window.ROUTINE_EGGS.storageKey));
    await page.reload();
    await page.locator(playButton).waitFor();
    assert.equal(await page.evaluate(() => BANK_RUNTIME.app.getStore().settings.eggMuted), true);
    await page.evaluate(() => ROUTINE_EGGS.showRoutine());
    assert.equal(await page.locator('#routineBubble, #routineGreeting[open]').count(), 0);
    await page.locator(playButton).tap();
    await action(page);
    await page.locator(homeButton).tap();
    await roomAndBack(page);
  } finally { await page.close(); }
}

async function pairedQuestionReward(browser) {
  const page = await home(browser);
  try {
    await page.evaluate(() => {
      const bank = 'forming_forging_2026';
      const store = BANK_RUNTIME.app.getStore();
      store.favorites = QUESTION_BANK.filter(q => [163, 164].includes(q.sourceQuestionId)).map(q => q.id);
      store.settings.collectionBanks = { fav: [bank] };
      renderCollectionExamSetup('fav');
    });
    await page.locator('#collectionRule').selectOption('strict');
    await page.getByRole('button', { name: '全部测试 2 题' }).click();
    const items = await page.evaluate(() => BANK_RUNTIME.app.getSession().items.map(item => ({
      id: item.q.sourceQuestionId, indices: item.q.answers.map(text => item.optionOrder.indexOf(text))
    })));
    assert.deepEqual(items.map(item => item.id).sort(), [163, 164]);
    for (const [index, item] of items.entries()) {
      for (const pos of item.indices) await page.locator('button.option').nth(pos).click();
      if (index === 0) await page.getByRole('button', { name: '下一题', exact: true }).click();
    }
    const unlocked = () => page.evaluate(() => BANK_RUNTIME.app.getStore().easterEggs.discovered.includes('keenPair'));
    assert.equal(await unlocked(), false, '交卷前不弹出彩蛋');
    await page.getByRole('button', { name: '检查/交卷', exact: true }).click();
    const result = page.locator('#eggModal');
    await result.waitFor();
    assert((await result.locator('.egg-extra').innerText()).includes('火眼辨双题'));
    assert.equal(await unlocked(), true);
    await result.getByRole('button', { name: '关闭' }).click();
    await page.reload();
    await page.locator(playButton).waitFor();
    await page.evaluate(() => openSettings());
    await page.getByRole('button', { name: /彩蛋图鉴/ }).click();
    const card = page.locator('.egg-entry:not(.locked)').filter({ hasText: '火眼辨双题' });
    assert((await card.innerText()).includes('独立答对一对'));
    assert.equal(await page.evaluate(() => BANK_RUNTIME.app.getStore().history[0].score), 100);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await desktopControls(browser);
    await touchControls(browser);
    await motionAndVisibility(browser);
    await routineAndSettings(browser);
    await pairedQuestionReward(browser);
    console.log('PASS 噜噜首页四种动作、连点、触屏长短按和取消、键盘、减少动态、隐藏恢复、日程气泡、关闭主动提醒、严格考试交卷解锁火眼辨双题及重进图鉴。');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
