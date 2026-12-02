'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const { home, root } = require('./lulu-interactions-browser.cjs');

const scene = '#luluHomeButton .lulu-scene';
const regions = [
  ['nose', 248, 333], ['leaf', 303, 42], ['cap', 252, 115],
  ['left-ear', 71, 139], ['right-ear', 431, 140], ['forehead', 240, 212],
  ['left-eye',160,240], ['right-eye',333,240], ['mouth',248,397], ['chin',246,427],
  ['body', 250, 485], ['water', 79, 492]
];

async function pointer(page, mobile) {
  const rect = await page.locator(scene).boundingBox();
  const point = (x, y) => ({ x: rect.x + x * rect.width / 512, y: rect.y + y * rect.height / 512 });
  const cdp = mobile && await page.context().newCDPSession(page);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  return {
    async hover(x,y) {
      if (!mobile) { const p=point(x,y); await page.mouse.move(p.x,p.y); }
    },
    async down(x, y) {
      const p = point(x, y);
      if (mobile) return touch('touchStart', [p]);
      await page.mouse.move(p.x, p.y);
      await page.mouse.down();
    },
    async move(x, y) {
      const p = point(x, y);
      if (mobile) return touch('touchMove', [p]);
      await page.mouse.move(p.x, p.y);
    },
    async up() {
      if (mobile) return touch('touchEnd', []);
      await page.mouse.up();
    },
    async cancel() {
      if (mobile) return touch('touchCancel', []);
      // The real mouse release outside a captured portrait also ends its gesture.
      await page.mouse.move(rect.x - 12, rect.y - 12);
      await page.mouse.up();
    }
  };
}

// Capture rendered pixels at the original artwork's 512px coordinates. Browser
// Canvas decodes the PNG, keeping the regression portable with playwright-core alone.
async function frame(page, screen, id) {
  await page.locator(scene).evaluate(node => {
    const ambient = new Set(['lulu-look-around','lulu-inhale','lulu-leaf-sway','lulu-blink','lulu-murmur','lulu-ripple','lulu-greet']);
    for (const animation of node.getAnimations({ subtree:true })) {
      if (ambient.has(animation.animationName)) { animation.pause(); animation.currentTime = 0; }
    }
  });
  const bytes = await page.locator(scene).screenshot();
  if (process.env.LULU_TOUCH_SCREENSHOTS) {
    const dir = path.join(process.env.LULU_TOUCH_SCREENSHOTS, String(screen));
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, id + '.png'), bytes);
  }
  await page.evaluate(async ({ base64, id }) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + base64;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, 512, 512);
    window.luluTestFrames ??= new Map();
    window.luluTestFrames.set(id, ctx.getImageData(0, 0, 512, 512).data);
  }, { base64: bytes.toString('base64'), id });
}

async function difference(page, a, b, [x, y, w, h]) {
  return page.evaluate(({ a, b, x, y, w, h }) => {
    const im = window.luluTestFrames.get(a), other = window.luluTestFrames.get(b);
    let sum = 0, count = 0;
    for (let yy = y; yy < y + h; yy += 2) {
      for (let xx = x; xx < x + w; xx += 2) {
        const i = (512 * yy + xx) * 4;
        for (let c = 0; c < 3; c++) sum += Math.abs(im[i+c] - other[i+c]);
        count++;
      }
    }
    return sum / (count * 3);
  }, { a, b, x, y, w, h });
}

