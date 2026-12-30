(() => {
  'use strict';

  // Fixed design values, in percent. Pointer gestures affect only the live waves.
  const params = Object.freeze({
    drag: 25,
    amplitude: 85,
    speed: 65,
    height: 47,
    ink: 35,
    spread: 116,
    wave: 0
  });

  const root=document.getElementById("hero");
  const mtn=matchMedia("(prefers-reduced-motion: reduce)");
  const {sin,cos,exp,max,min,abs,round,floor,ceil}=Math;
  const clamp=(x,a=0,b=1)=>min(b,max(a,x));
  const gauss=x=>exp(-x*x);
  function smooth(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
  function randomSource(seed){
    return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  }
  function surface(w,h){
    let c=document.createElement("canvas");c.width=w;c.height=h;return c
  }
  function fade(ctx,x,y,X,Y,stops){
    let gradient=ctx.createLinearGradient(x,y,X,Y);
    stops.forEach(([pos,color])=>gradient.addColorStop(pos,color));return gradient;
  }
  function glow(c,x,y,rx,ry,color){
    c.save();c.translate(x,y);c.scale(rx,ry);
    const light=c.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0,color);light.addColorStop(1,color.slice(0,7)+"00");
    c.fillStyle=light;c.fillRect(-1,-1,2,2);c.restore();
  }
  function sky(w,h){
    const paper=surface(w,h),g=paper.getContext("2d"),r=randomSource(1827);
    g.fillStyle=fade(g,0,0,0,h,[[0,"#e8f0eb"],[.43,"#f5f6ef"],[1,"#deece6"]]);
    g.fillRect(0,0,w,h);
    glow(g,w*.5,h*.51,w*.54,h*.56,"#fcfbf4d9");
    glow(g,w*.08,h*.65,w*.49,h*.4,"#7ebda53f");
    glow(g,w*.94,h*.56,w*.43,h*.4,"#6cb9a83b");
    const im=g.getImageData(0,0,w,h),p=im.data;
    for(let i=0;i<p.length;i+=4){
      const n=(r()+r()+r()-1.5)*5.5;
      p[i]+=n;p[i+1]+=n;p[i+2]+=n;
    }
    g.putImageData(im,0,0);
    return paper;
  }
  // Use wall time for the user's gesture even when ambient motion is disabled.
  function waterInput(surface,settings,wake){
    const seconds=()=>performance.now()/1000;
    const ripples=[];
    let hand=null,offset=0,coast=0,coastStart=0,tail=0;
    function shift(t){
      return offset+coast*(1-exp(-4.2*max(0,t-coastStart)));
    }
    function emit(x,lift,direction,t,width=1){
      if(ripples.length>=12)ripples.shift();
      ripples.push({x,lift,direction,t,width});
      tail=t+(mtn.matches?.55:2.8);
      wake();
    }
    function pull(p){
      const up=p.originY-p.y,side=abs(p.x-p.originX);
      const pressure=.029+.046*(1-exp(-side*15));
      return clamp(up*.86+pressure,-.106,.122);
    }
    function move(e){
      if(!hand||e.pointerId!==hand.id)return;
      const p=hand,t=seconds(),r=p.bounds;
      const x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);
      if(x===p.x&&y===p.y)return;
      const dt=max(1/240,t-p.t),dx=x-p.x;
      p.vx+=(clamp(dx/dt,-2.5,2.5)-p.vx)*(1-exp(-dt*20));
      offset+=dx*(mtn.matches?.2:.72)*Math.sqrt(settings.drag/100);
      p.x=x;p.y=y;p.t=t;
      // Only leave a wake behind a travelling crest. Vertical strokes lift
      // the same column and shouldn't inject opposing waves underneath it.
      if(!mtn.matches && t-p.markT>.045 && abs(x-p.markX)>.058){
        emit(p.markX,-pull(p)*.14,clamp(-p.vx,-1,1)*.68,t,.84);
        p.markX=x;p.markT=t;
      }
    }
    function release(e,cancel=false){
      if(!hand||(e&&e.pointerId!==hand.id))return;
      if(!cancel)move(e);
      const p=hand,t=seconds();
      hand=null;
      surface.removeAttribute("data-pulling");
      const vx=cancel?0:p.vx*exp(-12*(t-p.t));
      coastStart=t;
      coast=mtn.matches?0:clamp(vx*.095*Math.sqrt(settings.drag/100),-.145,.145);
      if(!cancel){
        const tap=Math.hypot(p.x-p.originX,p.y-p.originY)<.009;
        emit(p.x,tap?.055:pull(p),clamp(vx*1.25,-1,1),t);
      }else{
        tail=max(t+.38,tail);
        wake();
      }
      if(surface.hasPointerCapture(p.id))surface.releasePointerCapture(p.id);
    }
    surface.addEventListener("pointerdown",e=>{
      if(!e.isPrimary||e.button!==0||hand)return;
      const r=surface.getBoundingClientRect(),t=seconds();
      const x=clamp((e.clientX-r.left)/r.width),y=clamp((e.clientY-r.top)/r.height);
      surface.setPointerCapture(e.pointerId);
      offset=shift(t);coast=0;
      hand={id:e.pointerId,x,y,t,bounds:r,originX:x,originY:y,markX:x,markT:t,vx:0};
      surface.setAttribute("data-pulling","");
      wake();
    });
    surface.addEventListener("pointermove",move);
    surface.addEventListener("pointerup",e=>release(e));
    surface.addEventListener("lostpointercapture",e=>release(e,true));
    surface.addEventListener("pointercancel",e=>release(e,true));
    window.addEventListener("blur",()=>release(null,true));
    document.addEventListener("visibilitychange",()=>{if(document.hidden)release(null,true)});
    surface.addEventListener("click",e=>{if(e.detail===0)emit(.5,.065,0,seconds())});
    surface.addEventListener("keydown",e=>{
      if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
      e.preventDefault();
      if(e.repeat)return;
      const dir=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;
      emit(.5-.18*dir,e.key==="ArrowDown"?-.082:.082,dir,seconds());
    });
    // Split a released crest into a pair of travelling waves. A flick sends
    // more of the energy along the direction the hand was moving.
    function sample(t,field,aspect){
      field.fill(0);
      const n=field.length-1,base=.092+.036*(1-aspect);
      const motion=settings.drag/100*(mtn.matches?.36:1);
      function crest(x,lift,width){
        const a=max(0,floor((x-3*width)*n)),b=min(n,ceil((x+3*width)*n));
        for(let j=a;j<=b;j++){
          const z=(j/n-x)/width,s=z*z;
          field[j]+=lift*motion*(1-1.16*s)*exp(-s);
        }
      }
      if(hand)crest(hand.x,pull(hand),base);
      for(let i=ripples.length-1;i>=0;i--){
        const r=ripples[i],age=max(0,t-r.t)*(mtn.matches?5:1);
        if(age>=2.55){ripples.splice(i,1);continue}
        const dist=age*(mtn.matches?.07:.32+.075*(1-aspect));
        const width=base*r.width*(1+.16*age);
        const lift=r.lift*exp(-1.16*age)*(1-smooth(1.58,2.55,age));
        const share=.5+.34*r.direction;
        crest(r.x+dist,lift*share,width);
        crest(r.x-dist,lift*(1-share),width);
      }
      return shift(t);
    }
    return {sample,isActive:t=>!!hand||t<tail};
  }
  function contours(w,h,settings){
    const aspect=smooth(.8,1.28,w/h),H=h*(.783-.065*aspect);
    const d=max(.78,min(w/960,h/616)),layers=round(63+39*aspect);
    const land=surface(w,h),g=land.getContext("2d",{alpha:false});
    // Sample the ridges and water at least once every four physical pixels.
    const steps=max(180,ceil(w/4)),dx=w/steps;
    const spread=settings.spread/100*(.65+.35*aspect);
    const gain=settings.ink/100,near=[],front=[],traces=[],rnd=randomSource(729);
    const palettes=[
      [[0,"#326c6d"],[.19,"#248270"],[.38,"#518f85"],[.54,"#a3bfb0"],[.74,"#449380"],[.88,"#207964"],[1,"#447f75"]],
      [[0,"#18655b"],[.15,"#238578"],[.35,"#5d9994"],[.48,"#8dc1b0"],[.78,"#24705f"],[1,"#2f816c"]],
      [[0,"#216b5d"],[.18,"#166455"],[.38,"#519585"],[.59,"#578a73"],[.8,"#127664"],[1,"#276758"]],
      [[0,"#326d5a"],[.14,"#167562"],[.38,"#538e78"],[.55,"#378879"],[.79,"#387a60"],[1,"#226959"]]
    ];
    const gradients=palettes.map(colors=>fade(g,0,0,w,0,colors));
    const gauze=fade(g,0,h*.54,0,h,[[0,"#ebf5ed80"],[.38,"#e6f3ebd2"],[.82,"#e8f2ea56"],[1,"#d9eee500"]]);
    const mist=fade(g,0,h*.51,0,h,[[0,"#f6fbf09e"],[.5,"#c6e4d7c7"],[1,"#daebe400"]]);
    function stroke(c,points){
      c.beginPath();c.moveTo(-1,points[0]);
      for(let l=1;l<=steps;l++)c.lineTo(l*dx,points[l]);
      c.stroke();
    }
    function paintLand(){
      const delta=settings.height/100;
      const t=.6,phase=sin(t*.15);
      const factor=h*(.54+.46*aspect)*delta;
      const stretch=1.18-.18*aspect;
      // Only the diffuse paper texture needs a pixel readback. Keep that
      // temporary buffer small and paint every contour at native resolution.
      const scale=min(1,Math.sqrt(1500000/(w*h)));
      const paper=sky(ceil(w*scale),ceil(h*scale));
      g.drawImage(paper,0,0,w,h);
      paper.width=0;
      glow(g,w*(.145+.021*phase),H*.70,w*.25,h*.23,"#41967935");
      glow(g,w*(.865-.03*phase),H*.62,w*.24,h*.28,"#1c927429");
      const wash=fade(g,0,h*.38,0,h,[[0,"#bedbcf"],[.51,"#bdded3"],[.82,"#b9dfd288"],[1,"#daebe400"]]);
      for(let k=0;k<4;k++){
        const N=k===3?round(32+16*aspect):k===2?round(43+24*aspect):layers;
        const turn=[.13,.64,1.73,1.91][k];
        const angular=t*(.105+.016*k)+turn;
        const f=sin(angular*1.84),second=cos(angular*1.32);
        const anchor=(k===0?.077:k===1?.155:k===2?-.01:.22)+.025*f;
        const other=(k===0?.861:k===1?.984:k===2?.817:.92)-.024*second;
        const highL=[.34,.415,.29,.142][k]+.04*phase;
        const highR=[.48,.28,.35,.20][k]-.027*phase;
        g.lineWidth=.84*d;
        for(let j=0;j<N;j++){
          const v=j/N,v2=v*v,s=sin(angular-6*v),z=sin(v*4.8+angular);
          const left=anchor+.15*v+.04*z;
          const right=other-.126*v+.058*s;
          const al=1/(.156+.054*v+.014*s),ar=1/(.144+.058*v+.025*z);
          const liftL=highL*(.73+.27*cos(4*v+turn))*(1-.77*v);
          const liftR=highR*(.82+.18*sin(v*4+turn))*(1-.66*v);
          const shoulder=.13*(1-v)*sin(3.3*v+turn+.5);
          const opposite=.09*(.79-v)*cos(v*2.6+turn+.21);
          const wave=angular*1.9+9.3*v+turn,drift=v*5.1-angular*1.35;
          const points=new Float32Array(steps+1);
          const base=H+h*(-.033+.048*v+.007*sin(3*v+angular)+spread*[.128,.173,.225,.268][k]*v2);
          const ease=smooth(.28,1,v),sway=[.018,.032,.038,.024][k]*h*spread;
          for(let l=0;l<=steps;l++){
            const u=l/steps,b=(u-.5)*stretch+.5;
            const peak=liftL*gauss((b-left)*al)+liftR*gauss((b-right)*ar);
            const fold=shoulder*gauss((b-.30-.06*z)/.124)+opposite*gauss((b-.65+.06*s)/.126);
            const flutter=sin(17*b+wave)*(.031+.014*cos(9*b+drift))+.019*cos(31*b-drift)+.013*sin(7*b+4*v+angular);
            const relief=peak+fold+flutter*(.17+.84*min(1,abs(b-.5)*2.8))*(1-.27*v2)*(k===3?.45:1);
            const current=sin(7.4*u+1.85*k-4.15*v)+.44*cos(13*u+1.46*k+4.7*v);
            const arc=k===3?(.064*gauss((u-.41-.22*v)/.27)-.01*gauss((u-.88)/.18))*(1-v):0;
            const fall=(arc-relief*(1-.91*ease))*(k===3?.74:1);
            points[l]=base+factor*fall+sway*current*v*(1-.42*v2);
          }
          const pulse=.5+.5*cos(t*.74-v*12+2.69*k);
          const shine=.5+.5*cos(29*v-1.3*t+turn);
          const alpha=[.5,.6,.72,.83][k]*(.42+.40*pulse+.37*shine);
          const ink=clamp(gain*alpha*(1-.93*smooth(.63,1,v)));
          let line=points;
          if(k<2){
            g.globalAlpha=ink*(1-.44*ease);g.strokeStyle=gradients[k];stroke(g,points);
            if(j===0||j===round(N*.41)||j===round(N*.78)){
              g.lineTo(w,h+1);g.lineTo(0,h+1);g.closePath();
              g.fillStyle=wash;g.globalAlpha=.245;g.fill();
            }
          }else{
            line=new Float32Array(steps+1);
            const depth=k===3 ? (.85+.15*sin(4.4*v))*(1-.83*smooth(.42,1,v)) : .49*(.58+.42*sin(3.4*v))*(1-.91*smooth(.61,1,v));
            const delay=k===3 ? .86*v : .64*v;
            (k===3?front:near).push({v,ink,points,now:line,depth,delay});
          }
          if(k>1&&v<.85&&j%2===0){
            traces.push({front:k===3,points:line,phase:rnd(),speed:(k===3?.054:.041)+.014*rnd(),width:.036+.09*rnd(),alpha:(.46+.54*rnd())*(1-.9*ease)});
          }
        }
      }
      g.globalAlpha=1;
      g.fillStyle=fade(g,0,0,0,h,[[0,"#f4f6f084"],[.38,"#f4f6f01c"],[.6,"#f4f6f000"],[.77,"#e0f1e826"],[1,"#e5eee8df"]]);
      g.fillRect(0,0,w,h);
      glow(g,w*.5,H*.53,w*(.54-.15*aspect),h*.49,"#fafaf3f6");
      glow(g,w*.5,H*.951,w*.37,h*.136,"#fffef4c7");
    }
    paintLand();
    const phases=new Float32Array(steps+1),angles=new Float32Array(steps+1);
    const profile=new Float32Array(steps+1);
    const deflection=new Float32Array(steps+1),lag=new Float32Array(steps+1);
    const force=new Float32Array(steps+1);
    for(let l=0;l<=steps;l++){
      const u=l/steps;
      profile[l]=h*(.035+.021*aspect)*(1-.18*gauss((u-.5)/.132));
    }
    let redrawFrom=0;
    function swell(c,t,rows,close,shift){
      let top=h;
      const size=settings.amplitude/100;
      const travel=close?.78*t:.51*t;
      for(let l=0;l<=steps;l++){
        const u=l/steps-shift*(close?1:.62);
        phases[l]=(close?9.92:8.25)*u-travel+(close?-1.75:1.18);
        angles[l]=(close?15.2:12.9)*u-(close?1.08:.81)*t+(close?1.46:-2.24);
      }
      c.strokeStyle=gradients[close?3:2];
      for(const {v,ink,points,now,depth,delay} of rows){
        const lift=depth*size;
        const follow=(close?1:.55)*(1-.91*smooth(.21,1,v));
        const slow=close?.18+.67*v:.66+.30*v;
        for(let l=0;l<=steps;l++){
          const p=phases[l]+delay;
          const q=angles[l]-.52*delay;
          const y=sin(p)+.24*sin(q)+.105*cos(2*p);
          const local=deflection[l]+(lag[l]-deflection[l])*slow;
          now[l]=points[l]+profile[l]*lift*y-local*follow;
          top=min(top,now[l]);
        }
        c.lineWidth=d*(v===0?1.22:.89);
        c.globalAlpha=clamp(ink*(v===0?1.23:.92+.08*cos(.57*t+v*8))*(close?1:.81));
        stroke(c,now);
        if(v===0){
          c.lineTo(w,h+1);c.lineTo(0,h+1);c.closePath();
          c.fillStyle=close?gauze:mist;c.globalAlpha=close?.91:.48;c.fill();
        }
      }
      c.lineWidth=d*1.18;
      if(settings.wave>0)for(const trace of traces){
        if(trace.front!==close)continue;
        const {points,phase,speed,width,alpha}=trace;
        const pos=((phase+t*speed)%1)*1.32-.16;
        const lo=pos-width,hi=pos+width,first=max(0,floor(lo*steps)),end=min(steps,ceil(hi*steps));
        if(end<=first)continue;
        c.strokeStyle=fade(c,lo*w,0,hi*w,0,[[0,"#ffffff00"],[.4,"#fffef4bd"],[.58,"#fffef2ed"],[1,"#ffffff00"]]);
        c.globalAlpha=alpha*settings.wave/100;
        c.beginPath();c.moveTo(first*dx,points[first]);
        for(let l=first+1;l<=end;l++)c.lineTo(l*dx,points[l]);
        c.stroke();
      }
      return top;
    }
    function draw(c,t,water,stamp,dt){
      const shift=water.sample(stamp,force,aspect);
      const response=1-exp(-dt*38),drag=1-exp(-dt*11);
      for(let i=0;i<=steps;i++){
        const cap=h*(.069+.033*aspect)*(1-.16*gauss((i/steps-.5)/.156));
        const target=cap*Math.tanh(force[i]/.094);
        deflection[i]+=(target-deflection[i])*response;
        lag[i]+=(deflection[i]-lag[i])*drag;
      }
      c.save();
      // Restore just the area covered by the previous waves. The first
      // frame after a resize restores the entire background.
      const y=redrawFrom;
      c.drawImage(land,0,y,w,h-y,0,y,w,h-y);
      const nearTop=swell(c,t,near,false,shift);
      const frontTop=swell(c,t,front,true,shift);
      redrawFrom=max(0,floor(min(nearTop,frontTop)-2*d-2));
      c.restore();
    }
    return {draw};
  }
  const pond=root.querySelector(".sf-pond"),canvas=pond.querySelector("canvas");
  const ctx=canvas.getContext("2d",{alpha:false});
  let time=.6,last=0,frame=null,visible=true,raf=0;
  let bounds=canvas.getBoundingClientRect();
  const water=waterInput(pond,params,requestDraw);
  function requestDraw(){
    if(!raf&&visible&&!document.hidden&&root.isConnected)raf=requestAnimationFrame(paint);
  }
  function paint(now){
    raf=0;
    if(!visible||document.hidden||!root.isConnected){last=0;return}
    const ratio=window.devicePixelRatio||1;
    const width=round(bounds.width*ratio),height=round(bounds.height*ratio);
    if(!width||!height)return;
    if(last&&now-last<14){requestDraw();return}
    const dt=last?min(.085,(now-last)/1000):1/60;
    if(!frame||width!==canvas.width||height!==canvas.height){
      canvas.width=width;
      canvas.height=height;
      frame=contours(width,height,params);
    }
    const speed=mtn.matches?0:params.speed/100;
    time+=dt*speed;
    last=now;
    frame.draw(ctx,time,water,now/1000,dt);
    if(speed||water.isActive(now/1000))requestDraw();
    else last=0;
  }
  new ResizeObserver(([entry])=>{
    bounds=entry.contentRect;
    requestDraw();
  }).observe(canvas);
  // A display change can leave the CSS size untouched, even while the
  // animation is idle because of reduced motion.
  function watchDensity(){
    const query=matchMedia(`(resolution: ${window.devicePixelRatio||1}dppx)`);
    query.addEventListener("change",()=>{
      watchDensity();
      requestDraw();
    },{once:true});
  }
  watchDensity();
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;requestDraw()}).observe(root);
  mtn.addEventListener("change",requestDraw);
  document.addEventListener("visibilitychange",()=>{last=0;requestDraw()});
  requestDraw();
})();
