'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(process.env.PAIRED_TEST_ROOT || 'dist');
const origin = 'https://lulu.test';
const scene = '#luluHomeButton .lulu-scene';
const playButton = '#luluPlayButton';
const homeButton = '#luluHomeButton';
const roomButton = '#luluRoomButton';
const quietHour = '2026-12-02T02:00:00Z';
const lunch = '2026-12-02T03:45:00Z';
const actions = ['dip', 'leaf', 'shake', 'tilt'];

async function home(browser, { mobile = false, time = quietHour, width = mobile ? 390 : 1366, scale = 1, entry = '/' } = {}) {
  const page = await browser.newPage({
    viewport: { width, height: mobile ? 844 : 850 },
    deviceScaleFactor: scale,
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
  const target = new URL(entry, origin);
  target.searchParams.set('banks', 'forming_forging_2026');
  const entryResponse = await page.goto(target.href);
  if (entry !== '/') {
    assert.equal(await page.locator('base[data-release-root]').evaluate(base => base.href), origin + '/');
    // The release document deliberately canonicalizes the address bar to the site root.
    assert.equal(new URL(entryResponse.url()).pathname, target.pathname);
  }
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
    assert.equal(await page.locator('.home-content').count(), 1, '点击头像应留在首页');
    await page.locator(roomButton).click();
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

    // A long press or drag tracks the fingertip and must not run the four play-button actions.
    await page.evaluate(selector => {
      window.luluActionStarts = [];
      new MutationObserver(records => {
        for (const record of records) if (record.oldValue === null) window.luluActionStarts.push(record.type);
      }).observe(document.querySelector(selector), { attributes: true, attributeFilter: ['data-action'], attributeOldValue: true });
    }, scene);
    await touch('touchStart', [point]);
    await page.waitForTimeout(700);
    await touch('touchEnd', []);
    assert.equal(await page.locator(homeButton).count(), 1, '长按后抬手应留在首页');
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
    assert.equal(await page.locator('.home-content').count(), 1, '轻触头像应留在首页');
    await page.locator(roomButton).tap();
    await roomAndBack(page);
    assert.deepEqual(await learning(page), saved);
  } finally { await page.close(); }
}

// The original 512×512 illustration places the pupil centres at (166,241) and
// (329,241). Measure dark pigment in each fixed eye socket in a browser screenshot.
// A solid patch on the bridge of the nose is a control for movement of the whole face.
async function pupilPixels(page, width, label) {
  const png = await page.locator(scene).screenshot();
  const measured = await page.evaluate(async ({ png, keepImage }) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + png;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const data = ctx.getImageData(0, 0, image.width, image.height).data;
    const scale = image.width / 512;
    const pupils = [166, 329].map(xOrigin => {
      let weight = 0, sumX = 0, sumY = 0;
      for (let y = Math.ceil(218 * scale); y < 266 * scale; y++) {
        for (let x = Math.ceil((xOrigin - 37) * scale); x < (xOrigin + 37) * scale; x++) {
          const i = 4 * (y * image.width + x);
          const dark = Math.max(0, 70 - Math.max(data[i], data[i + 1], data[i + 2]));
          weight += dark;
          sumX += (x + 0.5) * dark;
          sumY += (y + 0.5) * dark;
        }
      }
      return { x: sumX / weight / scale, y: sumY / weight / scale, weight: weight / (scale * scale) };
    });
    const bridge = [];
    for (let y = 216; y < 258; y += 6) {
      for (let x = 219; x < 273; x += 6) {
        const i = 4 * (Math.round(y * scale) * image.width + Math.round(x * scale));
        bridge.push(data[i], data[i + 1], data[i + 2]);
      }
    }
    let crop;
    if (keepImage) {
      const strip = document.createElement('canvas');
      strip.width = Math.round(302 * scale);
      strip.height = Math.round(79 * scale);
      strip.getContext('2d').drawImage(image, Math.round(101 * scale), Math.round(204 * scale),
        strip.width, strip.height, 0, 0, strip.width, strip.height);
      crop = strip.toDataURL('image/png').split(',')[1];
    }
    return { pupils, bridge, crop };
  }, { png: png.toString('base64'), keepImage: !!process.env.LULU_GAZE_SCREENSHOTS });
  assert(measured.pupils.every(p => p.weight > 3000), '两眼应当在实图中有清晰可测的瞳孔');
  if (measured.crop) {
    const dir = process.env.LULU_GAZE_SCREENSHOTS;
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, width + '-' + label + '.png'), Buffer.from(measured.crop, 'base64'));
  }
  return measured;
}

