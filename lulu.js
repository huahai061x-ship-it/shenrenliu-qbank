// The inline preview appears immediately; optional full artwork never blocks updates.
(() => {
'use strict';
const LINES=Object.freeze(['点击我试试吧～','学习记录和掌握地图，藏在我这里！','我是水豚噜噜，你的摸鱼搭子。','今天也慢慢来，答对一题是一题。','橘子帽戴好了，开刷！','先喝口水，再和题目碰个面。','我的帽子不是零食，不许偷吃。','你负责进步，我负责可爱。','这道题不会？先别急，回头再见。','噜噜今日计划：晒太阳，陪你刷题。','偷偷告诉你：点我有个学习小屋。','我刚发了会儿呆，你呢？','别和昨天的自己吵架，今天接着学。','学习记录我看家，错题还得你拿下。','天气不重要，橘子帽一直在线。','点点噜噜，看看你的掌握地图。',
  '橘子没掉，是我看见“不包括”歪了下头。','我把水池边的位置晒暖了，坐这儿看题。',
  '四个选项又碰面了？先看看今天的题干叫谁。','题干多了个“主要”？噜噜把小爪子收回来了。',
  '你读完最后一项，我再把橘子翻个面。','背出个字母可难为我了。它搬到下一行，我还认得它吗？',
  '判断题里哪个词让你摇头？我也要听。','这张橘子皮当书签，下回从你卡住的地方翻。',
  '小屋今天开张，收一张错题，送一个晒太阳的位置。','我最喜欢水面安静的时候，连小橘子的倒影都看得清。',
  '今天谁来坐头顶？哦，还是这颗橘子。','要看我翻身吗？先帮我扶一下帽子。']);
const REACTIONS={
  tilt:['嗯？我把脑袋歪过来，你再说一遍。','从这个角度看，橘子好像大了一圈。','左耳朵借你一会儿，右耳朵在晒太阳。','再歪一点，帽子就要顺着耳朵滑下去啦。'],
  leaf:['这片叶子归我，橘子还得留在头上。','帽檐长叶子了？快让我对着水面瞧瞧。','叶尖蹭到鼻子了，等我忍住这个喷嚏。','给你留一片叶子，夹在今天想重看的那道题里。'],
  dip:['咕嘟。谁说戴着橘子不能泡水？','水到下巴刚刚好，再深就要捞帽子啦。','橘子浮起来了，我往上顶一下。','水圈荡到池边之前，容我再泡一下。'],
  shake:['甩干毛啦！橘子还在，放心。','数到三我就甩水，你先护好题本。','左一滴，右一滴，帽子底下藏着最后一滴。','刚甩完毛，我比刚才圆了一圈。']
};
function makeRotation(lines,opening){
  let remaining=[],last;
  return ()=>{
    if(!remaining.length)remaining=[...lines];
    const choices=remaining.filter(line=>line!==last);
    const line=(!last&&opening)||choices[Math.floor(Math.random()*choices.length)]||remaining[0];
    remaining.splice(remaining.indexOf(line),1);
    last=line;
    return line;
  };
}
const nextLine=makeRotation(LINES,LINES[0]);
const reactionDraws=new Map(Object.entries(REACTIONS).map(([action,lines])=>[action,makeRotation(lines)]));
let nextTimer=null,hideTimer=null;
function stop(){if(nextTimer!==null)clearTimeout(nextTimer);if(hideTimer!==null)clearTimeout(hideTimer);nextTimer=hideTimer=null;const bubble=document.querySelector('#luluSpeech');bubble?.classList.add('lulu-quiet');}
function active(){return !document.hidden&&!!document.querySelector('#luluHomeButton')?.isConnected;}
function show(line){const bubble=document.querySelector('#luluSpeech');if(!active()||!bubble)return;bubble.removeAttribute?.('data-user-speech');bubble.textContent=line;bubble.classList.remove('lulu-quiet');hideTimer=setTimeout(()=>{bubble.classList.add('lulu-quiet');hideTimer=null},6500);}
function schedule(){nextTimer=setTimeout(()=>{nextTimer=null;if(!active())return;show(nextLine());schedule()},22000+Math.floor(Math.random()*14000));}
function react(action){
  const line=reactionDraws.get(action)?.();
  if(line&&active()){clearTimeout(nextTimer);clearTimeout(hideTimer);show(line);schedule();}
  return line||'';
}
function imageMarkup(width,height,alt=''){const art=window.LULU_ART;return `<img src="${art?.preview||'lulu-mascot.png'}" ${art?`data-lulu-src="${art.src}"`:''} width="${width}" height="${height}" alt="${alt}" draggable="false">`;}
const pending=new Map(),ready=new Map();
function loadImages(){for(const element of document.querySelectorAll?.('img[data-lulu-src]')||[]){const src=new URL(element.dataset.luluSrc,document.baseURI).href;if(ready.has(src)){element.src=src;continue;}if(!pending.has(src)){pending.set(src,new Promise(resolve=>{const picture=new Image();picture.onload=()=>{ready.set(src,true);resolve(true);};picture.onerror=()=>resolve(false);picture.src=src;}).finally(()=>pending.delete(src)));}pending.get(src).then(ok=>{if(ok&&element.isConnected)element.src=src;});}}
function mount(){loadImages();stop();if(!active())return;window.LULU_PORTRAIT?.mount();show(nextLine());schedule();}
window.addEventListener?.('online',loadImages);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else mount();});
window.LULU={mount,stop,pauseSpeech:stop,nextLine,react,LINES,imageMarkup,loadImages};
})();

