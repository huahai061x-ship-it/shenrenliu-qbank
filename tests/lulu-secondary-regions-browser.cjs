'use strict';

const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const {home} = require('./lulu-interactions-browser.cjs');

const sceneSelector = '#luluHomeButton .lulu-scene';

async function visualEdges(scene) {
  const png = await scene.screenshot();
  return scene.page().evaluate(async encoded => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + encoded;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const context = canvas.getContext('2d', {willReadFrequently:true});
    context.drawImage(image, 0, 0, 512, 512);
    const pixels = context.getImageData(0, 0, 512, 512).data;
    let greenCount=0, greenX=0, top=512;
    for (let y=0; y<123; y++) for (let x=140; x<400; x++) {
      const i = (512*y+x)*4;
      if (pixels[i+1] > pixels[i]+12 && pixels[i+1] > pixels[i+2]+15) {
        greenCount++;
        greenX+=x;
        top=Math.min(top,y);
      }
    }
    // Across each column the lower brim casts one dark shadow above the forehead.
    // Two valleys separated by a brighter strip expose a displaced copy of this edge.
    let doubled=0;
    for (let x=195; x<291; x++) {
      const greenAt = y => pixels[(512*y+x)*4+1];
      const valleys=[];
      for (let y=146; y<204; y++) {
        if (greenAt(y)<132 && greenAt(y)<greenAt(y-1) && greenAt(y)<=greenAt(y+1)) valleys.push(y);
      }
      const paired=valleys.some((y,i)=>{
        const next=valleys[i+1];
        if (!next || next-y<4 || next-y>13) return false;
        let light=0;
        for(let row=y+1;row<next;row++) light=Math.max(light,greenAt(row));
        return light>Math.max(greenAt(y),greenAt(next))+7;
      });
      if(paired)doubled++;
    }
    return {leafTop:top,leafX:greenX/greenCount,greenCount,doubled};
  },png.toString('base64'));
}

async function runCase(browser,mobile) {
  const page=await home(browser,{mobile,width:mobile?390:1366,scale:2});
  try {
    await page.evaluate(m=>{document.documentElement.dataset.theme=m?'light':'dark';},mobile);
    const scene=page.locator(sceneSelector);
    await scene.scrollIntoViewIfNeeded();
    // Hold idle breathing/blinking at rest; keep the real drag and preset animations.
    await scene.evaluate(el=>{
      for(const animation of el.getAnimations({subtree:true})) {
        if (['lulu-look-around','lulu-blink','lulu-leaf-sway','lulu-inhale','lulu-murmur'].includes(animation.animationName)) {
          animation.pause();animation.currentTime=0;
        }
      }
    });
    const cdp=await page.context().newCDPSession(page);
    const bounds=await scene.boundingBox();
    let pressed=false;
    async function point(type,x,y) {
      const pos={x:bounds.x+x*bounds.width/512,y:bounds.y+y*bounds.height/512};
      if(mobile) {
        const event={down:'touchStart',move:'touchMove',up:'touchEnd'}[type];
        await cdp.send('Input.dispatchTouchEvent',{type:event,touchPoints:type==='up'?[]:[{...pos,force:.72}]});
      } else {
        if(type==='down') pressed=true;
        if(type==='up') pressed=false;
        await cdp.send('Input.dispatchMouseEvent',{...pos,type:{down:'mousePressed',move:'mouseMoved',up:'mouseReleased'}[type],
          pointerType:'pen',button:type==='move'?'none':'left',buttons:pressed?1:0,clickCount:type==='move'?0:1,force:pressed ? 0.72 : 0});
      }
    }

    await point('down',329,29);
    assert.equal(await scene.getAttribute('data-touch-part'),'leaf');
    await point('move',164,-178);
    await page.waitForTimeout(210);
    const up=await visualEdges(scene);
    await point('move',492,189);
    await page.waitForTimeout(210);
    const down=await visualEdges(scene);
    assert(up.greenCount>1300 && Math.min(up.leafTop,down.leafTop)>0 && Math.abs(up.leafX-down.leafX)>9,
      'leaf tip must visibly bend both ways and stay inside the portrait '+JSON.stringify({up,down}));
    await point('up',492,189);
    await page.locator(sceneSelector+'[data-touch-part]').waitFor({state:'detached'});

    const neutral=await visualEdges(scene);
    await point('down',235,169);
    assert.equal(await scene.getAttribute('data-touch-part'),'forehead');
    await point('move',398,329);
    await page.waitForTimeout(210);
    const pulled=await visualEdges(scene);
    assert(pulled.doubled<=Math.max(5,neutral.doubled+3),'one brim shadow when the forehead is pulled '+JSON.stringify({neutral,pulled}));
    await point('up',398,329);
    await page.locator(sceneSelector+'[data-touch-part]').waitFor({state:'detached'});

    await page.locator('#luluPlayButton').click();
    assert.equal(await scene.getAttribute('data-action'),'tilt');
    await point('down',248,333);
    assert.equal(await scene.getAttribute('data-action'),null,'new direct contact takes over the preset');
    assert.equal(await scene.getAttribute('data-touch-part'),'nose');
    await point('up',248,333);
    await page.locator(sceneSelector+'[data-touch-part]').waitFor({state:'detached'});
  } finally {
    await page.close();
  }
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    for (const mobile of [true,false]) await runCase(browser,mobile);
    console.log('PASS 触屏与触笔极限拖动叶尖无裁切、额头与帽沿保持单道阴影，触碰可以接管预设动作。');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
