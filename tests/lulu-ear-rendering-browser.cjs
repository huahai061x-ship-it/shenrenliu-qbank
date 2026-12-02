'use strict';

const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { home } = require('./lulu-interactions-browser.cjs');
const { frame, difference, pointer, penInput } = require('./lulu-touch-regions-browser.cjs');

const portrait = '#luluHomeButton .lulu-scene';

async function nativePan(page,x,y,expectedPart,allowScroll) {
  await page.locator(portrait+'[data-touch-part]').waitFor({state:'detached'});
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
  await page.waitForTimeout(120);
  const input=await pointer(page,true), scene=page.locator(portrait);
  const before=await page.evaluate(()=>scrollY);
  await input.down(x,y);
  assert.equal(await scene.getAttribute('data-touch-part'),expectedPart);
  for (let j=1; j<=5; j++) {
    await input.move(x,y-j*42);
    await page.waitForTimeout(22);
  }
  if (!allowScroll) assert.equal(await scene.getAttribute('data-touch-part'),expectedPart);
  await input.up();
  await page.waitForTimeout(240);
  const delta=await page.evaluate(()=>scrollY)-before;
  assert(allowScroll ? delta>15 : delta===0,'native touch pan '+JSON.stringify({x,y,expectedPart,allowScroll,delta}));
  await page.locator(portrait+'[data-touch-part]').waitFor({state:'detached'});
}

// In the original artwork each ear has one dark orange bowl surrounded by a
// gold rim. Count connected bowls on the visible ear side of the hood seam.
async function earShape(page, id, left) {
  return page.evaluate(({ id, left }) => {
    const rgba = window.luluTestFrames.get(id);
    const width = 94, height = 92;
    const bowl = new Uint8Array(width * height), gold = new Uint8Array(width * height);
    for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
      const x = col + 19, y = row + 94;
      const i = 4 * (y * 512 + (left ? x : 497 - x));
      const r = rgba[i], g = rgba[i+1], b = rgba[i+2], index = row * width + col;
      gold[index] = Number(r > 128 && r > g+15 && r > b+38);
      bowl[index] = Number(x < 85-(y-131)*.69 && g < 115 && r > 135 && r-g > 83 && g-b > 27);
    }
    function components(mask) {
      const groups = [];
      for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        const stack = [i], group = [];
        mask[i] = 0;
        while (stack.length) {
          const at = stack.pop(), row = Math.floor(at / width), col = at % width;
          group.push(at);
          for (let y = Math.max(0,row-1); y <= Math.min(height-1,row+1); y++) {
            for (let x = Math.max(0,col-1); x <= Math.min(width-1,col+1); x++) {
              const next = y*width+x;
              if (mask[next]) { mask[next]=0; stack.push(next); }
            }
          }
        }
        groups.push(group);
      }
      return groups.sort((a,b) => b.length-a.length);
    }
    const cavities = components(bowl).filter(group => group.length >= 20);
    const shapes = components(gold).filter(group => group.length >= 16);
    const primary = cavities[0] || [];
    const weighted = fn => primary.reduce((sum,p) => sum+fn(p),0) / primary.length;
    // This point is safely on the opaque hood, inward of both ear roots. The
    // visible lobe and the hood must remain a single silhouette through a drag.
    const hoodAnchor = (156-94)*width+100-19;
    const connected = shapes.some(group => group.includes(hoodAnchor) && group.includes(primary[0]));
    // On dark backgrounds a partially transparent, one-pixel diagonal can be
    // seen at the ear root even when its rendered silhouette remains connected.
    const surface = document.querySelector('.lulu-ear-surface');
    let rootAlpha = 255;
    if (surface && !surface.hidden) {
      const x0 = left ? 55 : 404, y0 = 125, w = 40, h = 32;
      const samples = surface.getContext('2d').getImageData(x0,y0,w,h).data;
      for (let y=y0;y<y0+h;y++) {
        const root = Math.round((left?75:424) + (left?-1:1)*.70*(y-140));
        for (let x=root-2;x<=root+2;x++) rootAlpha=Math.min(rootAlpha,samples[4*((y-y0)*w+x-x0)+3]);
      }
    }
    return { bowls:cavities.length, islands:shapes.length, connected, rootAlpha,
      area:primary.length, x:weighted(p => (p%width)+19), y:weighted(p => Math.floor(p/width)+94) };
  }, {id,left});
}