async function directionalGaze(browser, width, mobile, entry = '/') {
  const page = await home(browser, { width, mobile, scale: 2, entry });
  const frameLabel = entry === '/' ? width : 'release-' + width;
  try {
    // Hold blink, button press brightness and idle head tilt still between exposures. Pointer input,
    // eye artwork, pupil transforms, and eye masking remain the real site code.
    await page.addStyleTag({ content:
      '#luluHomeButton{filter:none!important}' +
      '#luluHomeButton :is(.lulu-head,.lulu-look,.lulu-nod){animation:none!important;transition:none!important;transform:none!important}' +
      '#luluHomeButton .lulu-eyes > span:not(.lulu-gaze):not(.lulu-iris){animation:none!important}'
    });
    const portrait = page.locator(scene);
    await portrait.scrollIntoViewIfNeeded();
    const rect = await portrait.boundingBox();
    const point = (x, y) => ({ x: rect.x + x * rect.width / 512, y: rect.y + y * rect.height / 512 });
    const cdp = mobile && await page.context().newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await page.evaluate(() => { window.testPointerTypes = []; document.querySelector('#luluHomeButton')
      .addEventListener('pointercancel', e => window.testPointerTypes.push(e.type)); });
    const center = point(247, 241);
    if (mobile) await touch('touchStart', [center]);
    else await page.mouse.move(center.x, center.y);
    const pictures = {};
    for (const [label, x, y] of [
      ['center', 247, 241], ['left', 20, 241], ['half-right', 339, 241], ['right', 492, 241],
      ['up', 247, 18], ['down', 247, 488], ['diagonal', 465, 465]
    ]) {
      const pos = point(x, y);
      if (mobile) await touch('touchMove', [pos]);
      else await page.mouse.move(pos.x, pos.y);
      await page.waitForTimeout(180);
      const gaze = await portrait.getAttribute('data-gaze');
      assert(label === 'center' ? ['center', 'active'].includes(gaze) : gaze === 'active', '指针移动期间双眼应持续追视：' + label);
      pictures[label] = await pupilPixels(page, frameLabel, label);
    }
    const original = pictures.center;
    for (const [label, shot] of Object.entries(pictures)) {
      const colourChange = original.bridge.reduce((sum, v, i) => sum + Math.abs(v - shot.bridge[i]), 0) / original.bridge.length;
      assert(colourChange < 2, '鼻梁颜色变化过大，不能把整脸位移当作眼睛转动：' + label);
    }
    for (let i = 0; i < 2; i++) {
      const positions = Object.fromEntries(Object.entries(pictures).map(([key, shot]) => [key, shot.pupils[i]]));
      const { center: c, left, right, up, down, diagonal } = positions;
      const label = width + 'px ' + (i ? '右' : '左') + '眼 ' + JSON.stringify(positions);
      assert(c.x - left.x > 2 && right.x - c.x > 2, '瞳孔应向两侧转动 ' + label);
      assert(positions['half-right'].x > c.x + 1 && right.x > positions['half-right'].x + 1,
        '眼睛要按指针距离转动，半程和边缘位置应有区别 ' + label);
      assert(c.y - up.y > 1.4 && down.y - c.y > 1.4, '瞳孔应向上、向下转动 ' + label);
      assert(diagonal.x - c.x > 1.5 && diagonal.y - c.y > 1, '瞳孔应能斜向转动 ' + label);
    }
    assert.deepEqual(await page.evaluate(() => window.testPointerTypes), [], '头像区内上下/斜向拖动不能被页面原生滚动取消');
    if (mobile) await touch('touchEnd', []);
    else await page.mouse.move(rect.x - 8, rect.y - 10);
    await page.waitForTimeout(230);
    assert.equal(await portrait.getAttribute('data-gaze'), null);
    const reset = await pupilPixels(page, frameLabel, 'released');
    assert.equal(await page.locator(homeButton).count(), 1, '拖动后抬手不能进屋');
    for (let i = 0; i < 2; i++) {
      const c = original.pupils[i], end = reset.pupils[i];
      assert(Math.abs(c.x - end.x) < 2 && Math.abs(c.y - end.y) < 2, '松手/离开后两眼均回中');
    }
    if (mobile) {
      const down = point(465, 465);
      await touch('touchStart', [center]);
      await touch('touchMove', [down]);
      await touch('touchCancel', []);
      await page.waitForTimeout(230);
      const cancelled = await pupilPixels(page, frameLabel, 'cancelled');
      for (let i = 0; i < 2; i++) {
        assert(Math.abs(cancelled.pupils[i].x - reset.pupils[i].x) < 1 &&
          Math.abs(cancelled.pupils[i].y - reset.pupils[i].y) < 1, '取消手势后眼神恢复');
      }
      const startScroll = await page.evaluate(() => window.scrollY);
      const outsideX = Math.max(3, rect.x - 20);
      await touch('touchStart', [{ x: outsideX, y: 590 }]);
      for (const y of [570, 540, 500, 460, 415]) await touch('touchMove', [{ x: outsideX, y }]);
      await touch('touchEnd', []);
      await page.waitForFunction(before => window.scrollY > before + 30, startScroll);
    }
  } finally { await page.close(); }
}