// Follow the site's original cheek texture through two screenshots via local
// block matching. A colour overlay can change brightness, but cannot translate
// the texture to the left, right, up and down inside an otherwise still face.
async function displacement(page, from, to, cx, cy, axis) {
  return page.evaluate(({ from, to, cx, cy, axis }) => {
    function chroma(id) {
      const rgba = window.luluTestFrames.get(id);
      const out = new Float32Array(512 * 512 * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
        const intensity = Math.max(1, rgba[i]+rgba[i+1]+rgba[i+2]);
        for (let c = 0; c < 3; c++) out[j+c] = rgba[i+c] / intensity;
      }
      return out;
    }
    const a = chroma(from), b = chroma(to);
    const indices = [];
    for (let y = cy-17; y <= cy+17; y += 4) {
      for (let x = cx-22; x <= cx+22; x += 4) indices.push(3*(y*512+x));
    }
    let best = Infinity, vector;
    for (let dy = -32; dy <= 32; dy += 2) {
      for (let dx = -32; dx <= 32; dx += 2) {
        // In a nearly uniform cheek a diagonal colour gradient is ambiguous.
        // Measure translation along the drag axis, allowing a small lateral shift.
        if (axis === 'x' && Math.abs(dy)>6 || axis === 'y' && Math.abs(dx)>6 || axis === 'diagonal' && Math.abs(dx-dy)>8) continue;
        const offset = 3*(dy*512+dx);
        const mean = [0,0,0];
        for (const i of indices) for (let c = 0; c < 3; c++) mean[c] += a[i+c] - b[i+offset+c];
        for (let c = 0; c < 3; c++) mean[c] /= indices.length;
        let err = 0;
        for (const i of indices) {
          for (let c = 0; c < 3; c++) err += Math.abs(a[i+c] - b[i+offset+c] - mean[c]);
        }
        if (err < best) { best = err; vector = { dx, dy }; }
      }
    }
    return vector;
  }, { from, to, cx, cy, axis });
}

async function checkCheek(page, input, screen, left) {
  const part = left ? 'left-cheek' : 'right-cheek';
  const x = left ? 113 : 392, y = 325, key = part + '-';
  const active = page.locator(scene);
  const face = left ? [63, 286, 106, 95] : [330, 286, 110, 95];
  const other = left ? [330, 286, 110, 95] : [63, 286, 106, 95];
  await frame(page, screen, key + 'before');
  await input.down(x, y);
  await page.waitForTimeout(170);
  assert.equal(await active.getAttribute('data-touch-part'), part);
  assert.equal(await active.getAttribute('data-touch-phase'), 'pressed');
  await frame(page, screen, key + 'pressed');
  const imprint = await difference(page, key+'before', key+'pressed', face);
  assert(imprint > 0.2, screen + ' ' + part + ' 按住时原画没有可测的脸颊形变：' + imprint);
  for (const [name, dx, dy] of [['left', -39, 0], ['right', 39, 0], ['up', 0, -34], ['down', 0, 34],
    ['upper-left', -29, -25], ['lower-right', 29, 25], ['left-again', -39, 0]]) {
    await input.move(x + dx, y + dy);
    await page.waitForTimeout(200);
    assert.equal(await active.getAttribute('data-touch-part'), part);
    assert.equal(await active.getAttribute('data-touch-phase'), 'dragging');
    await frame(page, screen, key+name);
  }
  // Track the upper half of each cheek, where the original yellow-to-ochre
  // skin gradient remains identifiable even in the smallest mobile rendering.
  const sampleX = left ? 120 : 380, sampleY = 318;
  const horizontal = await displacement(page, key+'left', key+'right', sampleX, sampleY, 'x');
  const vertical = await displacement(page, key+'up', key+'down', sampleX, sampleY, 'y');
  const diagonal = await displacement(page, key+'upper-left', key+'lower-right', sampleX, sampleY, 'diagonal');
  const sameDirection = await difference(page,key+'left',key+'left-again',face);
  const oppositeDirection = await difference(page,key+'right',key+'left-again',face);
  const details = screen + ' ' + part + ' ' + JSON.stringify({ horizontal, vertical, diagonal, sameDirection, oppositeDirection });
  assert(horizontal.dx >= 4 && vertical.dy >= 4 && diagonal.dx >= 2 && diagonal.dy >= 2 &&
    sameDirection < oppositeDirection * .40,
    '脸颊原有纹理应随同一手势的左右、上下、斜向和反向拖动：' + details);
  const action = await difference(page, key+'left', key+'right', face);
  const still = await difference(page, key+'left', key+'right', other);
  assert(action > 0.5 && still < Math.max(0.8, action * 0.32), '另一侧脸应保持稳定 ' + JSON.stringify({ screen, part, action, still }));
  await input.move(248, 333);
  assert.equal(await active.getAttribute('data-touch-part'), part, '手指经过鼻子不应切换原抓取部位');
  await input.up();
  assert.equal(await active.getAttribute('data-touch-phase'), 'released');
  await frame(page, screen, key+'rebounding');
  const recoil = await difference(page, key+'before', key+'rebounding', face);
  assert(recoil > 0.1, '松手要先回弹，不能瞬间跳回原画 ' + screen + ' ' + part);
  await page.locator(scene+'[data-touch-part]').waitFor({ state: 'detached' });
  await page.waitForTimeout(180);
  await frame(page, screen, key+'restored');
  const remaining = await difference(page, key+'before', key+'restored', face);
  assert(remaining < 0.6, '回弹后原画未复位 ' + screen + ' ' + part + ' ' + remaining);

}