async function checkEars(page, width, kind, theme) {
  const active = page.locator(portrait);
  await active.scrollIntoViewIfNeeded();
  await page.evaluate(theme => {document.documentElement.dataset.theme=theme;}, theme);
  // Compare ear deformation in the head's coordinate system while leaving all
  // ear layers, the original background and the actual hit targets active.
  await page.addStyleTag({ content:
    '#luluHomeButton{filter:none!important} #luluHomeButton :is(.lulu-head,.lulu-look,.lulu-nod){animation:none!important;transition:none!important;transform:none!important}' });
  const input = kind==='pen' ? await penInput(page) : await pointer(page,kind==='touch');
  const screen = 'ear-'+width+'-'+kind;
  const atRest = {};
  async function snapshot(id,left) {
    await frame(page,screen,id);
    const shape = await earShape(page,id,left), details = screen+' '+id+' '+JSON.stringify(shape);
    assert.equal(shape.bowls,1,'one visible inner ear per side '+details);
    assert.equal(shape.islands,1,'one connected outer rim '+details);
    assert(shape.connected,'ear stays attached to the hood '+details);
    assert(shape.rootAlpha>=248,'the solid ear root must not reveal the page background '+details);
    return shape;
  }
  for (const [side,x,y,sign] of [['left',71,139,-1],['right',431,140,1]]) {
    const left = side==='left';
    const rest = await snapshot(side+'-rest',left);
    atRest[side] = rest;
    await input.down(x,y);
    assert.equal(await active.getAttribute('data-touch-part'),side+'-ear');
    await input.move(x-sign*64,y+69);
    await page.waitForTimeout(210);
    const inward = await snapshot(side+'-in-down',left);
    await input.move(x+sign*61,y-57);
    await page.waitForTimeout(210);
    const outward = await snapshot(side+'-out-up',left);
    assert(inward.x-outward.x>2 && inward.y-outward.y>2,'the ear bowl should follow the reversal '+JSON.stringify({inward,outward}));
    await input.up();
    assert.equal(await active.getAttribute('data-touch-phase'),'released');
    await snapshot(side+'-releasing',left);
    await page.locator(portrait+'[data-touch-part]').waitFor({state:'detached'});
    const settled = await snapshot(side+'-settled',left);
    assert(Math.hypot(rest.x-settled.x,rest.y-settled.y)<1.4,'ear returns to original position '+screen);
  }
  // An immediate change of target must also clear the old ear's deformation.
  await input.down(71,139); await input.move(130,205); await input.up();
  await input.down(431,140); await input.move(380,204);
  await page.waitForTimeout(220);
  await snapshot('rapid-right',false);
  const oldEar = await earShape(page,'rapid-right',true);
  assert.equal(oldEar.bowls,1);
  assert(Math.hypot(oldEar.x-atRest.left.x,oldEar.y-atRest.left.y)<1.4,'switching ears restores the previous ear');
  await input.up();
  if (kind==='touch') {
    await nativePan(page,55,44,null,true);
    await nativePan(page,484,47,null,true);
    await nativePan(page,71,139,'left-ear',false);
    await nativePan(page,79,492,'water',false);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator(portrait+'[data-live]').waitFor({state:'detached'});
    await frame(page,screen,'reduced-rest');
    await input.down(71,139);
    assert.equal(await active.getAttribute('data-touch-part'),'left-ear');
    await input.move(135,208);
    await frame(page,screen,'reduced-ear');
    assert(await difference(page,'reduced-rest','reduced-ear',[40,100,61,78])<.65,
      'reduced motion keeps the single original ear in place');
    await input.up();
    await nativePan(page,71,139,'left-ear',true);
  }
}

const cases = [[390,'touch','light'],[768,'pen','dark'],[1366,'mouse','dark']];
async function main() {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    for (const [width,kind,theme] of cases) {
      const page = await home(browser,{width,mobile:kind==='touch',scale:2});
      try { await checkEars(page,width,kind,theme); }
      finally { await page.close(); }
    }
    console.log('PASS 左右耳按压、斜拉、反向、连续切换和复位始终单耳窝、单轮廓，覆盖鼠标、触屏与触笔。');
  } finally { await browser.close(); }
}
module.exports = { checkEars, cases };
if (require.main===module) main().catch(e=>{console.error(e);process.exitCode=1;});