(() => {
  'use strict';
  if(typeof URL!=='function'||typeof matchMedia!=='function'||!document.baseURI)return;
  const asset = new URL('media/lulu-188a3aa87a4b6676.webp',document.baseURI).href;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const style=document.querySelector('#lulu-home-motion');
  const originalStop=window.LULU.stop;
  let stage, observer, visible=false, texture, loaded=false;

  const actions=['tilt','leaf','dip','shake'];
  const descriptions={tilt:'噜噜歪了歪头。',leaf:'噜噜抖了抖头顶的叶子。',dip:'噜噜往水里泡了泡。',shake:'噜噜甩了甩水。'};
  let actionIndex=0, actionTimer, hold, swallowTap=false, handlers;
  function play(){
    if(!stage?.isConnected || document.hidden || stage.hasAttribute('data-action'))return;
    const action=actions[actionIndex];
    actionIndex=(actionIndex+1)%actions.length;
    stage.dataset.action=action;
    const bubble=document.querySelector('#luluSpeech');
    const line=window.LULU.react(action);
    if(bubble)bubble.dataset.userSpeech='';
    const status=document.querySelector('#luluActionStatus');
    if(status)status.textContent=descriptions[action]+line;
    actionTimer=setTimeout(()=>{stage?.removeAttribute('data-action');actionTimer=null},800);
  }
  function clearHold(){
    clearTimeout(hold?.timer);
    hold=null;
    stage?.removeAttribute('data-pressed');
  }
  function clearActivity(){
    clearHold();
    clearTimeout(actionTimer);actionTimer=null;
    stage?.removeAttribute('data-action');
    document.querySelector('#luluSpeech')?.removeAttribute('data-user-speech');
    swallowTap=false;
  }
  function bindPortrait(button){
    const listeners=[];
    function on(type,handler,options){
      button.addEventListener(type,handler,options);
      listeners.push(()=>button.removeEventListener(type,handler,options));
    }
    on('pointerdown',event=>{
      if(!event.isPrimary || event.button!==0)return;
      clearHold();
      swallowTap=false;
      if(stage.hasAttribute('data-live'))stage.dataset.pressed='';
      if(event.pointerType!=='touch' && event.pointerType!=='pen')return;
      hold={id:event.pointerId,x:event.clientX,y:event.clientY,timer:setTimeout(()=>{
        swallowTap=true;
        play();
      },520)};
    },{passive:true});
    on('pointermove',event=>{
      if(!hold || event.pointerId!==hold.id)return;
      const moved=Math.hypot(event.clientX-hold.x,event.clientY-hold.y)>10;
      const bounds=button.getBoundingClientRect();
      if(moved || event.clientX<bounds.left || event.clientX>=bounds.right || event.clientY<bounds.top || event.clientY>=bounds.bottom){
        swallowTap=true;clearHold();
      }
    },{passive:true});
    for(const type of ['pointerup','pointerleave','pointercancel','lostpointercapture','blur']){
      on(type,event=>{
        if(hold && event.pointerId!==undefined && hold.id!==event.pointerId)return;
        if(hold && (type==='pointerleave'||type==='pointercancel'))swallowTap=true;
        clearHold();
      },{passive:true});
    }
    on('contextmenu',event=>{if(hold||swallowTap)event.preventDefault()});
    on('click',event=>{
      if(!swallowTap||event.detail===0)return;
      swallowTap=false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },true);
    return ()=>listeners.forEach(remove=>remove());
  }
  function update(){
    if(!stage)return;
    if(document.hidden)clearActivity();
    const live=visible && !document.hidden && !reduce.matches;
    stage.toggleAttribute('data-live',live && loaded);
    stage.toggleAttribute('data-layered',loaded && !reduce.matches);
    if(!live || texture)return;
    texture=new Image();
    texture.onload=()=>{loaded=true;update()};
    texture.onerror=()=>{texture=null};
    texture.src=asset;
  }
  function stop(){
    if(!stage)return;
    observer?.disconnect();observer=null;
    clearActivity();
    handlers?.();handlers=null;
    stage.removeAttribute('data-live');
    stage=null;visible=false;
    style.media='not all';
    document.removeEventListener('visibilitychange',update);
    window.LULU.stop=originalStop;
  }
  function leaveHome(){stop();originalStop()}
  function mount(){
    stop();
    const button=document.querySelector('#luluHomeButton');
    const picture=button?.querySelector('img');
    if(!picture)return;
    style.media='all';
    window.LULU.stop=leaveHome;
    document.addEventListener('visibilitychange',update);
    stage=button.querySelector('.lulu-scene');
    if(!stage){
      stage=document.createElement('span');
      stage.className='lulu-scene';
      stage.setAttribute('aria-hidden','true');
      stage.style.setProperty('--lulu-texture','url("'+asset+'")');
      picture.before(stage);
      stage.innerHTML='<span class="lulu-water"></span><span class="lulu-water-back"></span><span class="lulu-figure"><span class="lulu-torso"></span><span class="lulu-look"><span class="lulu-nod"><span class="lulu-head"><span class="lulu-sprout"><span></span></span><span class="lulu-eyes"><span></span></span><span class="lulu-mouth"><span></span></span></span></span></span></span><span class="lulu-wake"></span>';
      stage.prepend(picture);
    }
    handlers=bindPortrait(button);
    if('IntersectionObserver' in window){
      const current=stage;
      observer=new IntersectionObserver(entries=>{
        if(current!==stage)return;
        visible=entries[entries.length-1].isIntersecting;
        if(!visible)clearHold();
        update();
      });
      observer.observe(stage);
    }else{
      // Keep the original illustration on browsers without viewport visibility tracking.
      visible=false;
    }
    update();
  }
  reduce.addEventListener?.('change',update);
  window.LULU_PORTRAIT={mount,stop,play};
})();
