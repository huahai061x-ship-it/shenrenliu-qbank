// Calendar greetings are separate from learning records and never open during a paper.
(() => {
  'use strict';
  const KEY='shenrenliu_routine_eggs_v1',DAY=86400000;
  const COPY={
    early:['太卷啦！！噜噜的眼睛还没完全睁开，你已经开始背题了。','怎么这么早就在卷？橘子都还没睡醒呢。','早起的你负责进步，没睡醒的噜噜负责陪着。','池边的露水还在，我先把橘子擦亮，陪你看头一题。','我刚刚睁开一只眼。另一只要等你读完题干才肯起来。','早呀，帽檐底下还有点困，先陪你把昨天那题想一想。'],
    late:['怎么还在卷？噜噜头上的小橘子都快睡着了。','太卷啦！！你在背题，噜噜在努力睁眼。','这都被你卷到了？先喝口水，按自己的节奏来。','月亮都漂到水池正中了。给明天留一句笔记，咱们收摊吧。','嘘，小橘子睡了。那道卡住的题给它当枕头，天亮再看。','我把最后一页压好了。你合上眼，我替你看会儿书。'],
    bus:['题库能等你，6:40的班车可不一定，准备出发！','小橘子带好了，班车也快到点啦。','先上车，再和知识一起出发。','车来啦，先收起屏幕。噜噜把橘子抱好，你就腾出手来。','兜里有卡，头上有橘子。等你坐稳，我们再翻下一页。','车门快开了，我在小屋给你夹张书签，路上不用急着找题。'],
    lunch:['一家人，一条心，一起干饭一定行。','这题选什么还没想好，午饭选什么已经想好了。','知识装进脑袋，午饭装进肚子。噜噜两样都要！','午饭这道多选，我勾了米饭、热菜，还想再勾一碗汤。','听到开饭我就抬头了。今天的橘子留到饭后吃。','空着肚子看选项，我怎么瞧哪个都像菜名？走，吃饭去。'],
    off:['今天的努力已存档，别忘了17:10打卡，把快乐带回家。','噜噜的小包已经收好，今天也辛苦啦。','收工！把错题留在题库，把好心情带回家。','工位收好了，我也把池边的小凳子叠起来。回去歇歇。','这班上完，橘子帽也该下班了。摘下来，我给它揉揉。','我已经游到池边等你了。今天的题合上，沿路的晚风收好。'],
    sunday:['周日啦，今天可以慢慢来。休息和进步，都算认真生活。','周日的噜噜正在给小橘子放假，陪你轻轻松松学两题。','休息日也来坐坐？慢慢刷，不赶班车、不赶进度。','周日我只排了一件事：把晒热的这一面翻过去。','池边给你空了个位子。想看一道题也行，光看水纹也行。','橘子在帽子上打盹，别叫醒它。周日咱们轻轻翻页。']
  };
  const state={context:{home:false,muted:false},openingDone:false,openingPending:false,active:null,seen:{},retry:0,timer:null,focus:null};
  function stamp(){return window.BEIJING_CLOCK?.now?.()??Date.now();}
  function parts(value=stamp()){if(window.BEIJING_CLOCK?.parts)return window.BEIJING_CLOCK.parts(value);const d=new Date(value+8*3600000);return {year:d.getUTCFullYear(),month:d.getUTCMonth()+1,day:d.getUTCDate(),weekday:d.getUTCDay(),hour:d.getUTCHours(),minute:d.getUTCMinutes()};}
  function dateKey(value=stamp()){if(window.BEIJING_CLOCK?.dateKey)return window.BEIJING_CLOCK.dateKey(value);const p=parts(value);return `${p.year}-${String(p.month).padStart(2,'0')}-${String(p.day).padStart(2,'0')}`;}
  function greeting(value=stamp()){const p=parts(value),minute=p.hour*60+p.minute,period=minute>=330&&minute<450?'early':minute>=1380||minute<60?'late':null;if(!period)return null;return {period,key:dateKey(period==='late'&&minute<60?value-DAY:value)+':'+period,headline:period==='early'?'太卷啦！！':'怎么还在卷？',label:period==='early'?'早起背题的你，被噜噜发现啦':'夜深了，噜噜还在陪你',sunday:p.weekday===0};}
  function routine(value=stamp()){const p=parts(value),minute=p.hour*60+p.minute;let period=null,title='',icon='';if(p.weekday===0){if(minute>=540&&minute<1350){period='sunday';title='休息日';icon='🌿';}}else if(minute>=395&&minute<400){period='bus';title='赶班车';icon='🚌';}else if(minute>=700&&minute<730){period='lunch';title='开饭啦';icon='🍚';}else if(minute>=1030&&minute<1050){period='off';title='收工啦';icon='🎉';}return period?{period,title,icon,key:dateKey(value)+':'+period}:null;}
  function clean(raw){if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};return Object.fromEntries(Object.entries(raw).filter(([key,time])=>/^\d{4}-\d{2}-\d{2}:(early|late|bus|lunch|off|sunday)$/.test(key)&&Number.isFinite(time)&&time>0).sort((a,b)=>b[1]-a[1]).slice(0,100));}
  function read(){try{const saved=clean(JSON.parse(localStorage.getItem(KEY)||'{}'));state.seen={...saved,...state.seen};}catch(_){}return state.seen;}
  function mark(key){state.seen=clean({...read(),[key]:stamp()});try{localStorage.setItem(KEY,JSON.stringify(state.seen));}catch(_){} }
  const lineKey=KEY+'_copy',lineHistory=new Map();
  try{
    const saved=JSON.parse(localStorage.getItem(lineKey)||'null');
    for(const [period,pool] of Object.entries(COPY)){
      const used=saved?.[period];
      if(Array.isArray(used)&&new Set(used).size===used.length&&used.every(i=>Number.isInteger(i)&&i>=0&&i<pool.length))lineHistory.set(period,used);
    }
  }catch(_){}
  function line(period){
    const pool=COPY[period],used=lineHistory.get(period)||[],last=used[used.length-1];
    if(used.length===pool.length)used.length=0;
    const available=pool.map((_,i)=>i).filter(i=>!used.includes(i)&&i!==last);
    const index=available[Math.floor(Math.random()*available.length)];
    used.push(index);
    lineHistory.set(period,used);
    try{localStorage.setItem(lineKey,JSON.stringify(Object.fromEntries(lineHistory)));}catch(_){}
    return pool[index];
  }
  function busy(){return !!document.querySelector('dialog[open],.modal:not(.hidden)');}
  function avatar(button){const art=window.LULU_AVATAR||window.LULU_ART,img=document.createElement('img');img.width=112;img.height=112;img.alt='头顶一颗小橘子，困得眯眼又惊讶的噜噜';img.src=art?.preview||'lulu-mascot.png';img.draggable=false;button.append(img);if(art?.src){const picture=new Image();picture.onload=()=>{if(img.isConnected)img.src=picture.src;};picture.src=new URL(art.src,document.baseURI).href;}}
  function close(){const dialog=document.querySelector('#routineGreeting');if(!dialog)return;state.active=null;if(dialog.open&&typeof dialog.close==='function')dialog.close();dialog.remove();document.removeEventListener('keydown',trap);if(state.focus?.isConnected)try{state.focus.focus({preventScroll:true});}catch(_){}state.focus=null;showRoutine();}
  function sayAgain(){if(state.active){const node=document.querySelector('#routineMessage');if(node)node.textContent=line(state.active.period);}}
  function trap(event){const dialog=document.querySelector('#routineGreeting');if(!dialog)return;if(event.key==='Escape'){event.preventDefault();close();return;}if(event.key==='Tab'){const buttons=[...dialog.querySelectorAll('button')],first=buttons[0],last=buttons[buttons.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}}
  function openGreeting(data){if(!state.context.home||state.context.muted||document.hidden||busy())return false;const dialog=document.createElement('dialog');dialog.id='routineGreeting';dialog.className='routine-greeting';dialog.setAttribute('aria-labelledby','routineHeading');dialog.setAttribute('aria-describedby','routineMessage');dialog.setAttribute('aria-modal','true');dialog.setAttribute('role','dialog');dialog.innerHTML='<button type="button" class="routine-close" aria-label="关闭彩蛋">×</button><div class="routine-greeting-body"><p class="routine-eyebrow">噜噜偷偷探头</p><button type="button" class="routine-avatar" aria-label="点点噜噜，再听一句"></button><h2 id="routineHeading"></h2><p id="routineLabel" class="routine-label"></p><p id="routineMessage"></p></div><button type="button" class="btn primary routine-enter">我就要卷！！！</button>';
    dialog.querySelector('#routineHeading').textContent=data.headline;dialog.querySelector('#routineLabel').textContent=data.sunday?'周日也来背题啦？噜噜陪你慢慢来。':data.label;dialog.querySelector('#routineMessage').textContent=line(data.period);const face=dialog.querySelector('.routine-avatar');avatar(face);face.addEventListener('click',sayAgain);dialog.querySelector('.routine-close').addEventListener('click',close);dialog.querySelector('.routine-enter').addEventListener('click',close);dialog.addEventListener('cancel',event=>{event.preventDefault();close();});state.focus=document.activeElement;document.body.append(dialog);try{if(typeof dialog.showModal==='function')dialog.showModal();else{dialog.setAttribute('open','');dialog.classList.add('routine-fallback');}}catch(_){dialog.setAttribute('open','');dialog.classList.add('routine-fallback');}state.active=data;mark(data.key);document.addEventListener('keydown',trap);dialog.querySelector('.routine-close').focus({preventScroll:true});return true;
  }
  function clearBubble(){if(state.timer)clearTimeout(state.timer);state.timer=null;document.querySelector('#routineBubble')?.remove();}
  function showRoutine(){if(!state.context.home||state.context.muted||document.hidden||state.active||busy())return;const data=routine();if(!data||read()[data.key])return;const host=document.querySelector('.lulu-mascot');if(!host||!document.querySelector('#luluHomeButton')?.isConnected)return;clearBubble();window.LULU?.pauseSpeech?.();const bubble=document.createElement('div');bubble.id='routineBubble';bubble.className='routine-bubble';bubble.setAttribute('role','status');bubble.innerHTML='<div class="routine-bubble-head"><b></b><button type="button" aria-label="收起噜噜气泡">×</button></div><button type="button" class="routine-bubble-line" aria-label="点点气泡，再听一句"></button>';bubble.querySelector('b').textContent=data.icon+' '+data.title;const content=bubble.querySelector('.routine-bubble-line');content.textContent=line(data.period);content.addEventListener('click',()=>{content.textContent=line(data.period);});bubble.querySelector('.routine-bubble-head button').addEventListener('click',clearBubble);host.prepend(bubble);mark(data.key);state.timer=setTimeout(clearBubble,9000);}
  async function opening(){if(state.openingDone||state.openingPending||!state.context.home||state.context.muted||document.hidden)return;state.openingPending=true;try{await window.BEIJING_CLOCK?.sync?.();if(!state.context.home||state.context.muted||document.hidden)return;if(busy()){if(state.retry++<3)setTimeout(opening,1500);else state.openingDone=true;return;}state.openingDone=true;const data=greeting();if(data&&!read()[data.key])openGreeting(data);else showRoutine();}catch(_){state.openingDone=true;showRoutine();}finally{state.openingPending=false;}}
  function onView(context){state.context=context;clearBubble();if(!context.home||context.muted){state.openingDone=true;if(state.active)close();return;}setTimeout(()=>{if(!state.openingDone)opening();else showRoutine();},80);}
  window.ROUTINE_EGGS={greeting,routine,onView,close,sayAgain,showRoutine,line,COPY,storageKey:KEY};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearBubble();else if(!state.openingDone)opening();else showRoutine();});
  setInterval(()=>{if(state.openingDone)showRoutine();},30000);
})();
