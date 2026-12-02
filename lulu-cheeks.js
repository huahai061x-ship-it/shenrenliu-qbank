// The head occupies the top-left 512×512 pixels of the existing layered portrait atlas.
(() => {
  'use strict';
  const cheekX={left:120,right:384}, cheekY=334;
  const radiusX=93,radiusY=78;
  function innerRim(y){return 61+.0029*(y-326)**2+.13*Math.max(0,y-352);}
  // The exposed ear meets the hood along a diagonal. Points on this line stay
  // fixed; the farther rim and the darker inner bowl move as one piece.
  const earRootY=140,earSlope=.70;
  function earRootX(side){return side<0?75:424;}
  function earPart(x,y){
    if(y<110 || y>174)return null;
    const side=x<249?-1:1;
    const outside=side*(x-earRootX(side))-earSlope*(y-earRootY);
    if(outside< -2 || Math.abs(x-(side<0?73:426))>27)return null;
    return side<0?'left-ear':'right-ear';
  }
  function createEar(head,stage,atlas){
    let canvas,ctx,side,clip,unavailable=false;
    function reset(){
      if(canvas)canvas.hidden=true;
      if(stage.hasAttribute('data-ear-deformed')){
        head.style.removeProperty('background-image');delete stage.dataset.earDeformed;
      }
      side=0;
      unavailable=false;
    }
    function prepare(next){
      if(!canvas){
        if(!head || typeof Path2D!=='function')return false;
        canvas=document.createElement('canvas');canvas.className='lulu-ear-surface';
        canvas.setAttribute('aria-hidden','true');canvas.width=canvas.height=512;
        canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        ctx=canvas.getContext('2d');
        if(!ctx){canvas=null;unavailable=true;return false;}
        head.prepend(canvas);
      }
      side=next;
      const root=earRootX(side),top=78,bottom=195,outside=side<0?8:491;
      clip=new Path2D();
      // Split ownership on native pixel boundaries. A fractional diagonal clip
      // repeatedly blended with 'copy' erodes the opaque seam to a blue hairline.
      clip.moveTo(outside,top);
      for(let y=top;y<bottom;y++){
        const edge=Math.round(root+side*earSlope*(y+.5-earRootY));
        clip.lineTo(edge,y);clip.lineTo(edge,y+1);
      }
      clip.lineTo(outside,bottom);clip.closePath();
      ctx.globalCompositeOperation='copy';
      ctx.drawImage(atlas,0,0,512,512,0,0,512,512);
      return true;
    }
    function paint(next,dx,dy,depth){
      if(unavailable || (side!==next && !prepare(next)))return;
      const unit=1/Math.hypot(1,earSlope),nx=side*unit,ny=-earSlope*unit;
      const outward=Math.max(-.47,Math.min(.55,.57*(dx*nx+dy*ny)-.16*depth));
      const along=.50*(-dx*ny+dy*nx);
      const ax=nx*outward-ny*along,ay=ny*outward+nx*along;
      const offset=nx*earRootX(side)+ny*earRootY;
      ctx.save();
      ctx.clip(clip);
      // Copy replaces the previous pixels, including their transparency. Drawing
      // a transformed translucent ear over the original would retain two rims.
      ctx.setTransform(1+ax*nx,ay*nx,ax*ny,1+ay*ny,-ax*offset,-ay*offset);
      ctx.drawImage(atlas,0,0,512,512,0,0,512,512);
      ctx.restore();
      if(!stage.hasAttribute('data-ear-deformed')){
        canvas.hidden=false;head.style.backgroundImage='none';stage.dataset.earDeformed='';
      }
    }
    return {paint,reset,dispose(){reset();canvas?.remove();}};
  }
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

  // Inner edge of the real hood, traced in the 512px head atlas. The opening is
  // convex, so the greatest outward distance to a supporting edge is positive
  // on the peel and negative on the face. The narrow shadow can move with the rim.
  const opening=[[248,160],[292,162],[331,169],[366,181],[395,198],[412,218],
    [425,246],[436,281],[443,314],[443,337],[437,361],[425,384],[408,404],
    [383,421],[352,433],[314,441],[274,445],[247,446],[206,444],[166,438],
    [126,426],[98,411],[77,390],[63,367],[56,344],[54,323],[57,294],
    [66,262],[77,233],[91,209],[111,190],[139,177],[177,167],[211,162]];
  const seam=opening.map(([x,y],i)=>{
    const [x2,y2]=opening[(i+1)%opening.length],length=Math.hypot(x2-x,y2-y);
    return {x,y,nx:(y2-y)/length,ny:(x-x2)/length};
  });
  function seamDistance(x,y){
    let distance=-Infinity;
    for(const edge of seam)distance=Math.max(distance,(x-edge.x)*edge.nx+(y-edge.y)*edge.ny);
    return distance;
  }
  // Bottommost head pixel (alpha ≥ 72) at x=60,64,…,440 in the head layer;
  // the body is painted separately behind this asymmetric lower band.
  const hoodBottom=[
    399,403,408,412,416,419,423,426,429,432,435,437,439,442,444,446,
    453,455,457,458,460,461,462,463,464,465,466,467,468,468,469,469,
    470,470,471,471,471,471,472,472,472,472,472,472,472,472,472,472,
    472,472,471,471,471,471,470,470,470,469,469,468,468,467,467,466,
    465,465,464,463,462,461,460,459,458,457,456,455,453,452,450,446,
    445,443,440,438,436,433,431,428,424,421,418,414,410,405,401,395
  ];
  function capZone(x,y){
    if(y<54 || y>473 || seamDistance(x,y)<-2)return null;
    if(y>405){
      const sample=(x-60)/4;
      if(sample<0 || sample>=hoodBottom.length-1)return null;
      const col=Math.floor(sample),fraction=sample-col;
      const bottom=hoodBottom[col]+fraction*(hoodBottom[col+1]-hoodBottom[col]);
      if(y>bottom+.5)return null;
      if(y>415)return 'lower-rim';
    }
    if(y>177 || (y>139 && Math.abs(x-249)>143))return x<249?'left-rim':'right-rim';
    return 'crown';
  }
  // A grid cell is clear only when every source texel in it belongs to the
  // head. Two passes measure the distance to the nearest transparent cell.
  // This keeps the sampling footprint inside the original rind during a pull.
  function capClearance(pixels){
    const size=128,grid=new Uint8Array(size*size);
    for(let row=1;row<size-1;row++)for(let col=1;col<size-1;col++){
      let solid=true;
      for(let y=0;y<4&&solid;y++)for(let x=0;x<4;x++){
        if(pixels[4*((4*row+y)*512+4*col+x)+3]<160){solid=false;break;}
      }
      const i=row*size+col;
      if(solid)grid[i]=Math.min(63,1+Math.min(grid[i-1],grid[i-size-1],grid[i-size],grid[i-size+1]));
    }
    for(let row=size-2;row>0;row--)for(let col=size-2;col>0;col--){
      const i=row*size+col;
      grid[i]=Math.min(grid[i],1+Math.min(grid[i+1],grid[i+size-1],grid[i+size],grid[i+size+1]));
    }
    return grid;
  }
  function capTravel(grid,x,y){
    const i=(Math.max(0,Math.min(511,y|0))>>2)*128+(Math.max(0,Math.min(511,x|0))>>2);
    // One whole cell and a bilinear texel are reserved at the boundary.
    return Math.max(0,4*grid[i]-5);
  }
  function capSlip(dx,dy,travel){
    const amount=Math.max(Math.abs(dx),Math.abs(dy));
    if(amount<=travel*.5)return 1;
    // Join the unrestricted movement with a continuous slope, approaching the
    // clearance limit for long pulls from a point close to the contour.
    return travel/amount*(1-.25*travel/amount);
  }
  function buildCap(atlas,canvas){
    canvas.width=512;canvas.height=512;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(atlas,0,0,512,512,0,0,512,512);
    const pixels=ctx.getImageData(0,0,512,512).data;
    const flex=new Uint8Array(128*128);
    for(let row=0;row<128;row++)for(let col=0;col<128;col++){
      const x=col*4+2,y=row*4+2;
      const skin=Math.min(1,Math.max(0,(seamDistance(x,y)+13)/17));
      // The ears protrude from behind the hood; leave their native texture in place.
      const ear=Math.min(1,Math.max(0,(Math.hypot((Math.abs(x-249)-177)/25,(y-139)/30)-.73)*3));
      flex[row*128+col]=255*skin*skin*(3-2*skin)*ear;
    }
    return {side:'cap',pixels,flex,clearance:capClearance(pixels)};
  }
  function createCap(head,stage,atlas,scale,cache,warm){
    let canvas,ctx,patch,scratch,zone,anchor,field,output,rect,last,unavailable=false;
    let cue;
    const legacySkin=head?.querySelector('.lulu-touch-skin');
    function reset(){
      if(canvas)canvas.hidden=true;
      if(cue)cue.hidden=true;
      if(anchor&&legacySkin)legacySkin.style.removeProperty('visibility');
      if(stage.hasAttribute('data-cap-deformed')){
        head.style.removeProperty('background-image');delete stage.dataset.capDeformed;
      }
      anchor=last=null;unavailable=false;
    }
    function press(x,y,region){
      if(!head)return;
      reset();anchor={x,y};zone=region;field=null;
      if(!cache.meshes.has('cap'))warm();
      if(legacySkin)legacySkin.style.visibility='hidden';
      // During cold decode give immediate local pressure shading clipped by the
      // native head alpha. A translated copy of the hood would leak past its edge.
      if(!cue){
        cue=document.createElement('span');cue.setAttribute('aria-hidden','true');
        cue.style.cssText='position:absolute;inset:0;pointer-events:none;mask:var(--lulu-texture) 0 0/153.125% 137.109375% no-repeat;-webkit-mask:var(--lulu-texture) 0 0/153.125% 137.109375% no-repeat';
        head.prepend(cue);
      }
      cue.hidden=false;
      cue.style.background='radial-gradient(ellipse 7% 5% at '+(x/512*100)+'% '+(y/512*100)+'%,rgba(88,38,4,.20),transparent)';
    }
    function prepare(mesh){
      if(unavailable)return false;
      if(!canvas){
        canvas=document.createElement('canvas');canvas.className='lulu-cap-surface';
        canvas.setAttribute('aria-hidden','true');canvas.width=canvas.height=512;
        canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
        ctx=canvas.getContext('2d');
        patch=document.createElement('canvas');scratch=patch.getContext('2d');
        if(!ctx||!scratch){canvas=patch=null;unavailable=true;return false;}
        head.prepend(canvas);
      }
      const crown=zone==='crown',bottom=zone==='lower-rim';
      const rx=crown?84:bottom?76:45,ry=crown?63:bottom?40:73;
      const x0=Math.max(0,Math.floor(anchor.x-rx)-2),y0=Math.max(0,Math.floor(anchor.y-ry)-2);
      const w=Math.min(512,Math.ceil(anchor.x+rx)+2)-x0,h=Math.min(512,Math.ceil(anchor.y+ry)+2)-y0;
      // Match the actual display density. Reading pixels and preparing the texture
      // happen in the idle worker; only the contact-sized patch is painted each frame.
      const pw=Math.max(8,Math.round(w*scale)),ph=Math.max(8,Math.round(h*scale));
      patch.width=pw;patch.height=ph;output=scratch.createImageData(pw,ph);
      field=new Float32Array(pw*ph*7);
      const st=w/pw,sv=h/ph;
      for(let row=0,i=0;row<ph;row++)for(let col=0;col<pw;col++,i+=7){
        const x=x0+(col+.5)*st-.5,y=y0+(row+.5)*sv-.5;
        const u=(x-anchor.x)/rx,v=(y-anchor.y)/ry;
        const t=Math.max(0,1-u*u-v*v);
        const material=mesh.flex[(Math.min(511,Math.max(0,y|0))>>2)*128+(Math.min(511,Math.max(0,x|0))>>2)]/255;
        const weight=t*t*t*material;
        field[i]=x;field[i+1]=y;field[i+2]=weight;
        field[i+3]=(x-anchor.x)*weight;field[i+4]=(y-anchor.y)*weight;
        field[i+5]=material*t*t*(.22*u+.27*v-.078*t);
        field[i+6]=capTravel(mesh.clearance,x,y);
      }
      const distance=Math.max(1,Math.hypot(249-anchor.x,270-anchor.y));
      rect={x:x0,y:y0,w,h,rx,ry,nx:(249-anchor.x)/distance,ny:(270-anchor.y)/distance};
      ctx.clearRect(0,0,512,512);ctx.drawImage(atlas,0,0,512,512,0,0,512,512);
      return true;
    }
    function paint(dx,dy,depth){
      if(!anchor)return;
      last=[dx,dy,depth];
      const mesh=cache.meshes.get('cap');
      if(!mesh || (!field&&!prepare(mesh)))return;
      const {nx,ny}=rect, crown=zone==='crown';
      const normal=depth*(crown?10:9)+dx*nx*(crown?21:15)+dy*ny*(crown?21:15);
      const tangent=(-dx*ny+dy*nx)*(crown?23:29);
      const pullX=nx*normal-ny*tangent,pullY=ny*normal+nx*tangent;
      const data=output.data,pixels=mesh.pixels;
      const shear=tangent*.005,compression=depth*(crown?.20:.35);
      const rollX=compression*nx+shear*ny,rollY=compression*ny-shear*nx;
      const xx=nx*rollX+.09*depth,xy=nx*rollY,yx=ny*rollX,yy=ny*rollY+.09*depth;
      if(crown){
        // Carry the separately drawn stalk from the same material position as the
        // peel. Solve the inverse texture mapping at its original attachment point.
        const stemX=248,stemY=57;
        let x=stemX,y=stemY;
        for(let step=0;step<4;step++){
          const ax=x-anchor.x,ay=y-anchor.y;
          const t=Math.max(0,1-(ax/rect.rx)**2-(ay/rect.ry)**2),weight=t*t*t;
          const sx=weight*(pullX-xx*ax-xy*ay),sy=weight*(pullY-yx*ax-yy*ay);
          const slip=capSlip(sx,sy,capTravel(mesh.clearance,x,y));
          x=stemX+sx*slip;y=stemY+sy*slip;
        }
        stage.style.setProperty('--lulu-cap-stem-x',((x-stemX)/144*100).toFixed(2)+'%');
        stage.style.setProperty('--lulu-cap-stem-y',((y-stemY)/68*100).toFixed(2)+'%');
      }
      for(let i=0,j=0;i<field.length;i+=7,j+=4){
        const f=field[i+2],wx=field[i+3],wy=field[i+4];
        // The peel dimples under normal load; its supported edge rolls under a
        // tangential pull. The displacement and its slope vanish at the patch edge.
        const sx=-pullX*f+xx*wx+xy*wy,sy=-pullY*f+yx*wx+yy*wy;
        const slip=capSlip(sx,sy,field[i+6]);
        const x=Math.min(510.999,Math.max(0,field[i]+sx*slip));
        const y=Math.min(510.999,Math.max(0,field[i+1]+sy*slip));
        const ix=x|0,iy=y|0,s=(iy*512+ix)*4,fx=x-ix,fy=y-iy;
        let a=(1-fx)*(1-fy),b=fx*(1-fy),c=(1-fx)*fy,d=fx*fy;
        const al=pixels[s+3],bl=pixels[s+7],cl=pixels[s+2051],dl=pixels[s+2055];
        if((al&bl&cl&dl)!==255){
          const alpha=a*al+b*bl+c*cl+d*dl;data[j+3]=alpha;
          if(!alpha)continue;
          a*=al/alpha;b*=bl/alpha;c*=cl/alpha;d*=dl/alpha;
        }else data[j+3]=255;
        const light=1+depth*field[i+5];
        for(let k=0;k<3;k++)data[j+k]=light*(a*pixels[s+k]+b*pixels[s+4+k]+c*pixels[s+2048+k]+d*pixels[s+2052+k]);
      }
      scratch.putImageData(output,0,0);
      const {x,y,w,h}=rect;
      ctx.clearRect(x,y,w,h);ctx.drawImage(atlas,x,y,w,h,x,y,w,h);
      // Source-atop preserves destination alpha exactly, including the original
      // anti-aliased silhouette. Only the texture inside the peel can move.
      ctx.globalCompositeOperation='source-atop';
      ctx.drawImage(patch,x,y,w,h);
      ctx.globalCompositeOperation='source-over';
      if(!stage.hasAttribute('data-cap-deformed')){
        canvas.hidden=false;cue.hidden=true;head.style.backgroundImage='none';stage.dataset.capDeformed='';
      }
    }
    return {press,paint,ready(){if(last)paint(...last);},reset,dispose(){reset();canvas?.remove();cue?.remove();}};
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
          const canvas=new OffscreenCanvas(1,1);
          const mesh=side==='cap'?buildCap(image,canvas):buildMesh(image,side,data.scale,canvas);
          const buffers=side==='cap'?[mesh.flex.buffer,mesh.clearance.buffer]:[mesh.points.buffer,mesh.coverageMask.buffer];
          self.postMessage({mesh},[mesh.pixels.buffer,...buffers]);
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
    const cap=createCap(head,stage,atlas,scale,cache,warm),ear=createEar(head,stage,atlas);
    const surfaces=['left','right','cap'];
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
      if(mesh.side==='cap'){if(available())cap.ready();return;}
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
      const side=surfaces.find(name=>!cache.meshes.has(name));
      if(!side || !available())return;
      cancelIdle=idle(()=>{
        cancelIdle=null;
        if(!available())return;
        try{
          const canvas=document.createElement('canvas');
          accept(side==='cap'?buildCap(atlas,canvas):buildMesh(atlas,side,scale,canvas));fallback();
        }catch{}
      });
    }
    function warm(){
      if(worker||cancelIdle||cache.meshes.size===surfaces.length||!available())return;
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
            if(cache.meshes.size===surfaces.length){worker.terminate();worker=null;}
          };
          worker.onerror=event=>{event.preventDefault();fallback();};
          worker.postMessage({url:atlas.currentSrc||atlas.src,scale,sides:surfaces.filter(side=>!cache.meshes.has(side))});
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
      cap.reset();ear.reset();cancelAnimationFrame(frame);frame=0;contact=null;pending=null;
      previewFade?.cancel();previewFade=null;
      if(previewNode)previewNode.style.display='none';
      if(!available())stopWarm();
      for(const layer of layers.values()){
        layer.moving=false;layer.position.fill(0);layer.velocity.fill(0);layer.target.fill(0);
        layer.canvas.style.display='none';delete layer.canvas.dataset.state;
      }
    }
    function dispose(){
      cap.dispose();ear.dispose();reset();disposed=true;stopWarm();previewNode?.remove();
      for(const layer of layers.values())layer.canvas.remove();
      layers.clear();
    }
    warm();
    return {hit,press,move,release,reset,dispose,warm,cap,ear};
  }
  window.LULU_CHEEKS={create,hit,capZone,earPart};
})();