// The sclera is pale and low in saturation. Measuring its visible area avoids
// interpreting a one-pixel registration change at an iris edge as a second blink.
async function eyeAperture(page, id, left) {
  return page.evaluate(({ id,left }) => {
    const data = window.luluTestFrames.get(id);
    const start = left ? 120 : 301, end = left ? 193 : 372;
    let count = 0, sumX = 0, sumY = 0;
    for (let y = 211; y < 267; y++) for (let x = start; x < end; x++) {
      const i = 4*(y*512+x), green = data[i+1], blue = data[i+2];
      if (green > 135 && blue > 130 && blue > .76*green) { count++; sumX += x; sumY += y; }
    }
    return { area:count, x:sumX/count, y:sumY/count };
  },{ id,left });
}

async function leafCenter(page, frame) {
  return page.evaluate(id => {
    const data = window.luluTestFrames.get(id);
    let weight = 0, sum = 0;
    for (let y = 0; y < 75; y++) {
      for (let x = 175; x < 394; x++) {
        const i = (512*y+x)*4;
        const green = Math.max(0, data[i+1] - Math.max(data[i],data[i+2]) - 7);
        sum += x*green;
        weight += green;
      }
    }
    return sum / weight;
  }, frame);
}

async function checkHat(page, input, screen) {
  const portrait = page.locator(scene);
  // Follow the peel texture on the crown and its narrow, curved edges. Drag the
  // sides along the seam and the lower band horizontally to keep it in view.
  const grips = [
    { zone:'crown', x:292, y:125, dx:38, dy:0, box:[260,98,66,48] },
    { zone:'left-rim', x:58, y:218, dx:0, dy:30, box:[43,193,36,49] },
    { zone:'right-rim', x:438, y:218, dx:0, dy:30, box:[421,193,38,49] },
    { zone:'lower-rim', x:248, y:458, dx:36, dy:0, box:[210,444,76,22] }
  ];
  for (const { zone, x, y, dx, dy, box } of grips) {
    const key = 'cap-' + zone + '-';
    // Hovering the site's buttons can translate them by a fractional CSS pixel.
    // Take both exposures with the cursor over the same part of the portrait.
    await input.hover(x,y);
    await frame(page,screen,key+'rest');
    await input.down(x,y);
    assert.equal(await portrait.getAttribute('data-touch-part'),'cap',zone+' should hit the orange peel');
    assert.equal(await portrait.getAttribute('data-cap-zone'),zone);
    await portrait.locator('.lulu-cap-surface').waitFor({ state:'visible' });
    await page.waitForTimeout(160);
    await frame(page,screen,key+'press');
    for (const sign of [-1,1]) {
      await input.move(x+sign*dx,y+sign*dy);
      await page.waitForTimeout(190);
      assert.equal(await portrait.getAttribute('data-cap-zone'),zone,'reversing must retain the original grip');
      await frame(page,screen,key+(sign<0?'pull':'reverse'));
    }
    const pressed = await difference(page,key+'rest',key+'press',box);
    const reversed = await difference(page,key+'pull',key+'reverse',box);
    const far = await difference(page,key+'pull',key+'reverse',[186,283,122,80]);
    const detail = JSON.stringify({ screen, zone, pressed, reversed, far });
    assert(pressed > .55 && reversed > 1.0,'press and drag must visibly reshape the touched peel '+detail);
    assert(far < Math.max(.65,reversed*.20),'a hat tug must keep the distant muzzle still '+detail);
    if (zone==='crown') {
      const move = await displacement(page,key+'pull',key+'reverse',x,y,'x');
      assert(move.dx >= 4,'dragging across the crown should displace its original texture '+JSON.stringify(move));

    }
    await input.up();
    assert.equal(await portrait.getAttribute('data-touch-phase'),'released');
    await frame(page,screen,key+'release');
    assert(await difference(page,key+'rest',key+'release',box) > .1,'cap should rebound before settling '+zone);
    await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
    await input.hover(x,y);
    await frame(page,screen,key+'settled');
    const residual = await difference(page,key+'rest',key+'settled',box);
    assert(residual < .65,'cap must return to its original pixels '+JSON.stringify({zone,residual,screen}));
  }
  await input.down(35,50);
  assert.equal(await portrait.getAttribute('data-touch-part'),null,'empty space above the left ear is outside the cap');
  await input.up();
}

