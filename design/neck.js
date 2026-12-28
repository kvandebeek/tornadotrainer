'use strict';

// The neck is an original drawing. Project every string, fret and marker into
// the same tapered plane. Cache the static materials between note changes.
globalThis.paintNeck = (() => {
  let cacheKey;
  function fit(canvas,w,h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(dpr*w);
    canvas.height = Math.round(dpr*h);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr,dpr);
    return ctx;
  }
  function geometry(w,h,first,last) {
    // RG652AHMFX reference dimensions in mm. The view magnifies the
    // distance between the strings slightly for the finger numbers.
    const length = n => 648 * (1 - 2 ** (-n / 12));
    const start = length(first - 1), span = length(last) - start;
    const project = n => (length(n) - start) / span;
    const widthAt = t => 43 + 15 * (start + t*span) / length(24);
    const lane = s => .09 + s * .164;
    // The treble side is farther from the viewer.
    const point = (t,v) => [
      t*w + (.5-v) * Math.min(.13*h, .06*w),
      h*(.14 + t*.14 + v*.57*widthAt(t)/widthAt(0))
    ];
    const wire = (n,v) => point(project(n),v);
    const centre = n => (project(n-1) + project(n)) / 2;
    return {w,h,first,last,project,lane,point,wire,centre};
  }
  function path(ctx,points,fill,stroke,width=1) {
    ctx.beginPath();
    for(const [x,y] of points) ctx.lineTo(x,y);
    if(fill) {ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
    if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }
  function gradient(ctx,a,b,stops) {
    const g=ctx.createLinearGradient(...a,...b);
    stops.forEach(([p,c])=>g.addColorStop(p,c));
    return g;
  }
  function glow(ctx,x,y,r,colour) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,colour);g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function materials(ctx,g) {
    const {w,h,first,last,lane,point,wire,centre}=g;
    let seed=8465;
    const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const stroke=(a,b,c,width)=>path(ctx,[a,b],null,c,width);
    const strip=(a,b,c)=>path(ctx,[point(-.2,a),point(1.2,a),point(1.2,b),point(-.2,b)],c);

    ctx.fillStyle=gradient(ctx,[0,0],[w,h],[[0,'#100d10'],[.46,'#101722'],[1,'#0e111b']]);
    ctx.fillRect(0,0,w,h);
    glow(ctx,.23*w,.8*h,.36*w,'#164547');
    glow(ctx,.77*w,.2*h,.45*w,'#0c5a6c');
    for(let i=0;i<42;i++) {
      const px=rand()*w, py=rand()*h;
      glow(ctx,px,py,6+rand()*30,px<w*.5?'#ff9b343f':'#a2c6ff2e');
    }

    // Binding and the rolled edge of the neck.
    strip(0,1.12,'#100c0c');
    strip(1.04,1.105,'#a8754c');
    strip(1.004,1.058,'#ccbca8');
    strip(1,1.017,'#fff7e2');
    strip(-.027,0,'#fff4d7');
    strip(0,1,gradient(ctx,[0,0],[w,h],[
      [0,'#c68f58'],[.22,'#ecc087'],[.44,'#f6d5aa'],[.7,'#e1ac71'],[1,'#f7dcae']
    ]));
    ctx.save();
    path(ctx,[point(-.2,0),point(1.2,0),point(1.2,1),point(-.2,1)]);
    ctx.clip();
    for(let i=0;i<1650;i++) {
      const v=rand(), from=rand()*1.6-.6, to=from+.02+rand()*.65;
      ctx.beginPath();
      ctx.moveTo(...point(from,v));
      ctx.bezierCurveTo(...point(from+.25*(to-from),v+rand()*.024-.012),
        ...point(from+.6*(to-from),v+rand()*.024-.012),...point(to,v));
      ctx.strokeStyle=rand()<.52?'#a6612c':'#fff6ca';
      ctx.lineWidth=.2+rand()**3*1.35;
      ctx.globalAlpha=.025+rand()*.105;
      ctx.stroke();
    }
    // Fine elliptical knots and the rippled grain around each bird's eye.
    for(let i=0;i<w/9;i++){
      const [x,y]=point(rand(),rand());
      const size=.6+rand()**2*3.1;
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(rand()*.7-.25);
      ctx.scale(1.35,.86);
      ctx.globalAlpha=.23+rand()*.4;
      const eye=ctx.createRadialGradient(0,0,0,0,0,size*2.7);
      eye.addColorStop(0,'#8f431b');
      eye.addColorStop(.24,'#c16f35');
      eye.addColorStop(.38,'#ffecbb');
      eye.addColorStop(.59,'#cb823a68');
      eye.addColorStop(1,'#b67e4100');
      ctx.fillStyle=eye;
      ctx.fillRect(-3*size,-3*size,6*size,6*size);
      ctx.restore();
    }
    ctx.globalAlpha=1;
    strip(0,1,gradient(ctx,point(.55,0),point(.55,1),[
      [0,'#6e380f52'],[.1,'#fffae342'],[.45,'#fff2dc17'],[.9,'#752f0a08'],[1,'#66340945']
    ]));
    ctx.restore();
    for(let i=first;i<=last;i++) {
      const t=centre(i);
      if(![3,5,7,9,12,15,17,19,21,24].includes(i)) continue;
      for(const v of i%12===0?[.25,.75]:[.5]) {
        const [x,y]=point(t,v);
        const radius=h*.038;
        ctx.beginPath();
        ctx.ellipse(x,y,radius,radius*.92,.12,0,Math.PI*2);
        ctx.fillStyle='#1b1b1e';
        ctx.fill();
        ctx.strokeStyle='#ffefd0';
        ctx.lineWidth=.85;
        ctx.stroke();
      }
      const [dotX,dotY]=point(t,1.037);
      ctx.beginPath();ctx.ellipse(dotX,dotY,3,1.8,.13,0,Math.PI*2);ctx.fillStyle='#2e2925';ctx.fill();
    }

    // Rounded nickel fret crowns with a thin edge reflection.
    for(let i=first-1;i<=last;i++){
      const a=wire(i,-.018), b=wire(i,1.015);
      const r=w<500?2.1:3.3;
      const along=shift=>[[a[0]+shift,a[1]],[b[0]+shift,b[1]]];
      ctx.lineCap='round';
      stroke(...along(1.5),'#4a291660',2*r+3);
      stroke(a,b,gradient(ctx,a,b,[[0,'#dce4ef'],[.17,'#5d6164'],[.52,'#d2d3bb'],[.80,'#84868a'],[1,'#d4cacc']]),2*r);
      stroke(...along(-.58*r),'#3c3b39',.74*r);
      stroke(...along(.64*r),'#353432',.58*r);
      stroke(...along(-.1*r),'#fffdf4',.36*r);
    }
    // Six strings. Bass strings pick up a fine helical highlight.
    for(let s=0;s<6;s++){
      const v=lane(s), a=point(-.13,v), b=point(1.13,v);
      const thickness=[1.15,1.47,1.78,2.38,2.98,3.8][s];
      const shifted=(dy,c,size)=>stroke([a[0],a[1]+dy],[b[0],b[1]+dy],c,size);
      shifted(3.2,'#4c230c78',thickness+1.3);
      shifted(1,'#201711',thickness+1.2);
      shifted(0,gradient(ctx,a,b,[[0,'#928879'],[.29,'#c7baa4'],[.63,'#9b9b93'],[1,'#b7b7c1']]),thickness);
      shifted(-thickness*.25,'#fff7dd',Math.max(.5,thickness*.32));
      if(s>2){
        ctx.setLineDash([.56,.98]);
        shifted(.3,'#38352f85',thickness);
        ctx.setLineDash([]);
      }
    }
    const shade=gradient(ctx,[0,0],[0,h],[[0,'#0000001a'],[.24,'transparent'],[.67,'transparent'],[1,'#020407b8']]);
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  }
  return function(wood,dots,positions) {
    const {clientWidth:w,clientHeight:h}=wood;
    if(!w||!h) return;
    const [s,f]=positions[0] ?? [0, -1];
    const visible=w>=780?10:w>=430?8:Math.max(4,Math.floor(w/55));
    const clamp=n=>Math.min(25-visible,Math.max(1,n));
    const nextFret=positions[1]?.[1];
    const anchor=f>0?f:nextFret>0?nextFret:7;
    let first=clamp(visible===10?4:visible===8?5:anchor-Math.floor(visible*.45));
    if (nextFret>0 && nextFret<first) first=nextFret;
    if (nextFret>=first+visible) first=nextFret-visible+1;
    first=clamp(Math.min(anchor,Math.max(first,anchor-visible+1)));
    const g=geometry(w,h,first,first+visible-1);
    const key=[w,h,first,window.devicePixelRatio].join('-');
    if (cacheKey!==key) { materials(fit(wood,w,h),g); cacheKey=key }
    const ctx=fit(dots,w,h);
    ctx.textAlign='center';
    for (let n=g.first; n<=g.last; n++) {
      const [tx,ty]=g.point(g.centre(n),0);
      ctx.fillStyle=n===f?'#ffba5d':'#ced4df';
      ctx.font=n===f?'bold 14px -apple-system,system-ui,sans-serif':'550 12px -apple-system,system-ui,sans-serif';
      ctx.fillText(String(n),tx,ty-12);
    }
    if (!positions.length) return;
    const radius=w<480?12:15;
    if (f===0) {
      const [,y]=g.point(.02,g.lane(s));
      ctx.beginPath();ctx.arc(23,y,radius,0,Math.PI*2);
      ctx.strokeStyle='#ffae3c';ctx.lineWidth=4;ctx.stroke();
      ctx.fillStyle='#15171d';ctx.fill();
      ctx.fillStyle='#fff';ctx.fillText('0',23,y+4);
      return;
    }
    const [currentX,currentY]=g.point(g.centre(f),g.lane(s));
    const light=gradient(ctx,[currentX,0],[w,0],[[0,'#fff7ab'],[.5,'#ffb533'],[1,'#ff99172b']]);
    const segment=[[currentX,currentY],g.point(1.15,g.lane(s))];
    ctx.save();ctx.shadowBlur=14;ctx.shadowColor='#ff8d00';
    path(ctx,segment,null,'#ff8b1a99',7);
    path(ctx,segment,null,light,2.8);
    ctx.restore();
    glow(ctx,currentX,currentY,49,'#ff8f00ed');
    for(let j=positions.length-1;j>=0;j--){
      const [string,fret,finger]=positions[j];
      if(fret<g.first||fret>g.last)continue;
      let t=g.centre(fret);
      const r=radius-(j?3:0);
      // Separate adjacent strings at the same fret, keeping the small
      // second marker on its string. A repeated position shares the dot.
      if(j && fret===f && string!==s) {
        const shift=Math.min((g.project(fret)-t)*.62, (radius+r+4)/w);
        t+=shift;
      }
      const [x,y]=g.point(t,g.lane(string));
      if (j && Math.hypot(x-currentX,y-currentY) < radius+r+2) continue;
      if(!j) {
        ctx.beginPath();ctx.arc(x,y,r+5,0,2*Math.PI);
        ctx.strokeStyle='#71320cc4';ctx.lineWidth=1.9;ctx.stroke();
      }
      ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
      ctx.fillStyle=j?'#11151dea':'#ff9b28';ctx.fill();
      ctx.strokeStyle=j?'#fff9ee':'#fff0bd';ctx.lineWidth=j?1.25:1.75;ctx.stroke();
      ctx.font=`bold ${r+2}px -apple-system, system-ui, sans-serif`;
      ctx.fillStyle=j?'#f5f6fb':'#2e1704';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(String(finger),x,y+.5);
    }
  };
})();