async function motionAndVisibility(browser) {
  const page = await home(browser);
  try {
    const portrait = page.locator(scene);
    const rect = await portrait.boundingBox();
    await page.mouse.move(rect.x + rect.width * 0.84, rect.y + rect.height * 0.45);
    await page.locator(scene + '[data-gaze="active"]').waitFor({ state: 'attached' });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator(scene + '[data-live]').waitFor({ state: 'detached' });
    assert.equal(await portrait.getAttribute('data-gaze'), null);
    const staticRight = await pupilPixels(page, 1366, 'reduce-right');
    await page.mouse.move(rect.x + rect.width * 0.08, rect.y + rect.height * 0.45);
    await page.waitForTimeout(180);
    const staticLeft = await pupilPixels(page, 1366, 'reduce-left');
    assert.deepEqual(staticLeft.pupils, staticRight.pupils, '减少动态时两眼在真实屏幕像素中保持原位');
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
    await page.mouse.move(rect.x + rect.width * 0.84, rect.y + rect.height * 0.45);
    await page.locator(scene + '[data-gaze="active"]').waitFor({ state: 'attached' });
    await visibility(true);
    assert.equal(await page.locator(scene + '[data-live], ' + scene + '[data-action], ' + scene + '[data-gaze]').count(), 0);
    await visibility(false);
    await page.locator(scene + '[data-live]').waitFor({ state: 'attached' });
    assert.equal(await portrait.getAttribute('data-gaze'), null, '恢复前台时不应残留旧指针方向');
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
    // Both portrait and room entry remain usable under the routine greeting.
    await page.locator(homeButton).tap();
    assert.equal(await page.locator('.home-content').count(), 1);
    await page.locator(roomButton).tap();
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
    assert.equal(await page.locator('.home-content').count(), 1);
    await page.locator(roomButton).tap();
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

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    await desktopControls(browser);
    await touchControls(browser);
    for (const width of [320, 390, 430, 768, 1366]) await directionalGaze(browser, width, width < 600);
    if (root !== path.resolve('.')) {
      const release = JSON.parse(await fs.readFile(path.join(root, 'release.json'), 'utf8'));
      await directionalGaze(browser, 1366, false, release.page);
    }
    await motionAndVisibility(browser);
    await routineAndSettings(browser);
    await pairedQuestionReward(browser);
    console.log('PASS 五种屏宽的鼠标/触屏双眼追视像素、取消回中、头像外滚动、四种动作、连点、键盘、减少动态、隐藏恢复、日程气泡、关闭主动提醒、严格考试交卷解锁火眼辨双题及重进图鉴。');
  } finally { await browser.close(); }
}

module.exports = { home, root };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