async function penInput(page) {
  const rect=await page.locator(scene).boundingBox();
  const cdp=await page.context().newCDPSession(page);
  function send(type,x,y,force) {
    return cdp.send('Input.dispatchMouseEvent',{
      type,x:rect.x+x*rect.width/512,y:rect.y+y*rect.height/512,
      button:type==='mouseMoved'?'none':'left',buttons:type==='mouseReleased'?0:1,
      clickCount:type==='mouseMoved'?0:1,pointerType:'pen',force,tiltX:28,tiltY:12
    });
  }
  let last;
  return {
    down(x,y) { last=[x,y];return send('mousePressed',x,y,.36); },
    move(x,y) { last=[x,y];return send('mouseMoved',x,y,.92); },
    up() { return send('mouseReleased',...last,0); }
  };
}

async function crownSource(page) {
  await page.evaluate(async () => {
    const head=document.querySelector('#luluHomeButton .lulu-head');
    const url=getComputedStyle(head).backgroundImage.match(/url\(["']?(.*?)["']?\)/)[1];
    const img=new Image();img.src=url;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0,512,512,0,0,512,512);
    window.crownReferencePixels=ctx.getImageData(0,0,512,512).data;
  });
}

// Compare both the source alpha and what was actually composited over the site's
// theme. Scan every column of the crown and every originally solid interior pixel,
// including areas temporarily covered by the green leaf in the composed image.
async function crownIntegrity(page,rest,current) {
  return page.evaluate(({rest,current})=>{
    const reference=window.crownReferencePixels;
    const render=document.querySelector('.lulu-cap-surface').getContext('2d').getImageData(0,0,512,512).data;
    const before=window.luluTestFrames.get(rest), after=window.luluTestFrames.get(current);
    const pixel=(x,y)=>4*(512*y+x);
    function orange(im,k) { return im[k+3]>140 && im[k]>120 && im[k]>im[k+1]+25 && im[k+1]>im[k+2]+18; }
    function green(im,k) { return im[k+1]>im[k]+7 && im[k+1]>im[k+2]+13; }
    function material(im,k) { return im[k]>im[k+2]+15 || green(im,k); }
    // Three consecutive orange rows reject loose semi-transparent sprout hairs.
    function orangeTop(im,x) {
      for(let y=34;y<154;y++){
        const k=pixel(x,y);
        if(orange(im,k)&&orange(im,k+2048)&&orange(im,k+4096))return y;
      }
      return null;
    }
    // Trace the actual stalk down from its green upper portion. Detached green
    // fringes baked into the static head cannot stand in for a connected stem.
    const stalk=new Uint8Array(512*125),queue=[];
    function visit(x,y){
      if(x<185||x>369||y<0||y>=125)return;
      const p=512*y+x;
      if(stalk[p]||!green(after,4*p))return;
      stalk[p]=1;queue.push(p);
    }
    for(let y=0;y<34;y++)for(let x=202;x<272;x++)visit(x,y);
    for(let i=0;i<queue.length;i++){
      const x=queue[i]%512,y=Math.floor(queue[i]/512);
      visit(x-1,y);visit(x+1,y);visit(x,y-1);visit(x,y+1);
    }
    let checked=0,scanWidth=0,worstDrop=0,missing=0,background=0,rootColumns=0,alphaError=0;
    // Check the full antialiased outline, not just the first solid row. This
    // also detects duplicated silhouettes and enclosed transparent islands.
    for(let y=0;y<190;y++)for(let x=0;x<512;x++){
      const a=pixel(x,y)+3;
      alphaError=Math.max(alphaError,Math.abs(render[a]-reference[a]));
    }
    for(let x=16;x<497;x++){
      const top=orangeTop(reference,x);
      if(top===null)continue;
      scanWidth++;
      let actual=top;
      while(actual<177&&render[pixel(x,actual)+3]<160)actual++;
      worstDrop=Math.max(worstDrop,actual-top);
      const viewTop=orangeTop(before,x);
      for(let y=top+6;y<185;y++){
        const k=pixel(x,y);
        if(reference[k+3]<225)continue;
        checked++;
        if(render[k+3]<155)missing++;
        if(viewTop!==null && y>=viewTop+6 && material(before,k) && !material(after,k))background++;
      }
      if(x<225||x>261)continue;
      // Count independent columns where the green stalk actually meets the peel.
      for(let y=37;y<103;y++){
        const k=pixel(x,y);
        if(!stalk[k/4]||!stalk[k/4-512])continue;
        let joined=false;
        for(let dy=1;dy<=4&&!joined;dy++){
          for(let dx=-1;dx<=1;dx++)if(orange(after,pixel(x+dx,y+dy))){joined=true;break;}
        }
        if(joined){rootColumns++;break;}
      }
    }
    return {checked,scanWidth,worstDrop,missing,background,rootColumns,alphaError};
  },{rest,current});
}

async function crownGestures(page,kind,theme) {
  const portrait=page.locator(scene);
  await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  await portrait.scrollIntoViewIfNeeded();
  await page.addStyleTag({content:
    '#luluHomeButton :is(.lulu-look,.lulu-nod,.lulu-head){transform:none!important;animation:none!important;transition:none!important} '+
    '#luluHomeButton .lulu-sprout>span{animation:none!important}'});
  await crownSource(page);
  const input=kind==='pen'?await penInput(page):await pointer(page,kind==='touch');
  const key='crown-'+kind+'-'+theme;
  await frame(page,key,'neutral');
  let maxAlphaError=0,maxDrop=0,minConnection=Infinity;
  function verify(result,x,y,name) {
    const detail=JSON.stringify({kind,theme,x,y,name,...result});
    assert(result.checked>24000 && result.scanWidth>330,'crown scan coverage '+detail);
    assert(result.alphaError<=2 && result.worstDrop<=5 && result.missing===0 && result.background===0,
      'the peel must not expose the background along its crown or inside the shell '+detail);
    assert(result.rootColumns>=3,'the separately rendered stem must meet the original peel '+detail);
    maxAlphaError=Math.max(maxAlphaError,result.alphaError);maxDrop=Math.max(maxDrop,result.worstDrop);
    minConnection=Math.min(minConnection,result.rootColumns);
  }
  for(const [index,[x,y]] of [[306,75],[258,70],[344,94],[166,96]].entries()){
    await page.evaluate(()=>document.addEventListener('pointerdown',event=>{window.crownInputType=event.pointerType},{once:true,capture:true}));
    await input.down(x,y);
    assert.equal(await page.evaluate(()=>window.crownInputType),kind);
    assert.equal(await portrait.getAttribute('data-cap-zone'),'crown','crown grip '+[x,y]);
    await portrait.locator('.lulu-cap-surface').waitFor({state:'visible'});
    for(const [name,dx,dy] of [['down',18,123],['outward',86,110],['reverse',-80,-28]]){
      await input.move(x+dx,y+dy);
      await page.waitForTimeout(160);
      const id=index+'-'+name;
      await frame(page,key,id);
      verify(await crownIntegrity(page,'neutral',id),x,y,name);
    }
    const box=[x-20,y+4,40,33];
    const change=await difference(page,index+'-outward',index+'-reverse',box);
    assert(change>.7,'peel texture must still respond in opposite directions '+[kind,theme,x,y,change]);
    await input.up();
    if(index===0) {
      await frame(page,key,'first-release');
      verify(await crownIntegrity(page,'neutral','first-release'),x,y,'rebound');
    }
    await page.locator(scene+'[data-touch-part]').waitFor({state:'detached'});
  }
  return {maxAlphaError,maxDrop,minConnection};
}

const crownDevices=[['touch',390],['pen',768],['mouse',1366]];
async function checkCrownCases(browser) {
  const entry=root===path.resolve('.')?'/':JSON.parse(await fs.readFile(path.join(root,'release.json'),'utf8')).page;
  for(const [kind,width] of crownDevices)for(const theme of ['light','dark']){
    const page=await home(browser,{width,mobile:kind==='touch',scale:2,entry});
    try { console.log(kind,theme,await crownGestures(page,kind,theme)); }
    finally { await page.close(); }
  }
  console.log('PASS 帽顶四个近边缘抓点的长拖与反向；逐列轮廓、帽内透明度、实际背景、叶根连接与橘皮纹理；六种输入和主题组合。');
}

async function checkPortraitHover(page) {
  const button=page.locator('#luluHomeButton');
  await page.mouse.move(3,3);
  await page.waitForTimeout(180);
  const before=await button.boundingBox();
  await page.mouse.move(before.x+before.width/2,before.y+before.height/4);
  await page.waitForTimeout(180);
  const hovered=await button.boundingBox();
  await page.mouse.down();
  const pressed=await button.boundingBox();
  await page.mouse.up();
  for (const rect of [hovered,pressed]) {
    assert(Math.abs(rect.x-before.x)<.2 && Math.abs(rect.y-before.y)<.2,
      'the portrait must stay under the pointer during hover and press '+JSON.stringify({before,rect}));
  }
  await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
}

async function checkLowerSeam(page,input) {
  // At x=250 the original hood is opaque through y=471 and transparent from
  // y=473. Sample on both sides with room for touch-coordinate rounding.
  for (const [y,part] of [[468,'cap'],[475,'body']]) {
    await input.down(250,y);
    assert.equal(await page.locator(scene).getAttribute('data-touch-part'),part,'lower seam y='+y);
    await input.up();
    await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
  }
}

async function checkParts(page, input, screen) {
  const portrait = page.locator(scene);
  const status = page.locator('#luluActionStatus');
  const messages = new Set();
  for (const [name, x, y] of regions) {
    let fixedGaze;
    const eyePart = name.endsWith('-eye'), oralPart = name === 'mouth' || name === 'chin';
    if (eyePart || oralPart) {
      // Isolate eyelid and mouth expressions from pointer gaze and head tilt.
      fixedGaze = await page.addStyleTag({ content:
        '#luluHomeButton{filter:none!important}' +
        '#luluHomeButton .lulu-gaze{visibility:hidden!important}' +
        '#luluHomeButton :is(.lulu-look,.lulu-head,.lulu-nod){transform:none!important;animation:none!important}'
      });
      await frame(page,screen,name+'-open');
    }
    await input.down(x, y);
    assert.equal(await portrait.getAttribute('data-touch-part'), name, '触点命中部位 ' + name);
    if (fixedGaze) {
      await page.waitForTimeout(120);
      await frame(page,screen,name+'-pressed');
    }
    if (eyePart) {
      const left = name === 'left-eye';
      const open = await eyeAperture(page,name+'-open',left), wink = await eyeAperture(page,name+'-pressed',left);
      const other = await eyeAperture(page,name+'-open',!left), stable = await eyeAperture(page,name+'-pressed',!left);
      assert(wink.area < .75*open.area && Math.abs(stable.area/other.area-1) < .1 &&
        Math.hypot(stable.x-other.x,stable.y-other.y) < 3,
        '按一只眼应只改变该眼的眼睑开度 ' + JSON.stringify({ name, open, wink, other, stable }));
    }
    if (oralPart) {
      const mouth = await difference(page,name+'-open',name+'-pressed',[211,379,69,43]);
      assert(mouth > 1.2, '触碰嘴/下巴应在真实嘴部产生表情 ' + JSON.stringify({ name, mouth }));
    }
    if (['leaf','nose','body'].includes(name)) {
      await page.waitForTimeout(90);
      await frame(page, screen, name+'-press');
      for (const [id, dx] of [['left', -33], ['right', 33]]) {
        await input.move(x+dx, y);
        await page.waitForTimeout(100);
        await frame(page, screen, name+'-'+id);
      }
      const box = { leaf: [220,0,140,70], nose: [174,280,142,129], body: [123,422,240,82] }[name];
      const change = await difference(page, name+'-left', name+'-right', box);
      assert(change > 0.25, '对同一部位反向拖动应该在该处产生不同画面 ' + screen + ' ' + name + ' ' + change);
      if (name === 'leaf') {
        const left = await leafCenter(page,'leaf-left'), right = await leafCenter(page,'leaf-right');
        assert(right - left > 2, '叶片绿色轮廓应分别向不同拖动方向倾斜 ' + JSON.stringify({ screen, left, right }));
      }
    }
    await input.up();
    await page.locator(scene+'[data-touch-part]').waitFor({ state: 'detached' });
    if (fixedGaze) await fixedGaze.evaluate(style => style.remove());
    const line = (await status.textContent()).trim();
    assert(line.length, name + ' 应有可读反馈');
    messages.add(line);
  }
  assert(messages.size >= 6, '按不同部位应得到有区别的反馈');
}

async function regionChecks(browser, width, mobile, entry = '/') {
  const page = await home(browser, { width, mobile, scale: 2, entry });
  const screen = entry === '/' ? width : 'release-' + width;
  try {
    const portrait = page.locator(scene);
    await portrait.scrollIntoViewIfNeeded();
    if (!mobile) await checkPortraitHover(page);
    const input = await pointer(page, mobile);
    // Hold ambient breathing, blinking, head tilt and global button brightness
    // constant between exposures. Cheek renderer and touch-part styles stay active.
    const fixed = await page.addStyleTag({ content: [
      '#luluHomeButton{filter:none!important}',
      '#luluHomeButton :is(.lulu-head,.lulu-look,.lulu-nod){animation:none!important;transition:none!important;transform:none!important}',
      '#luluHomeButton :is(.lulu-sprout>span,.lulu-eyes>span,.lulu-mouth>span,.lulu-torso){animation:none!important}'
    ].join('\n') });
    await checkCheek(page, input, screen, true);
    await checkCheek(page, input, screen, false);
    await checkLowerSeam(page,input);
    if (width===390 || width===1366) await checkHat(page,input,screen);
    await fixed.evaluate(style => style.remove());
    await checkParts(page, input, screen);
    await input.down(120,334);
    await input.move(143,355);
    await input.cancel();
    await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
    assert.equal(await page.locator('.home-content').count(), 1);
    if (width === 390 || width === 1366) {
      await page.emulateMedia({ reducedMotion:'reduce' });
      await page.locator(scene+'[data-live]').waitFor({ state:'detached' });
      const solid = await page.addStyleTag({ content:'#luluHomeButton{filter:none!important}' });
      await frame(page,screen,'reduce-before');
      await input.down(120,334);
      await input.move(148,360);
      await frame(page,screen,'reduce-drag');
      assert((await difference(page,'reduce-before','reduce-drag',[62,282,105,103])) < .7,
        '减少动态时拖脸应保持原画静止');
      const hint = page.locator('#luluTouchHint');
      assert(await hint.isVisible() && (await hint.innerText()).trim() === (await page.locator('#luluActionStatus').textContent()).trim(),
        '减少动态时触碰仍应有可见文字与读屏反馈');
      await input.up();
      await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
      await frame(page,screen,'reduce-hat-before');
      await input.down(292,125);
      await input.move(327,146);
      await frame(page,screen,'reduce-hat-drag');
      assert((await difference(page,'reduce-hat-before','reduce-hat-drag',[254,94,78,53])) < .7,
        '减少动态时拖动帽冠应保持原画静止');
      assert(await hint.isVisible() && /帽|橘/.test(await hint.innerText()),'帽子仍应有部位文字反馈');
      await input.up();
      await page.locator(scene+'[data-touch-part]').waitFor({ state:'detached' });
      await solid.evaluate(style => style.remove());
      await page.emulateMedia({ reducedMotion:'no-preference' });
      await page.locator(scene+'[data-live]').waitFor({ state:'attached' });
      await input.down(120,334);
      await input.move(144,347);
      await page.evaluate(() => {
        Object.defineProperty(document,'hidden',{ configurable:true, value:true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      assert.equal(await portrait.getAttribute('data-touch-part'), null, '退到后台应收掉变形');
      await input.up();
    }
  } finally { await page.close(); }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  try {
    if(process.argv.includes('--crown'))return await checkCrownCases(browser);
    for (const width of [320,390,430,768,1366]) await regionChecks(browser, width, width < 600);
    if (root !== path.resolve('.')) {
      const release = JSON.parse(await fs.readFile(path.join(root,'release.json'),'utf8'));
      await regionChecks(browser,1366,false,release.page);
    }
    console.log('PASS 五种屏宽及固定版本的双颊拖动、帽冠与三侧帽沿的分区形变和回弹、局部触碰、减少动态及清理。');
  } finally { await browser.close(); }
}

module.exports={frame,difference,pointer,penInput,crownGestures};

if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
