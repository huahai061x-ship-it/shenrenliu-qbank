// The inline preview appears immediately; optional full artwork never blocks updates.
(() => {
'use strict';
const LINES=Object.freeze(['点击我试试吧～','学习记录和掌握地图，藏在我这里！','我是水豚噜噜，你的摸鱼搭子。','今天也慢慢来，答对一题是一题。','橘子帽戴好了，开刷！','先喝口水，再和题目碰个面。','我的帽子不是零食，不许偷吃。','你负责进步，我负责可爱。','这道题不会？先别急，回头再见。','噜噜今日计划：晒太阳，陪你刷题。','旁边那间学习小屋，我给你留了座。','我刚发了会儿呆，你呢？','别和昨天的自己吵架，今天接着学。','学习记录我看家，错题还得你拿下。','天气不重要，橘子帽一直在线。','掌握地图放在小屋里，我替你收好了。',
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
    if(stage.dataset.touchPhase==='pressed'||stage.dataset.touchPhase==='dragging')return;
    if(stage.dataset.touchPhase==='released')handlers?.suspend();
    const action=actions[actionIndex];
    actionIndex=(actionIndex+1)%actions.length;
    stage.dataset.action=action;
    const bubble=document.querySelector('#luluSpeech');
    const line=window.LULU.react(action);
    if(bubble)bubble.dataset.userSpeech='';
    const status=document.querySelector('#luluActionStatus');
    if(status)status.textContent=descriptions[action]+line;
    actionTimer=setTimeout(stopPreset,800);
  }
  function stopPreset(){
    clearTimeout(actionTimer);actionTimer=null;
    stage?.removeAttribute('data-action');
  }
  function clearActivity(){
    handlers?.suspend();stopPreset();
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

  // Alpha runs from the 512px Lulu portrait, sampled on a 128×128 grid (alpha ≥72).
  // Code 2 marks the green pixels of the sprout. Precomputed to keep image decode and
  // canvas readback off the input path, including offline file viewers.
  const silhouette=atob('AAAAATs+AgE6QAIBOUACAjlAAkpQAgI6QAJHVQICOkACRVUCAjpAAkNVAgI6QAJCVAICO0ACQVMCAjtAAkFSAgE6UAIDMzkBOUwCTE4BAS9OAQEsUgEBKVQBASdXAQElWQEBI1oBASFcAQEgXgEBH18BAR1gAQEcYQEBG2MBARpkAQMRFQEZZQFobQEBD24BAQ5vAQENcAEBDXABAQxxAQEMcQEBDHEBAQxxAQEMcQEBDHEBAQ1wAQENcAEBDm8BAQ5vAQEObwEBDXABAQ1wAQEMcQEBDHEBAQtyAQELcgEBC3IBAQpzAQEKcwEBCnMBAQl0AQEJdAEBCXQBAQh0AQEIdQEBCHUBAQh1AQEIdQEBB3UBAQd2AQEHdgEBB3YBAQd2AQEHdgEBB3YBAQd2AQEHdgEBB3YBAQd2AQEHdgEBB3YBAQd2AQEHdgEBB3YBAQd2AQEHdgEBB3YBAQd2AQEHdQEBCHUBAQh1AQEIdQEBCHQBAQh1AQEIdQEBCHUBAQh0AQEJdAEBCnMBAQtyAQELcQEBDHEBAQ1wAQENbwEBDm8BAQ9uAQEPbQEBEGwBARFrAQESagEBE2kBARRoAQEWZwEBF2YBARhkAQEaYwEBHGEBAR1fAQEfXgEBHl4BAR1fAQEcYAEBG2EBARpjAQEZZAEBGGUBARdmAQEWZwEBFWcBARVoAQEUaQEBE2kBARNqAQESagE=');
  const rowOffsets=new Uint16Array(128);
  for(let row=0,index=0;row<128;row++){
    rowOffsets[row]=index;
    index+=1+3*silhouette.charCodeAt(index);
  }
  // The browser decides whether a touch can scroll before pointermove fires.
  // Reserve dragging on painted parts only, using the portrait's existing alpha runs.
  function gestureSurface(){
    let d='';
    for(let y=0;y<128;y++){
      const offset=rowOffsets[y],end=offset+1+silhouette.charCodeAt(offset)*3;
      for(let i=offset+1;i<end;i+=3){
        const left=silhouette.charCodeAt(i),right=silhouette.charCodeAt(i+1);
        d+='M'+left+' '+y+'h'+(right-left)+'v1H'+left+'z';
      }
    }
    return '<svg class="lulu-gesture-surface" viewBox="0 0 128 128" aria-hidden="true" focusable="false" fill="transparent"><path d="'+d+'"/><ellipse cx="63" cy="121.5" rx="57.25" ry="6"/></svg>';
  }
  function portraitPixel(x,y){
    if(x<0 || y<0 || x>=512 || y>=512)return null;
    const row=rowOffsets[Math.floor(y/4)],count=silhouette.charCodeAt(row),col=Math.floor(x/4);
    for(let run=0,index=row+1;run<count;run++,index+=3){
      if(col<silhouette.charCodeAt(index))break;
      if(col<silhouette.charCodeAt(index+1))return silhouette.charCodeAt(index+2)===2?'leaf':'solid';
    }
    return null;
  }
  const touchText={
    'left-cheek':'噜噜的左脸颊鼓起来了','right-cheek':'噜噜的右脸颊鼓起来了',
    nose:'噜噜皱了皱鼻子',leaf:'小绿叶弯了一下',cap:'橘子帽晃了晃',
    'left-ear':'左耳朵动了动','right-ear':'右耳朵动了动',forehead:'噜噜低了低头',
    'left-eye':'这边的眼睛眯起来了','right-eye':'那边的眼睛眯起来了',mouth:'噜噜抿了抿嘴',chin:'噜噜把下巴抬起来了',
    body:'噜噜在水里晃了晃',water:'水面漾起一圈波纹'
  };
  function locatePart(point){
    const {x,y,stageX,stageY}=point,pixel=portraitPixel(x,y);
    // The front ripple crosses the lowest visible pixels. The rest lies beside the torso.
    const water=((stageX-252)/229)**2+((stageY-486)/24)**2<1;
    if(water && (stageY>498 || !portraitPixel(stageX,stageY)))return 'water';
    const cap=window.LULU_CHEEKS?.capZone?.(x,y);
    if(stageY>448 && portraitPixel(stageX,stageY) && !(pixel && cap==='lower-rim'))return 'body';
    if(!pixel)return null;
    if(pixel==='leaf')return 'leaf';
    const ear=window.LULU_CHEEKS?.earPart?.(x,y);
    if(ear)return ear;
    if(cap)return 'cap';
    const eyeSide=x<246?'left':'right';
    if(Math.hypot((x-(eyeSide==='left'?157:337))/34,(y-239)/28)<1)return eyeSide+'-eye';
    if(Math.hypot((x-247)/41,(y-398)/18)<1)return 'mouth';
    if(y>414 && Math.abs(x-250)<100)return 'chin';
    const cheek=window.LULU_CHEEKS?.hit(x,y);
    if(cheek)return cheek+'-cheek';
    return y>=260?'nose':'forehead';
  }

  // Spring coordinates are force along screen X/Y and pressure into the portrait. Contact
  // stays pinned to the original part; velocity survives a reversal or release.
  function touchMotion(scene,surfaces){
    let frame=0,lastTime=0,part=null,origin,lastMove=0,dragVX=0,dragVY=0;
    const position=[0,0,0],velocity=[0,0,0],target=[0,0,0];
    function property(key,value,unit=''){scene.style.setProperty('--lulu-touch-'+key,value.toFixed(3)+unit)}
    function paint(drawSurface=true){
      const [x,y,depth]=position,side=part==='left-ear'?-1:1;
      const cheek=part?.endsWith('cheek'),ear=part?.endsWith('ear');
      let tilt=0,nod=0,leaf=0,skinX=0,skinY=0,skinRoll=0,squeeze=1;
      let bodyX=0,bodyY=0;
      if(part==='leaf'){
        // Torque about the stem depends on where the finger grips the leaf.
        const leverX=(origin.x-246)/80,leverY=(origin.y-58)/55;
        const torque=12*depth+28*(leverX*y-leverY*x)+8*x;
        // The long tip clears the portrait's top edge even during the idle sway.
        const limit=torque<0?11:34;
        leaf=limit*Math.tanh(torque/limit);tilt=1.6*x;nod=depth*.35;
      }else if(part==='cap'){
        const nearStem=Math.max(0,1-((origin.x-248)/120)**2-((origin.y-57)/112)**2);
        const stem=nearStem*nearStem;
        // The stalk is attached to the crown. A side-rim pull has little leverage
        // there, while a press next to the stalk carries its root with the peel.
        leaf=stem*(13*x-7*y+4*depth);
        tilt=.45*x;nod=.20*depth+.12*y;
        skinX=2.8*x;skinY=1.2*depth+2*y;squeeze=1-.092*depth;
        if(drawSurface)surfaces()?.cap?.paint(x,y,depth);
      }else if(ear){
        tilt=side*.85*depth+1.2*x;nod=.22*depth+.4*y;
        if(drawSurface)surfaces()?.ear?.paint(side,x,y,depth);
      }else if(part==='nose'){
        tilt=1.7*x;nod=-.8*depth+1.25*y;skinX=2.9*x;skinY=2.15*y-.8*depth;squeeze=1-.095*depth;
      }else if(part?.endsWith('-eye')){
        const inward=part==='left-eye'?x:-x;
        const lid=Math.max(0,Math.min(8,Math.round(depth*6.5+2.8*y+1.65*inward)));
        property('lid',-100*lid/9,'%');
      }else if(part==='mouth' || part==='chin'){
        const chin=part==='chin';
        nod=(chin?-1.7:.3)*depth+1.1*y;tilt=1.6*x;
        const pose=Math.max(0,Math.min(4,Math.round(depth*(chin?1.5:2.3)+1.8*y+.8*Math.abs(x))));
        property('mouth-frame',-20*pose,'%');property('mouth-roll',x*(chin?3:6),'deg');
        property('mouth-width',1+.075*Math.abs(x)-.035*depth);
      }else if(part==='forehead'){
        tilt=3*x;nod=2.1*depth+1.75*y;leaf=4*x-3*y;skinX=1.25*x;skinY=.7*depth+y;
      }else if(part==='body'){
        bodyX=3.1*x;bodyY=2.5*depth+2.4*y;tilt=3*x;nod=.5*depth+.85*y;
      }else if(cheek){tilt=(part==='left-cheek'?1:-1)*.7*depth+.8*x;}
      property('tilt',tilt,'deg');property('nod',nod,'%');property('leaf',leaf,'deg');
      property('skin-x',skinX,'%');property('skin-y',skinY,'%');property('skin-roll',skinRoll,'deg');property('squeeze',squeeze);
      property('body-x',bodyX,'%');property('body-y',bodyY,'%');
      if(part==='water'||part==='body'){
        property('ripple-x',x*14,'%');property('ripple-y',y*44,'%');property('ripple-tilt',x*9,'deg');
        property('ripple-width',1+.28*depth+.18*Math.abs(x));property('ripple-height',1+.32*y+.24*depth);
      }
    }
    function tick(time){
      frame=0;
      if(!part || !scene.hasAttribute('data-live'))return;
      const elapsed=Math.min(.04,Math.max(.001,(time-lastTime)/1000));lastTime=time;
      const steps=Math.ceil(elapsed/.008),dt=elapsed/steps;
      const held=scene.dataset.touchPhase!=='released';
      let unsettled=false;
      for(let i=0;i<3;i++){
        for(let step=0;step<steps;step++){
          velocity[i]+=((target[i]-position[i])*(held?540:330)-velocity[i]*(held?36:18))*dt;
          position[i]+=velocity[i]*dt;
        }
        unsettled ||= Math.abs(velocity[i])>.018 || Math.abs(target[i]-position[i])>.001;
      }
      paint();
      if(unsettled)frame=requestAnimationFrame(tick);
    }
    function wake(){if(!frame){lastTime=performance.now();frame=requestAnimationFrame(tick)}}
    function clear(){
      if(part==='cap')surfaces()?.cap?.reset();
      if(part?.endsWith('-ear'))surfaces()?.ear?.reset();
      cancelAnimationFrame(frame);frame=0;part=null;dragVX=dragVY=0;
      scene.style.removeProperty('--lulu-cap-stem-x');scene.style.removeProperty('--lulu-cap-stem-y');
      position.fill(0);velocity.fill(0);target.fill(0);
      for(const name of ['tilt','nod','leaf','skin-x','skin-y','skin-roll','squeeze','body-x','body-y','ripple-x','ripple-y','ripple-tilt','ripple-width','ripple-height','lid','mouth-frame','mouth-roll','mouth-width'])scene.style.removeProperty('--lulu-touch-'+name);
    }
    function press(next,point,pressure){
      clear();part=next;origin=point;position[2]=.47;target[2]=1;
      if(part==='cap'){
        lastMove=performance.now();target[2]=.72+.56*(pressure>0?pressure:.5);
        surfaces()?.cap?.press(point.x,point.y,scene.dataset.capZone);
      }
      const localX=point.x/512*100,localY=point.y/512*100;
      scene.style.setProperty('--lulu-contact-x',localX+'%');scene.style.setProperty('--lulu-contact-y',localY+'%');
      scene.style.setProperty('--lulu-water-x',Math.max(8,Math.min(92,point.stageX/512*100))+'%');
      scene.style.setProperty('--lulu-water-y',Math.max(89,Math.min(98,point.stageY/512*100))+'%');
      // The lightweight contact pose appears immediately. Pixel work starts in the
      // animation callback, even when the decoded texture is already cached.
      paint(false);wake();
    }
    function move(dx,dy,pressure){
      if(!part)return;
      const distance=Math.hypot(dx,dy),scale=distance?Math.tanh(distance/49)/distance:0;
      const nextX=dx*scale,nextY=dy*scale;
      if(part==='cap'){
        const now=performance.now(),dt=Math.max(.006,(now-lastMove)/1000),mix=1-Math.exp(-dt/.034);
        dragVX+=mix*(Math.max(-12,Math.min(12,(nextX-target[0])/dt))-dragVX);
        dragVY+=mix*(Math.max(-12,Math.min(12,(nextY-target[1])/dt))-dragVY);
        position[0]+=.32*(nextX-target[0]);position[1]+=.32*(nextY-target[1]);
        lastMove=now;
      }
      target[0]=nextX;target[1]=nextY;
      const load=Math.max(0,Math.min(1,pressure||.5));
      target[2]=part==='cap'?.72+.56*load:.87+.32*load;wake();
    }
    function release(){
      if(!part)return;
      if(part==='cap'){
        const impulse=.54*Math.max(0,1-(performance.now()-lastMove)/100);
        velocity[0]+=dragVX*impulse;velocity[1]+=dragVY*impulse;
      }
      target.fill(0);wake();
    }
    return {press,move,release,clear};
  }
  function bindPortrait(button){
    const scene=stage,gaze=scene.querySelector('.lulu-gaze');
    const hint=document.querySelector('#luluTouchHint'),hintText=hint?.textContent;
    const status=document.querySelector('#luluActionStatus'),motion=touchMotion(scene,()=>cheeks),listeners=[];
    let contact,frame=0,returnTimer,reboundTimer,hintTimer,point,cheeks;
    function on(type,handler,options){
      button.addEventListener(type,handler,options);
      listeners.push(()=>button.removeEventListener(type,handler,options));
    }
    function measure(){
      const box=scene.getBoundingClientRect(),matrix=gaze.getScreenCTM?.();
      const inverse=scene.hasAttribute('data-layered') && matrix ? matrix.inverse():null;
      return {box,inverse};
    }
    function coordinates(client,geometry){
      const {box,inverse}=geometry;
      if(!box.width || !box.height)return null;
      const stageX=(client.x-box.left)*512/box.width,stageY=(client.y-box.top)*512/box.height;
      const x=inverse?inverse.a*client.x+inverse.c*client.y+inverse.e:stageX;
      const y=inverse?inverse.b*client.x+inverse.d*client.y+inverse.f:stageY;
      return {x,y,stageX,stageY};
    }
    function setHover(part){
      if(part){if(scene.dataset.hoverPart!==part)scene.dataset.hoverPart=part;}
      else if(scene.hasAttribute('data-hover-part'))delete scene.dataset.hoverPart;
    }
    function resetGaze(immediate=false){
      cancelAnimationFrame(frame);frame=0;point=null;setHover(null);
      if(!immediate && scene.dataset.gaze==='returning')return;
      clearTimeout(returnTimer);
      if(!scene.hasAttribute('data-gaze'))return;
      gaze.style.removeProperty('--lulu-eye-x');gaze.style.removeProperty('--lulu-eye-y');
      if(immediate)delete scene.dataset.gaze;
      else{scene.dataset.gaze='returning';returnTimer=setTimeout(()=>delete scene.dataset.gaze,170);}
    }
    function draw(){
      frame=0;if(!point)return;
      const live=scene.hasAttribute('data-live');
      const geometry=contact?.geometry||measure();
      const p=coordinates(point,geometry);if(!p)return;
      if(contact && contact.part && point.drag){
        const dx=p.x-contact.p.x,dy=p.y-contact.p.y;
        if(Math.hypot(dx,dy)>4)scene.dataset.touchPhase='dragging';
        if(live){motion.move(dx,dy,point.pressure);if(contact.part.endsWith('cheek'))cheeks?.move(p.x,p.y);}
      }
      if(!live)return;
      if(p.stageX<0||p.stageX>512||p.stageY<0||p.stageY>512){
        if(!contact)resetGaze();
        return;
      }
      if(!contact && point.mouse)setHover(locatePart(p));
      const dx=(p.stageX-247)/190,dy=(p.stageY-241)/190,scale=Math.max(1,Math.hypot(dx,dy));
      clearTimeout(returnTimer);
      const x=(12*dx/scale).toFixed(2),y=(8*dy/scale).toFixed(2);
      gaze.style.setProperty('--lulu-eye-x',x+'px');gaze.style.setProperty('--lulu-eye-y',y+'px');
      scene.dataset.gaze=Math.abs(x)+Math.abs(y)<.3?'center':'active';
    }
    function follow(event,drag=false){
      if(!contact && !scene.hasAttribute('data-live'))return;
      point={x:event.clientX,y:event.clientY,pressure:event.pressure,mouse:event.pointerType==='mouse',drag};
      if(!frame)frame=requestAnimationFrame(draw);
    }
    function clearTouch(){
      clearTimeout(reboundTimer);reboundTimer=null;
      delete scene.dataset.touchPart;delete scene.dataset.touchPhase;delete scene.dataset.pressed;delete scene.dataset.capZone;
      motion.clear();
    }
    function release(event,canceled=false){
      if(!contact || (event.pointerId!==undefined&&event.pointerId!==contact.id))return;
      const {part,id}=contact;
      // Flush the last coalesced movement even if down, move and up share a frame.
      if(!canceled && frame && point?.drag){cancelAnimationFrame(frame);draw();}
      contact=null;
      if(button.hasPointerCapture?.(id))button.releasePointerCapture(id);
      delete scene.dataset.pressed;
      if(canceled){clearTouch();cheeks?.reset();}
      else if(part){
        scene.dataset.touchPhase='released';motion.release();
        if(part.endsWith('cheek'))cheeks?.release();
        reboundTimer=setTimeout(clearTouch,660);
      }
      if(event.pointerType!=='mouse' || canceled)resetGaze(canceled);
    }
    on('pointerdown',event=>{
      if(!event.isPrimary || event.button!==0 || contact)return;
      const geometry=measure(),p=coordinates({x:event.clientX,y:event.clientY},geometry);
      if(!p)return;
      const part=locatePart(p);
      if(!part && event.pointerType==='touch')return;
      clearTouch();setHover(null);
      contact={id:event.pointerId,geometry,p,part};
      if(part){
        if(scene.hasAttribute('data-action'))stopPreset();
        button.setPointerCapture?.(event.pointerId);
        scene.dataset.touchPart=part;scene.dataset.touchPhase='pressed';scene.dataset.pressed='';
        let description=touchText[part];
        if(part==='cap'){
          const zone=window.LULU_CHEEKS.capZone(p.x,p.y);scene.dataset.capZone=zone;
          description={crown:'橘子帽顶被按出了小窝','left-rim':'左边的橘皮帽沿弯了一下','right-rim':'右边的橘皮帽沿弯了一下','lower-rim':'下帽沿轻轻卷了起来'}[zone];
        }
        clearTimeout(hintTimer);if(hint)hint.textContent=description;if(status)status.textContent=description;
        hintTimer=setTimeout(()=>{if(hint)hint.textContent=hintText},2100);
        if(scene.hasAttribute('data-live')){
          motion.press(part,p,event.pressure);
          if(part.endsWith('cheek'))cheeks?.press(part.split('-')[0],p.x,p.y);
        }
      }
      follow(event);
    },{passive:true});
    on('pointermove',event=>{
      if(!event.isPrimary || (contact?event.pointerId!==contact.id:event.pointerType!=='mouse'))return;
      follow(event,!!contact);
    },{passive:true});
    on('pointerup',event=>release(event),{passive:true});
    on('pointerleave',event=>{if(!contact)resetGaze();else if(!button.hasPointerCapture?.(event.pointerId))release(event,true);},{passive:true});
    for(const type of ['pointercancel','lostpointercapture','blur'])on(type,event=>release(event,true),{passive:true});
    on('contextmenu',event=>{if(contact)event.preventDefault()});
    function attachCheeks(){
      if(!cheeks && loaded)cheeks=window.LULU_CHEEKS?.create(scene,texture);
      else cheeks?.warm();
    }
    function suspend(){
      const id=contact?.id;contact=null;
      if(id!==undefined && button.hasPointerCapture?.(id))button.releasePointerCapture(id);
      clearTouch();cheeks?.reset();resetGaze(true);clearTimeout(hintTimer);
      if(hint)hint.textContent=hintText;
    }
    return {attachCheeks,suspend,dispose(){suspend();cheeks?.dispose();listeners.forEach(remove=>remove())}};
  }
  // Subscribe only while the opted-in portrait is live. Sensor samples never leave this closure.
  let enabled=false, unsubscribe, motionButton;
  function motionLabel(){
    if(!motionButton)return;
    motionButton.hidden=!(navigator.maxTouchPoints>0 && window.isSecureContext && window.DeviceMotionEvent && 'IntersectionObserver' in window);
    motionButton.textContent=enabled?'关闭体感':'开启体感';
    motionButton.setAttribute('aria-pressed',String(enabled));
  }
  function motionNote(text){
    const hint=document.querySelector('#luluTouchHint'),status=document.querySelector('#luluActionStatus');
    if(status)status.textContent=text;
    if(hint)hint.textContent=text;
  }
  async function toggleMotion(){
    const button=motionButton;
    if(enabled){enabled=false;update();motionNote('点按或拖动头像');return}
    if(reduce.matches){motionNote('已开启减少动态效果');return}
    button.disabled=true;
    try{
      const Sensor=window.DeviceMotionEvent;
      if(Sensor.requestPermission && await Sensor.requestPermission()!=='granted')throw Error();
      if(motionButton!==button)return;
      enabled=true;update();
    }catch{if(motionButton===button)motionNote('未获运动权限，可拖动头像')}
    finally{button.disabled=false}
  }
  function listenMotion(scene){
    let base,last,frame=0,roll=0,nod=0,x=0,y=0,lastShake=-Infinity,settle,resetNote;
    const limit=v=>Math.max(-1,Math.min(1,v));
    const missing=setTimeout(()=>{
      enabled=false;update();motionNote('未收到体感数据，可拖动头像')
    },5000);
    function draw(){
      frame=0;
      if(scene.hasAttribute('data-touch-part')||scene.hasAttribute('data-action'))return;
      roll+=(x-roll)*.32;nod+=(y-nod)*.32;
      const active=Math.abs(roll)+Math.abs(nod)>.045;
      scene.toggleAttribute('data-lean',active);
      if(active){
        const set=(name,value,unit)=>scene.style.setProperty('--lean-'+name,value.toFixed(2)+unit);
        set('roll',roll*7,'deg');set('nod',nod*3,'%');
        set('eye-x',-roll*11,'px');set('eye-y',nod*7,'px');
      }
      if(Math.abs(x-roll)+Math.abs(y-nod)>.015)frame=requestAnimationFrame(draw);
    }
    function sample(e){
      const g=e.accelerationIncludingGravity,a=e.acceleration,r=e.rotationRate;
      if(![g?.x,g?.y,a?.x,a?.y,a?.z,r?.alpha,r?.beta,r?.gamma].some(Number.isFinite))return;
      clearTimeout(missing);
      const angle=window.screen.orientation?.angle??window.orientation??0;
      const now=performance.now(),gx=g?.x||0,gy=g?.y||0,gz=g?.z||0;
      if(!base||base.angle!==angle){base={gx,gy,angle};last={gx,gy,gz}}
      const jolt=Math.max(Math.hypot(a?.x||0,a?.y||0,a?.z||0),Math.hypot(gx-last.gx,gy-last.gy,gz-last.gz));
      last={gx,gy,gz};
      if(scene.hasAttribute('data-touch-part')||scene.hasAttribute('data-action'))return;
      const rad=angle*Math.PI/180,cos=Math.cos(rad),sin=Math.sin(rad);
      const dx=(gx-base.gx)/5+(r?.gamma||0)/260+(a?.x||0)/12;
      const dy=(gy-base.gy)/5+(r?.beta||0)/260+(a?.y||0)/12;
      x=limit(dx*cos-dy*sin+(r?.alpha||0)/320);
      y=limit(dx*sin+dy*cos);
      if((jolt>8||Math.hypot(r?.alpha||0,r?.beta||0,r?.gamma||0)>280)&&now-lastShake>1100){
        lastShake=now;scene.dataset.startled='';
        clearTimeout(settle);settle=setTimeout(()=>delete scene.dataset.startled,720);
        motionNote('哎呀，橘子差点掉了！');
        clearTimeout(resetNote);resetNote=setTimeout(()=>motionNote('轻轻倾斜或摇一摇'),1800)
      }
      if(!frame && Math.abs(x-roll)+Math.abs(y-nod)>.025)frame=requestAnimationFrame(draw);
    }
    window.addEventListener('devicemotion',sample,{passive:true});
    return ()=>{
      window.removeEventListener('devicemotion',sample);cancelAnimationFrame(frame);
      clearTimeout(missing);clearTimeout(settle);clearTimeout(resetNote);
      motionNote('点按或拖动头像');
      delete scene.dataset.lean;delete scene.dataset.startled;
      for(const n of ['roll','nod','eye-x','eye-y'])scene.style.removeProperty('--lean-'+n)
    }
  }
  function update(){
    if(!stage)return;
    motionLabel();
    if(document.hidden)clearActivity();
    const available=!document.hidden && (visible||!('IntersectionObserver' in window));
    if(available && !handlers)handlers=bindPortrait(stage.parentElement);
    if(!available && handlers){handlers.dispose();handlers=null;}
    if(reduce.matches)handlers?.suspend();
    const live=visible && !document.hidden && !reduce.matches;
    if(enabled && live && loaded){
      if(!unsubscribe){motionNote('轻轻倾斜或摇一摇');unsubscribe=listenMotion(stage)}
    }else if(unsubscribe){unsubscribe();unsubscribe=null}
    stage.toggleAttribute('data-live',live && loaded);
    stage.toggleAttribute('data-layered',loaded && !reduce.matches);
    if(live && loaded){
      handlers?.attachCheeks();
      stage.querySelector('.lulu-gaze image:not([href])')?.setAttribute('href',asset);
    }
    if(!live || texture)return;
    texture=new Image();
    texture.onload=()=>{loaded=true;update()};
    texture.onerror=()=>{texture=null};
    texture.src=asset;
  }
  function stop(){
    if(!stage)return;
    unsubscribe?.();unsubscribe=null;
    if(motionButton)motionButton.onclick=null;
    motionButton=null;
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
    motionButton=document.querySelector('#luluMotionButton');
    if(motionButton)motionButton.onclick=toggleMotion;
    window.LULU.stop=leaveHome;
    document.addEventListener('visibilitychange',update);
    stage=button.querySelector('.lulu-scene');
    if(!stage){
      stage=document.createElement('span');
      stage.className='lulu-scene';
      stage.setAttribute('aria-hidden','true');
      stage.style.setProperty('--lulu-texture','url("'+asset+'")');
      picture.before(stage);
      stage.innerHTML='<span class="lulu-water"></span><span class="lulu-water-back"></span><span class="lulu-figure"><span class="lulu-torso"></span><span class="lulu-look"><span class="lulu-nod"><span class="lulu-head"><span class="lulu-touch-skin"><i></i></span><span class="lulu-sprout"><span></span></span>'+gazeMarkup()+'<span class="lulu-eyes"><span></span></span><span class="lulu-touch-lids"><i></i></span><span class="lulu-mouth"><span></span></span></span></span></span></span><span class="lulu-wake"></span><span class="lulu-touch-ripple"></span>';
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
      stage.insertAdjacentHTML('beforeend',gestureSurface());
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
