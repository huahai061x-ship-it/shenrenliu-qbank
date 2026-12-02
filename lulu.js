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
  let actionIndex=0, actionTimer, handlers;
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
  function clearActivity(){
    handlers?.suspend();
    clearTimeout(actionTimer);actionTimer=null;
    stage?.removeAttribute('data-action');
    document.querySelector('#luluSpeech')?.removeAttribute('data-user-speech');
  }
  // The atlas stores the original 512px head at its top left. These contours follow the
  // two different eyelid openings. Only the irises move; their highlights come from the art.
  function gazeMarkup(){
    return `<svg class="lulu-gaze" viewBox="122 208 250 60" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="lulu-eye-texture" x="0" y="0" width="784" height="702" patternUnits="userSpaceOnUse"><image width="784" height="702"/></pattern>
        <linearGradient id="lulu-white-left" x1="0" y1="1" x2="1" y2="0" gradientUnits="objectBoundingBox"><stop stop-color="#c8aa89"/><stop offset=".38" stop-color="#e3d4c7"/><stop offset=".73" stop-color="#f0e8dc"/><stop offset="1" stop-color="#faeee0"/></linearGradient>
        <linearGradient id="lulu-white-right" x1="0" y1="0" x2=".8" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f1e3d1"/><stop offset=".55" stop-color="#faf3e9"/><stop offset="1" stop-color="#f1e1cf"/></linearGradient>
        <radialGradient id="lulu-iris-edge" cx=".4" cy=".45" r=".56"><stop offset=".65" stop-color="#383b22"/><stop offset=".88" stop-color="#444a2e"/><stop offset="1" stop-color="#282819"/></radialGradient>
        <clipPath id="lulu-left-lid"><path d="M127 247C127.2 232.4 139.8 215.4 155.5 213.4C172.3 210.9 184.8 221.8 187.8 234.2C190.1 246.6 182.8 256.3 170.8 260.7C161.1 264.5 151.5 264.8 141.1 264.1C131.4 263.3 126.4 256.6 127 247Z"/></clipPath>
        <clipPath id="lulu-right-lid"><path d="M305.6 238.5C305.1 226.1 312.5 215.6 326.2 213.5C344.4 210.9 360.5 221.7 366.4 240.3C370 254.7 365.1 263.1 356.8 264.2C344.2 265.2 334.5 264.2 324.4 260.8C312.2 256.6 306.4 250.3 305.6 238.5Z"/></clipPath>
      </defs>
      <path d="M123 209h69v58h-69z M302 209h69v58h-69z" fill="url(#lulu-eye-texture)"/>
      <g clip-path="url(#lulu-left-lid)">
        <rect x="125" y="210" width="66" height="57" fill="url(#lulu-white-left)"/>
        <g class="lulu-iris">
          <ellipse cx="166.8" cy="241.4" rx="22.1" ry="21.6" fill="url(#lulu-iris-edge)"/>
          <path d="M144.9 241C145.9 229.3 154.2 220.8 165 219.9C175.3 218.6 185.6 225.4 187.2 233C189.2 245.4 182.7 254.7 174.9 258C166.1 262.4 158.2 263.6 152.3 258.8C146.4 254.8 144.3 248.8 144.9 241Z" fill="url(#lulu-eye-texture)"/>
        </g>
      </g>
      <g clip-path="url(#lulu-right-lid)">
        <rect x="304" y="210" width="66" height="57" fill="url(#lulu-white-right)"/>
        <g class="lulu-iris">
          <ellipse cx="328.6" cy="241.4" rx="22.5" ry="21.8" fill="url(#lulu-iris-edge)"/>
          <path d="M306.8 237.9C307.8 228.2 313.1 221.2 321.3 220C333.6 218.3 345 225.8 349.7 237C353.5 246.7 350.3 255.4 341.1 260.4C334.6 264.1 325.8 261.6 318 257.4C310.1 253.4 306.7 246.2 306.8 237.9Z" fill="url(#lulu-eye-texture)"/>
        </g>
      </g>
    </svg>`;
  }

  function bindPortrait(button){
    const scene=stage,gaze=scene.querySelector('.lulu-gaze'),listeners=[];
    let contact,frame=0,returnTimer,point,swallowTap=false;
    function on(type,handler,options){
      button.addEventListener(type,handler,options);
      listeners.push(()=>button.removeEventListener(type,handler,options));
    }
    function resetGaze(immediate=false){
      cancelAnimationFrame(frame);frame=0;point=null;
      if(!immediate && scene.dataset.gaze==='returning')return;
      clearTimeout(returnTimer);
      if(!scene.hasAttribute('data-gaze'))return;
      gaze.style.removeProperty('--lulu-eye-x');
      gaze.style.removeProperty('--lulu-eye-y');
      if(immediate){
        scene.removeAttribute('data-gaze');
      }else{
        scene.dataset.gaze='returning';
        returnTimer=setTimeout(()=>scene.removeAttribute('data-gaze'),170);
      }
    }
    function draw(){
      frame=0;
      if(!point || !scene.hasAttribute('data-live'))return;
      const box=scene.getBoundingClientRect();
      if(!box.width || !box.height)return;
      if(point.x<box.left || point.x>box.right || point.y<box.top || point.y>box.bottom){resetGaze();return;}
      const dx=((point.x-box.left)/box.width-247/512)/.37;
      const dy=((point.y-box.top)/box.height-241/512)/.37;
      const scale=Math.max(1,Math.hypot(dx,dy));
      clearTimeout(returnTimer);
      const x=(12*dx/scale).toFixed(2),y=(8*dy/scale).toFixed(2);
      gaze.style.setProperty('--lulu-eye-x',x+'px');
      gaze.style.setProperty('--lulu-eye-y',y+'px');
      scene.dataset.gaze=Math.abs(x)+Math.abs(y)<.3?'center':'active';
    }
    function follow(event){
      if(!scene.hasAttribute('data-live'))return;
      point={x:event.clientX,y:event.clientY};
      if(!frame)frame=requestAnimationFrame(draw);
    }
    function release(event,canceled=false){
      if(contact && event.pointerId!==undefined && event.pointerId!==contact.id)return;
      if(contact && (canceled || performance.now()-contact.start>=500))swallowTap=true;
      contact=null;
      scene.removeAttribute('data-pressed');
      resetGaze();
    }
    on('pointerdown',event=>{
      if(!event.isPrimary || event.button!==0)return;
      swallowTap=false;
      if(scene.hasAttribute('data-live'))scene.dataset.pressed='';
      if(event.pointerType==='touch'||event.pointerType==='pen'){
        contact={id:event.pointerId,x:event.clientX,y:event.clientY,start:performance.now()};
      }
      follow(event);
    },{passive:true});
    on('pointermove',event=>{
      if(!event.isPrimary)return;
      if(event.pointerType!=='mouse'){
        if(!contact || event.pointerId!==contact.id)return;
        if(Math.hypot(event.clientX-contact.x,event.clientY-contact.y)>8)swallowTap=true;
      }
      follow(event);
    },{passive:true});
    on('pointerup',event=>{
      if(event.pointerType==='mouse')scene.removeAttribute('data-pressed');
      else release(event);
    },{passive:true});
    for(const type of ['pointerleave','pointercancel','lostpointercapture','blur']){
      on(type,event=>release(event,true),{passive:true});
    }
    on('contextmenu',event=>{if(contact||swallowTap)event.preventDefault()});
    on('click',event=>{
      if(!swallowTap || (!event.detail&&!event.pointerType))return;
      swallowTap=false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },true);
    function suspend(){
      if(contact)swallowTap=true;
      contact=null;
      scene.removeAttribute('data-pressed');
      resetGaze(true);
    }
    return {suspend,dispose(){suspend();listeners.forEach(remove=>remove())}};
  }
  function update(){
    if(!stage)return;
    if(document.hidden)clearActivity();
    const available=!document.hidden && (visible||!('IntersectionObserver' in window));
    if(available && !handlers)handlers=bindPortrait(stage.parentElement);
    if(!available && handlers){handlers.dispose();handlers=null;}
    if(reduce.matches)handlers?.suspend();
    const live=visible && !document.hidden && !reduce.matches;
    stage.toggleAttribute('data-live',live && loaded);
    stage.toggleAttribute('data-layered',loaded && !reduce.matches);
    if(live && loaded)stage.querySelector('.lulu-gaze image:not([href])')?.setAttribute('href',asset);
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
    handlers?.dispose();handlers=null;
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
      stage.innerHTML='<span class="lulu-water"></span><span class="lulu-water-back"></span><span class="lulu-figure"><span class="lulu-torso"></span><span class="lulu-look"><span class="lulu-nod"><span class="lulu-head"><span class="lulu-sprout"><span></span></span>'+gazeMarkup()+'<span class="lulu-eyes"><span></span></span><span class="lulu-mouth"><span></span></span></span></span></span></span><span class="lulu-wake"></span>';
      // Pinned release pages set a base URL for assets. SVG paint servers belong to this document.
      if(document.baseURI!==document.URL){
        const docURL=document.URL.split('#')[0].replace(/["\\]/g,'\\$&');
        for(const node of stage.querySelectorAll('.lulu-gaze [fill^="url(#"],.lulu-gaze [clip-path]')){
          const attr=node.hasAttribute('clip-path')?'clip-path':'fill';
          const fragment=node.getAttribute(attr).slice(4,-1);
          node.setAttribute(attr,'url("'+docURL+fragment+'")');
        }
      }
      stage.prepend(picture);
    }
    if('IntersectionObserver' in window){
      const current=stage;
      observer=new IntersectionObserver(entries=>{
        if(current!==stage)return;
        visible=entries[entries.length-1].isIntersecting;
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
