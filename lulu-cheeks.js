// The head occupies the top-left 512×512 pixels of the existing layered portrait atlas.
(() => {
  'use strict';
  const cheekX={left:120,right:384}, cheekY=334;
  const radiusX=93,radiusY=78;
  function innerRim(y){return 61+.0029*(y-326)**2+.13*Math.max(0,y-352);}
  function buildMesh(atlas,side,scale,source){
    const width=2*radiusX,height=2*radiusY,left=cheekX[side]-radiusX,top=cheekY-radiusY;
    source.width=width;source.height=height;
    const read=source.getContext('2d',{willReadFrequently:true});
    read.drawImage(atlas,left,top,width,height,0,0,width,height);
    const pixels=read.getImageData(0,0,width,height).data;
    const w=Math.round(width*scale),h=Math.round(height*scale);
    // Everything outside the zero-displacement edge remains transparent.
    const storage=new Float32Array(w*h*4),coverageMask=new Uint8ClampedArray(w*h);
    let count=0;
    for(let row=0;row<h;row++){
      const sy=(row+.5)*height/h-.5;
      const ny=(sy-radiusY)/radiusY;
      const y=top+sy;
      // Original inner hood seam: skin can stretch inside it, the cloth stays fixed.
      const rim=innerRim(y);
      for(let col=0;col<w;col++){
        const sx=(col+.5)*width/w-.5;
        const distance=((sx-radiusX)/radiusX)**2+ny*ny;
        if(distance>=1)continue;
        const inset=(side==='left'?left+sx:497-left-sx)-rim;
        if(inset<=0)continue;
        const fade=Math.min(1,inset/35);
        const grip=fade*fade*(3-2*fade),edge=1-distance;
        const offset=(row*w+col)*4;
        const coverage=pixels[4*(Math.round(sy)*width+Math.round(sx))+3];
        if(!coverage)continue;
        coverageMask[offset/4]=coverage*Math.min(1,edge*5)*grip;
        storage[count++]=offset;storage[count++]=sx;storage[count++]=sy;
        storage[count++]=edge*edge*(3-2*edge)*grip;
      }
    }
    return {side,pixels,w,h,width,points:storage.subarray(0,count),coverageMask};
  }

  // Decoding the atlas for pixel reads is expensive on a phone. One short-lived worker
  // prepares both meshes from the same cached artwork, away from the input thread.
  if(typeof document==='undefined'){
    self.onmessage=async({data})=>{
      let image;
      try{
        const response=await fetch(data.url,{cache:'force-cache'});
        if(!response.ok)throw Error();
        image=await createImageBitmap(await response.blob());
        for(const side of data.sides){
          const mesh=buildMesh(image,side,data.scale,new OffscreenCanvas(1,1));
          self.postMessage({mesh},[mesh.pixels.buffer,mesh.points.buffer,mesh.coverageMask.buffer]);
        }
      }catch{self.postMessage({failed:true});}
      finally{image?.close();self.close();}
    };
    return;
  }
  const scriptURL=document.currentScript?.src;
  const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const cached=new WeakMap();
  function idle(task){
    if(window.requestIdleCallback){
      const id=window.requestIdleCallback(task,{timeout:700});
      return ()=>window.cancelIdleCallback(id);
    }
    const id=setTimeout(task,24);
    return ()=>clearTimeout(id);
  }

  function hit(x,y){
    const side=x<256?'left':'right';
    if((side==='left'?x:497-x)<innerRim(y)+3)return null;
    return ((x-cheekX[side])/79)**2+((y-cheekY)/65)**2<=1?side:null;
  }

  function create(stage,atlas){
    const head=stage.querySelector('.lulu-head'), layers=new Map();
    const scale=Math.min(1,Math.max(.4,stage.getBoundingClientRect().width*(window.devicePixelRatio||1)/512));
    const meshWidth=Math.round(2*radiusX*scale);
    let cache=cached.get(atlas);
    if(cache?.width!==meshWidth){cache={width:meshWidth,meshes:new Map()};cached.set(atlas,cache);}
    let contact=null,frame=0,lastTime=0,disposed=false,worker=null,cancelIdle=null,pending=null,previewNode,previewFade;
    function available(){
      return !disposed && !document.hidden && !reduced?.matches && stage.isConnected && stage.hasAttribute('data-live');
    }
    function makeLayer(mesh){
      const {side,w,h,width}=mesh,left=cheekX[side]-radiusX,top=cheekY-radiusY;
      const canvas=document.createElement('canvas');
      canvas.className='lulu-cheek-surface';canvas.dataset.cheek=side;
      canvas.setAttribute('aria-hidden','true');canvas.width=w;canvas.height=h;
      canvas.style.cssText='position:absolute;pointer-events:none;display:none;left:'+left/512*100+'%;top:'+top/512*100+'%;width:'+width/512*100+'%;height:'+2*radiusY/512*100+'%';
      const paint=canvas.getContext('2d');
      if(!paint)return null;
      head.prepend(canvas);
      const sourceLimit=Float32Array.from({length:2*radiusY},(_,row)=>{
        const rim=innerRim(top+row)+3;
        return (side==='left'?rim:497-rim)-left;
      });
      return {...mesh,canvas,paint,sourceLimit,output:paint.createImageData(w,h),field:new Float32Array(mesh.points.length),
        position:[0,0,0],velocity:[0,0,0],target:[0,0,0],moving:false};
    }
    function accept(mesh){
      cache.meshes.set(mesh.side,mesh);
      if(!available()||pending?.side!==mesh.side)return;
      const gesture=pending;
      pending=null;
      if(!gesture.ended || performance.now()-gesture.ended<130){
        if(press(gesture.side,gesture.x,gesture.y)){
          move(gesture.lastX,gesture.lastY);
          if(gesture.ended)release();
        }
      }
    }
    function fallback(){
      worker?.terminate();worker=null;
      const side=['left','right'].find(name=>!cache.meshes.has(name));
      if(!side || !available())return;
      cancelIdle=idle(()=>{
        cancelIdle=null;
        if(!available())return;
        try{accept(buildMesh(atlas,side,scale,document.createElement('canvas')));fallback();}catch{}
      });
    }
    function warm(){
      if(worker||cancelIdle||cache.meshes.size===2||!available())return;
      cancelIdle=idle(()=>{
        cancelIdle=null;
        if(!available())return;
        if(!scriptURL || !window.Worker || !window.OffscreenCanvas){fallback();return;}
        try{
          worker=new Worker(scriptURL);
          worker.onmessage=({data})=>{
            if(!available()){stopWarm();return;}
            if(data.failed){fallback();return;}
            accept(data.mesh);
            if(cache.meshes.size===2){worker.terminate();worker=null;}
          };
          worker.onerror=event=>{event.preventDefault();fallback();};
          worker.postMessage({url:atlas.currentSrc||atlas.src,scale,sides:['left','right'].filter(side=>!cache.meshes.has(side))});
        }catch{fallback();}
      });
    }
    function stopWarm(){cancelIdle?.();cancelIdle=null;worker?.terminate();worker=null;}
    // A cold, immediate tap gets a feathered crop of the native texture in the first
    // frame, while the worker prepares the continuous displacement field.
    function preview(gesture){
      if(!previewNode){
        previewNode=document.createElement('span');previewNode.setAttribute('aria-hidden','true');head.prepend(previewNode);
      }
      previewFade?.cancel();previewFade=null;
      const inside=(gesture.side==='left'?gesture.x:497-gesture.x)-innerRim(gesture.y);
      const w=Math.max(12,Math.min(82,2*inside)),h=Math.min(67,w*.9);
      const left=gesture.x-w/2,top=gesture.y-h/2;
      const dx=(gesture.side==='left'?5:-5)+Math.max(-8,Math.min(8,(gesture.lastX-gesture.x)*.3));
      const dy=2+Math.max(-7,Math.min(7,(gesture.lastY-gesture.y)*.3));
      previewNode.style.cssText='position:absolute;pointer-events:none;left:'+left/512*100+'%;top:'+top/512*100+'%;width:'+w/512*100+'%;height:'+h/512*100+'%;background-image:var(--lulu-texture);background-size:'+784/w*100+'% '+702/h*100+'%;background-position:'+(left-dx)/(784-w)*100+'% '+(top-dy)/(702-h)*100+'%;mask-image:radial-gradient(ellipse closest-side,#000 24%,transparent);-webkit-mask-image:radial-gradient(ellipse closest-side,#000 24%,transparent);filter:brightness(.95)';
    }
    // Inverse-map the original cheek pixels. The outer envelope and its derivative
    // reach zero at the rim, so the patch joins the surrounding fixed skin smoothly.
    function prepare(layer,x,y){
      const {points,field,side}=layer;
      const anchorX=radiusX+.76*(x-cheekX[side]), anchorY=radiusY+.76*(y-cheekY);
      for(let i=0;i<points.length;i+=4){
        const dx=points[i+1]-anchorX,dy=points[i+2]-anchorY;
        const local=Math.max(0,1-(dx/85)**2-(dy/69)**2);
        const influence=points[i+3]*local*local;
        field[i]=influence;
        field[i+1]=dx*influence;
        field[i+2]=dy*influence;
        // The slope of the indentation catches the portrait's upper-left light.
        field[i+3]=points[i+3]*local*((dx/85)*.19+(dy/69)*.25-.045*local);
      }
    }
    function draw(layer){
      const {points,field,pixels,output,coverageMask,width}=layer;
      const [pullX,pullY,depth]=layer.position, data=output.data;
      const dragX=pullX-(layer.side==='left'?10:-10)*depth, dragY=pullY-5*depth;
      const length=Math.hypot(dragX,dragY),strain=Math.min(.21,length/132);
      const nx=length?dragX/length:0,ny=length?dragY/length:0;
      // Stretch along the drag axis and compress across it by the same amount.
      const diagonal=strain*(1-2*nx*nx),cross=-2*strain*nx*ny;
      const xx=.38*depth+diagonal,yy=.34*depth-diagonal;
      for(let i=0;i<points.length;i+=4){
        const j=points[i],weight=field[i],wx=field[i+1],wy=field[i+2];
        let x=Math.max(0,Math.min(width-1.001,points[i+1]-pullX*weight+xx*wx+cross*wy));
        const y=Math.max(0,Math.min(2*radiusY-1.001,points[i+2]-pullY*weight+cross*wx+yy*wy));
        const iy=y|0,rim=layer.sourceLimit[iy];
        // Even an extreme inward pull may only sample skin on the face side of the seam.
        if(layer.side==='left' && x<rim+6)x=rim+36/(12+rim-x);
        if(layer.side==='right' && x>rim-6)x=rim-36/(12+x-rim);
        const ix=x|0,fx=x-ix,fy=y-iy,src=4*(iy*width+ix),below=src+4*width;
        let w00=(1-fx)*(1-fy),w10=fx*(1-fy),w01=(1-fx)*fy,w11=fx*fy;
        let alpha=255;
        const a00=pixels[src+3],a10=pixels[src+7],a01=pixels[below+3],a11=pixels[below+7];
        if((a00&a10&a01&a11)!==255){
          alpha=w00*a00+w10*a10+w01*a01+w11*a11;
          // Filter semi-transparent atlas edges in premultiplied colour space.
          if(alpha){w00*=a00/alpha;w10*=a10/alpha;w01*=a01/alpha;w11*=a11/alpha;}
        }
        data[j+3]=coverageMask[j/4]*alpha/255;
        const lighting=1+depth*field[i+3];
        for(let c=0;c<3;c++){
          data[j+c]=lighting*(pixels[src+c]*w00+pixels[src+4+c]*w10+pixels[below+c]*w01+pixels[below+4+c]*w11);
        }
      }
      layer.paint.putImageData(output,0,0);
    }
    function animate(time){
      frame=0;
      if(!available()){reset();return;}
      const elapsed=Math.min(.045,Math.max(.001,(time-lastTime)/1000));
      lastTime=time;
      const steps=Math.ceil(elapsed/.009),dt=elapsed/steps;
      for(const layer of layers.values()){
        if(!layer.moving)continue;
        if(layer.anchor){prepare(layer,layer.anchor.x,layer.anchor.y);layer.anchor=null;}
        const {position,velocity,target}=layer;
        let settled=true;
        for(let i=0;i<3;i++){
          for(let j=0;j<steps;j++){
            velocity[i]+=((target[i]-position[i])*260-velocity[i]*19)*dt;
            position[i]+=velocity[i]*dt;
          }
          const tolerance=i===2?.003:.08;
          if(Math.abs(position[i]-target[i])>tolerance || Math.abs(velocity[i])>tolerance*16)settled=false;
        }
        if(settled){
          layer.moving=false;
          for(let i=0;i<3;i++){position[i]=target[i];velocity[i]=0;}
          if(!target[2]){layer.canvas.style.display='none';delete layer.canvas.dataset.state;continue;}
        }
        draw(layer);
      }
      if([...layers.values()].some(layer=>layer.moving))frame=requestAnimationFrame(animate);
    }
    function wake(layer){
      layer.moving=true;
      if(!frame){lastTime=performance.now();frame=requestAnimationFrame(animate);}
    }
    function release(){
      if(pending&&!pending.ended){
        pending.ended=performance.now();
        if(previewNode.animate){
          previewFade=previewNode.animate([{opacity:1},{opacity:.9,offset:.25},{opacity:0}],{duration:170,fill:'forwards'});
        }else{previewNode.style.transition='opacity .15s ease-out';previewNode.style.opacity='0';}
      }
      if(!contact)return;
      const {layer,lastMove,vx,vy}=contact,now=performance.now();
      const recent=Math.max(0,1-(now-lastMove)/100);
      layer.velocity[0]=Math.max(-190,Math.min(190,layer.velocity[0]+vx*.36*recent));
      layer.velocity[1]=Math.max(-155,Math.min(155,layer.velocity[1]+vy*.36*recent));
      if(now-contact.start<120 && layer.position[2]<.4)layer.velocity[2]=Math.max(layer.velocity[2],4.4);
      contact=null;
      layer.target.fill(0);
      layer.canvas.dataset.state='returning';
      wake(layer);
    }
    function press(side,x,y){
      if(!head||!available()||hit(x,y)!==side)return false;
      release();
      const mesh=cache.meshes.get(side);
      if(!mesh){pending={side,x,y,lastX:x,lastY:y};preview(pending);warm();return true;}
      pending=null;
      previewFade?.cancel();previewFade=null;
      if(previewNode)previewNode.style.display='none';
      let layer=layers.get(side);
      if(!layer){layer=makeLayer(mesh);if(!layer)return false;layers.set(side,layer);}
      layer.anchor={x,y};
      const now=performance.now();
      contact={layer,x,y,lastX:x,lastY:y,start:now,lastMove:now,vx:0,vy:0};
      layer.target[0]=side==='left'?10:-10;
      layer.target[1]=5;layer.target[2]=1;
      // Immediate finger contact has a small compression. Repeated taps do not add it up.
      const preload=Math.max(0,.3-layer.position[2]);
      layer.position[0]+=layer.target[0]*preload;layer.position[1]+=layer.target[1]*preload;
      layer.position[2]+=preload;
      layer.canvas.style.display='block';
      layer.canvas.dataset.state='pressed';
      wake(layer);
      return true;
    }
    function move(x,y){
      if(pending&&!pending.ended){pending.lastX=x;pending.lastY=y;preview(pending);return;}
      if(!contact)return;
      const {layer}=contact;
      const dx=x-contact.x,dy=y-contact.y;
      const stretch=Math.max(1,Math.hypot(dx/38,dy/30));
      const tx=(layer.side==='left'?10:-10)+.86*dx/stretch,ty=5+.86*dy/stretch;
      const now=performance.now(),dt=Math.max(.006,(now-contact.lastMove)/1000);
      const blend=1-Math.exp(-dt/.035);
      contact.vx+=blend*(Math.max(-360,Math.min(360,(x-contact.lastX)*.86/dt))-contact.vx);
      contact.vy+=blend*(Math.max(-320,Math.min(320,(y-contact.lastY)*.86/dt))-contact.vy);
      contact.lastMove=now;contact.lastX=x;contact.lastY=y;
      // Keep direct contact on fast changes of direction; the surrounding skin trails.
      layer.position[0]+=.36*(tx-layer.target[0]);
      layer.position[1]+=.36*(ty-layer.target[1]);
      layer.target[0]=tx;layer.target[1]=ty;
      wake(layer);
    }
    function reset(){
      cancelAnimationFrame(frame);frame=0;contact=null;pending=null;
      previewFade?.cancel();previewFade=null;
      if(previewNode)previewNode.style.display='none';
      if(!available())stopWarm();
      for(const layer of layers.values()){
        layer.moving=false;layer.position.fill(0);layer.velocity.fill(0);layer.target.fill(0);
        layer.canvas.style.display='none';delete layer.canvas.dataset.state;
      }
    }
    function dispose(){
      reset();disposed=true;stopWarm();previewNode?.remove();
      for(const layer of layers.values())layer.canvas.remove();
      layers.clear();
    }
    warm();
    return {hit,press,move,release,reset,dispose,warm};
  }
  window.LULU_CHEEKS={create,hit};
})();
