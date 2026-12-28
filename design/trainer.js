'use strict';

// Silent UI study. No player, microphone, score import or host connection.
const $ = id => document.getElementById(id);
const app = $('trainer');
const paths = {
  neck: 'M2 6h20v12H2zM2 12h20M8 6v12m8-12v12',
  strings: 'M3 5h18M3 12h18M3 19h18M8 3v4m9 3v4m-6 3v4',
  history: 'M3 11a9 9 0 1 1 2.5 7M3 5v6h6m3-4v5l3 2',
  logic: 'M4 3h16v18H4zM7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0m5 0 3-3',
  globe: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  sun: 'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
  moon: 'M20 14A9 9 0 0 1 10 3a9.5 9.5 0 1 0 10 11Z',
  restart: 'M5 5v14m14 0L8 12l11-7z',
  play: 'M6 4v16l14-8z', pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  metro: 'M9 3h6l5 18H4zM12 16l7-12M6 16h12',
  mute: 'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m-6 0 6-6',
  unmute: 'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  loop: 'M17 3l4 4-4 4M3 11V9q0-2 2-2h15M7 21l-4-4 4-4m14 0v2q0 2-2 2H4',
  down: 'M6 9l6 6 6-6', next: 'M9 6l6 6-6 6',
  minus: 'M5 12h14', plus: 'M5 12h14M12 5v14',
  focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  shrink: 'M9 4v5H4m11-5v5h5m0 6h-5v5M9 20v-5H4',
  check: 'M4 12l5 5L20 6', x: 'M5 5l14 14m0-14L5 19',
  miss: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M9 12h6',
  timing: 'M12 4v16M7 9l-3 3 3 3m10-6 3 3-3 3',
  phones: 'M3 14v-2a9 9 0 1 1 18 0v2M3 13h4v8H5q-2 0-2-2zm18 0h-4v8h2q2 0 2-2z',
  power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
  wave: 'M2 12h3l3-8 4 16 4-14 3 6h3',
  link: 'M9 15l6-6m-3-3 2-2a4.25 4.25 0 0 1 6 6l-3 3a4.25 4.25 0 0 1-6 0m1 5-2 2a4.25 4.25 0 0 1-6-6l3-3a4.25 4.25 0 0 1 6 0',
  target: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 11v2'
};
function icon(name, colour = '') {
  return `<svg aria-hidden="true" class="glyph ${colour}" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(el => {
  el.outerHTML = icon(el.dataset.icon, el.className);
});

// A miniature contour print for the original exercise.
$('art').innerHTML = '<rect width="100" height="100" fill="#322119"/>' +
  Array.from({length: 32}, (_, i) =>
    `<path d="M-20 ${4 + i * 4} C15 ${80 + i * 2}, 49 ${-55 + i * 4}, 126 ${24 + i * 3}"
      stroke="hsl(${21 + i * .5} 100% ${65 - i * .8}%)" stroke-width="1.7" fill="none"/>`
  ).join('');
document.querySelectorAll('.meter').forEach(el => {
  el.innerHTML = Array.from({length: 24}, (_, i) =>
    `<i class="${i < 16 ? 'on' : i < 19 ? 'hot' : ''}"></i>`
  ).join('');
});

// Original four-bar technique drill. String indices run from high e to low E.
const notes = [
  [4,5], [3,5], [3,7], [2,5], [2,7], [1,5], [1,8], [0,5],
  [0,8], [0,5], [1,8], [1,5], [2,7], [2,5], [3,7], [3,5],
  [3,7], [2,7], [2,9], [1,8], [1,10], [0,8], [0,10], [0,12],
  [0,10], [0,8], [1,10], [1,8], [2,9], [2,7], [3,10], [3,7]
];
// Suggested fretting hand in this exercise, independent of the mock input.
const fingers = [
  1,1,3,1,3,1,4,1, 4,1,3,1,3,1,3,1,
  3,3,3,1,3,1,2,4, 3,1,3,1,3,1,4,1
];
const fingerNames = ['Open', 'Index', 'Middle', 'Ring', 'Little'];
const slurs = new Map([[1,'H'],[5,'H'],[8,'P'],[12,'P'],[19,'H'],[24,'P'],[30,'P']]);
const offset = [0,-5,2,13,0,-12,6,0,-2,7,8,2,-15,3,6,0,4,-6,9,-7,-13,4,0,2,12,-4,7,0,5,-11,0,4];
const pad = n => String(n).padStart(2, '0');
const bar = n => Math.floor(n / 8) + 1;
const beat = n => Math.floor(n % 8 / 2) + 1;
const position = n => pad(bar(n)) + '.' + pad(beat(n));
function pitch(n) {
  const [string, fret] = notes[n];
  const midi = [64,59,55,50,45,40][string] + fret;
  return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi % 12] + (Math.floor(midi / 12) - 1);
}
const isBrowser = () => app.dataset.host === 'browser';
const bounds = range => range === 'off' ? [0,32] : [+range[0] * 8 - 8, +range[2] * 8];
const rangeName = range => range === 'off' ? '1–4' : range[0] === range[2] ? range[0] : range.replace('-', '–');
const state = { pointer: 19, speed: 75, scale: 100, running: false, reviewed: null, inspect: null, full: false };
const range = () => isBrowser() ? (state.loop || '1-4') : '1-4';
const sampleErrors = {10: 'wrong', 16: 'miss'};
function pass(id, speed, errors = {}, region = '1-4') {
  const [start,end] = bounds(region);
  const total = end - start;
  const within = Object.entries(errors).filter(([index]) => +index >= start && +index < end);
  const hits = total - within.length;
  const wrong = within.filter(([,v]) => v === 'wrong').length;
  return {id, speed, start, end, hits, wrong, missed: total - hits - wrong,
    accuracy: Math.round(100 * hits / total), clean: hits === total, region, errors: Object.fromEntries(within)};
}
const makeLog = () => [
  pass(1,60,{5:'miss', 10:'wrong', 16:'miss', 26:'wrong'}),
  pass(2,65,{10:'wrong'}), pass(3,70), pass(4,70), pass(5,70), pass(6,75,sampleErrors)
];
const logs = {logic:makeLog(), browser:makeLog()};
const log = () => logs[app.dataset.host];
const selected = () => state.reviewed || log().at(-1);
const visibleRegion = () => state.reviewed?.region ?? range();
const visibleSpeed = () => state.reviewed?.speed ?? state.speed;
const bpm = speed => Math.round(160 * speed / 100);
function status(i) {
  const [from,to] = bounds(visibleRegion());
  if (i < from || i >= to) return 'outside';
  if (!state.reviewed && i >= state.pointer) return i === state.pointer ? 'current' : 'future';
  return (state.reviewed?.errors || sampleErrors)[i] || 'hit';
}
function describe(i) {
  const type = status(i);
  if (type === 'wrong') return i === 10 ? 'Bend 42¢ flat' : 'One fret high';
  if (type === 'miss') return 'Missed attack';
  if (type === 'outside') return 'Outside loop';
  if (type === 'future') return 'Upcoming';
  if (type === 'current') return 'Playhead';
  const ms = offset[i];
  return ms === 0 ? 'On time' : Math.abs(ms) + ' ms ' + (ms < 0 ? 'early' : 'late');
}
function detail() {
  const i = state.inspect ?? Math.max(bounds(visibleRegion())[0], state.pointer - 1);
  const tag = state.inspect === null ? 'Last note' : 'Bar ' + bar(i) + ' · Beat ' + beat(i);
  $('detail').innerHTML = `<span>${tag}</span><b>${pitch(i)}</b><span class="${status(i)}">${describe(i)}</span>`;
}

// Keep one staff and the neck together at every size. Zoom changes the number
// of measures on screen. The host can always advance to the next page.
function drawScore() {
  const box = $('score');
  const width = box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft);
  if (width <= 0) return;
  const scale = state.scale / 100;
  const count = width > 980 * scale ? 4 : width > 520 * scale ? 2 : 1;
  const focus = state.inspect ?? state.pointer;
  const from = Math.floor(focus / (count * 8)) * count * 8;
  const to = from + count * 8;
  const margin = 35, end = width - 12;
  const gap = (end - margin) / (count * 8);
  const x = i => margin + gap * (i - from + .5);
  const spacing = Math.round(25 * scale);
  const top = 65;
  const base = top + spacing * 5;
  const height = base + 33;
  const size = Math.min(20 * scale, gap * .66);
  const active = focus;
  const [begin,finish] = bounds(visibleRegion());
  const guide = x(active);
  let layers = '';
  let buttons = '';
  const line = (a,b,c,d,stroke,w=1,opacity=1) =>
    `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${stroke}" stroke-width="${w}" opacity="${opacity}"/>`;
  const label = (a,b,t,cls,fill='var(--muted)',font=13) =>
    `<text x="${a}" y="${b}" class="${cls}" fill="${fill}" font-size="${font}" text-anchor="middle" dominant-baseline="central">${t}</text>`;
  const lineColour = 'var(--strings)';
  const accent = 'var(--accent)';
  const marker = 'var(--orange)';
  const track = i => margin + (end - margin) * i / 32;

  layers += line(margin,5,end,5,'var(--edge)',2);
  if (visibleRegion() !== 'off') layers += line(track(begin),5,track(finish),5,accent,2,.26);
  const elapsed = state.reviewed ? active : state.pointer;
  layers += line(track(begin),5,track(elapsed),5,accent,2);
  for (let i=0; i<=32; i++) {
    layers += line(track(i),5,track(i),i%8 ? 9 : 13,i <= elapsed && i>=begin ? accent : lineColour);
  }
  for (let j=0; j<6; j++) {
    const y = top + j*spacing;
    layers += line(margin,y,end,y,lineColour,.9+j*.085,.81);
    layers += label(14,y,'eBGDAE'[j],'',j===notes[active][0]?accent:'var(--muted)',14);
  }
  for (let i=from; i<to; i+=8) {
    const left = x(i) - gap*.5;
    layers += label(left+6,30, pad(bar(i)), 'bar-number' + (bar(i)===bar(active)?' current-bar':''));
    layers += line(left,top-5,left,base+5,lineColour,1.3);
    for(let b=0;b<4;b++) {
      const px=x(i+2*b);
      layers+=label(px,base+21,b+1,active===i+2*b||active===i+2*b+1?'pulse now':'pulse');
      layers+=line(px,top-3,px,base+3,lineColour,.6,.23);
    }
  }
  layers += line(end,top-5,end,base+5,lineColour,1.3);
  layers += `<rect x="${guide-16}" y="37" width="32" height="${base-24}" fill="url(#halo)"/>`;
  layers += line(guide,36,guide,base+12,accent,1.4);
  layers += `<path fill="${marker}" d="M${guide-5} 32h10l-5 8zM${guide-4} ${base+11}h8v3h-8z"/>`;

  for (let i=from; i<to; i++) {
    const [string,fret]=notes[i];
    const y=top+string*spacing;
    const px=x(i);
    const type=status(i);
    const colour = ({hit:'var(--green)',wrong:'var(--coral)',miss:'var(--faint)',outside:'var(--faint)'})[type] || 'var(--ink)';
    const hue = type==='wrong' ? colour : 'var(--muted)';
    const radius = Math.min(gap-4, size*1.77);
    if(slurs.has(i)) {
      layers += `<path d="M${px+1} ${y-size*.65}q${gap/2} -14 ${gap-2} 0" fill="none" stroke="${hue}" stroke-width="1.25"/>`;
      layers += label(px+gap/2,y-size*.65-16,slurs.get(i),'annotation',hue);
    }
    if(i===17) layers+=line(px+gap*.36,y+6,px+gap*.64,y-6,'var(--muted)',2);
    if(i===10) {
      layers+=`<path d="M${px+6} ${y-12}q13 -10 13 -25m-4 5 4-6 4 6" fill="none" stroke="${hue}" stroke-width="1.6"/>`;
      layers+=label(px+17,y-49,'full','annotation',hue);
    }
    if (i===27) {
      layers+=`<path d="M${px-10} ${y-size*.8}q3 -6 6 0t6 0t6 0t6 0" fill="none" stroke="${hue}" stroke-width="1.5"/>`;
    }
    if(type==='miss') {
      layers+=`<rect x="${px-radius/2}" y="${y-size*.71}" width="${radius}" height="${size*1.42}" rx="7" stroke="${colour}" stroke-dasharray="3 3" fill="var(--paper)"/>`;
    } else if(type==='wrong') {
      layers+=`<path d="M${px-4} ${y+15}l8 8m-8 0 8-8" stroke="${colour}" stroke-width="2"/>`;
    } else if(type==='hit' && Math.abs(offset[i])>10) {
      const side = Math.sign(offset[i]);
      const mark = px+side*size*.64;
      layers+=line(mark,y-4,mark,y+4,colour,2);
    }
    if (i===active) {
      layers+=`<rect x="${px-radius/2}" y="${y-size*.76}" width="${radius}" height="${size*1.52}" rx="6" fill="${marker}"/>`;
    }
    layers+=label(px,y,fret,i===active?'active-fret':'fret',colour,size);
    const info = `Bar ${bar(i)}, string ${string+1}, fret ${fret}, ${pitch(i)}, suggested finger ${fingers[i]} ${fingerNames[fingers[i]]}, ${describe(i)}`;
    buttons+=`<button data-note="${i}" aria-label="${info}" style="left:${px}px;top:${y}px;width:${Math.min(gap-1,44)}px;height:${Math.max(32,size+14)}px"></button>`;
  }
  const pager = count === 4 ? '' : `<div class="pager">
    <button data-jump="${from-1}" aria-label="Previous bars" ${from===0?'disabled':''}>‹</button>
    <span>${count===1?'Bar '+bar(from):'Bars '+bar(from)+'–'+bar(to-1)}</span>
    <button data-jump="${to}" aria-label="Next bars" ${to===32?'disabled':''}>›</button></div>`;
  const restore = document.activeElement?.dataset.note;
  box.innerHTML = `<div class="tab-row"><svg viewBox="0 0 ${width} ${height}" aria-hidden="true">
    <defs><linearGradient id="halo"><stop stop-color="${marker}" stop-opacity="0"/>
    <stop offset=".5" stop-color="${marker}" stop-opacity=".18"/><stop offset="1" stop-color="${marker}" stop-opacity="0"/></linearGradient></defs>
    ${layers}</svg>${buttons}</div>${pager}`;
  if (restore !== undefined) box.querySelector('[data-note="'+restore+'"]')?.focus({preventScroll:true});
  if (!$('neck').hidden) {
    const [s,f] = notes[active];
    const limit = active >= begin && active < finish ? finish : 32;
    const upcoming = [[s,f,fingers[active]]];
    const following = active + 1 < limit ? active + 1 :
      (visibleRegion() !== 'off' && !state.reviewed && active < finish ? begin : null);
    if (following !== null) upcoming.push([...notes[following],fingers[following]]);
    paintNeck($('wood'), $('dots'), upcoming);
    const finger = fingers[active];
    $('hand').querySelectorAll('g').forEach((group,i) => group.classList.toggle('chosen', i+1 === finger));
    $('suggestion').textContent = finger + ' · ' + fingerNames[finger];
    const next = upcoming[1]?.[2];
    $('next-finger').textContent = next ? 'Next ' + next + ' · ' + fingerNames[next] : 'End of phrase';
    $('neck-label').innerHTML = `<b>${pitch(active)}</b> String ${s+1} · Fret ${f}`;
    $('dots').setAttribute('aria-label', `Tab position, string ${s+1} fret ${f}, ${pitch(active)}`);
  }
  $('position').textContent=position(state.reviewed ? active : state.pointer);
  detail();
  if ($('neck').hidden) {
    const finger = fingers[active];
    $('detail').insertAdjacentHTML('beforeend', '<span class="finger-cue">Finger ' + finger + ' · ' + fingerNames[finger] + '</span>');
  }
}

function renderSummary() {
  const p = selected();
  $('pass-title').textContent = state.reviewed ? 'Pass review' : 'Last pass';
  const label = p.end - p.start === 8 ? 'Bar' : 'Bars';
  $('pass-meta').textContent = `#${pad(p.id)} · ${label} ${rangeName(p.region)} · ${p.speed}%`;
  $('result').innerHTML = `<strong>${p.accuracy}%</strong>` +
    [['Hit',p.hits,'hit'],['Wrong',p.wrong,'wrong'],['Missed',p.missed,'miss'],['Extra',0,'extra']]
      .map(([name,value,type]) => `<div class="count"><strong class="${type}">${value}</strong>${name}</div>`).join('');
  const i = +Object.keys(p.errors)[0];
  const issue = i===10 ? 'Bend 42¢ flat' : p.errors[i]==='wrong' ? 'One fret high' : 'Missed attack';
  $('action').innerHTML = p.clean ? `<div class="next">${icon('check','hit')}Clean pass · All ${p.hits} targets hit</div>` :
    `<button data-review="${i}">${icon('target')}Bar ${bar(i)} · ${issue}${icon('next')}</button>`;

  // A streak belongs to one exact range. Once cleared, a step stays cleared.
  const relevant = log().filter(r=>r.id<=p.id && r.start===p.start && r.end===p.end);
  const steps = Array.from({length:11}, (_,j) => {
    const speed = 50 + 5*j;
    let streak=0, cleared=false;
    for(const r of relevant) {
      streak = r.clean && r.speed >= speed ? streak+1 : 0;
      if(streak>=3) cleared=true;
    }
    return {speed,streak,cleared};
  });
  const next=steps.find(s=>!s.cleared);
  $('streak').textContent = next ? next.streak + ' / 3 clean passes' : '3 / 3 clean passes';
  $('steps').innerHTML = steps.map(s => {
    const style = s.cleared?'past':s===next?'current':'';
    const desc = s.cleared?'cleared':s===next?'next step':'pending';
    return `<span class="step ${style}" aria-label="${s.speed}% ${desc}">${s.speed}%</span>`;
  }).join('');
  $('goal').innerHTML = next
    ? `${icon('target')} Next target <b>${next.speed}% · ${bpm(next.speed)} BPM</b>`
    : `${icon('check')}${p.end-p.start===32?'Mastered':'Loop cleared'} at full speed`;
}
function renderHistory() {
  $('records').innerHTML =
    '<div class="record"><span>Pass</span><span>Bars</span><span>Speed</span><span>Accuracy</span><span>Result</span><span>By bar</span></div>' +
    log().slice().reverse().map(p => {
      const strip = [1,2,3,4].map(b => {
        const failed = Object.keys(p.errors).some(n=>bar(+n)===b);
        const skip = b<=p.start/8||b>p.end/8;
        return `<i class="${skip?'skip':failed?'error':''}"></i>`;
      }).join('');
      return `<button class="record" data-pass="${p.id}">
        <b>#${pad(p.id)}</b><span>${rangeName(p.region)}</span><span>${p.speed}%</span>
        <b>${p.accuracy}%</b><span class="${p.clean?'hit':'wrong'}">${p.clean?'Clean':'Review'}</span>
        <span class="bar-strip">${strip}</span>${icon('next')}</button>`;
    }).join('');
}
function press(id,on) { $(id).setAttribute('aria-pressed',String(on)) }
function toggle(id) {
  const flag=$(id).getAttribute('aria-pressed')!=='true';
  press(id,flag);
  return flag;
}
function render() {
  const history=app.dataset.view==='history';
  const review=state.reviewed;
  const speed=visibleSpeed();
  app.querySelectorAll('[data-switch]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn.dataset.switch===app.dataset.host)));
  $('practice').hidden=history;
  $('history').hidden=!history;
  press('history-link',history);
  press('practice-link',!history);
  if(history) {renderHistory();return}
  $('tempo').textContent=bpm(speed);
  $('speed').textContent=speed+'%';
  $('scale').textContent=state.scale+'%';
  $('zoom-out').disabled=state.scale===80;
  $('zoom-in').disabled=state.scale===140;
  $('faster').disabled=speed===120 || !!review;
  $('slower').disabled=speed===25 || !!review;
  $('play').innerHTML=icon(state.running?'pause':'play');
  $('play').setAttribute('aria-label',state.running?'Pause simulation':'Play simulation');
  $('sync').innerHTML=review?`<button id="leave-review">${icon('history')}Exit review</button>`:
    isBrowser()?icon('wave')+(state.running?'Playing':'Paused'):icon('link')+'Following Logic';
  $('loop').disabled=!!review;
  $('loop').value = visibleRegion();
  renderSummary();
  drawScore();
}

// The preview only moves the cursor and replays the illustrated feedback.
let interval;
function pause() {
  clearInterval(interval);
  state.running=false;
}
function start() {
  const [startAt,end]=bounds(range());
  if(state.pointer>=end||state.pointer<startAt) state.pointer=startAt;
  state.inspect=null;
  state.running=true;
  render();
  interval=setInterval(()=>{
    state.pointer++;
    if(state.pointer>=end){
      if(state.full){
        const history=log();
        history.push(pass(history.length+1,state.speed,sampleErrors,range()));
      }
      state.pointer=startAt;
      state.full=true;
      if(range()==='off') pause();
      render();
    } else drawScore();
    if($('click').getAttribute('aria-pressed')==='true' && !(state.pointer%2) && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      $('click').animate([{opacity:1},{opacity:.4},{opacity:1}],160);
  },30000/bpm(state.speed));
}
function resetPosition() {
  pause();
  state.reviewed=null;
  state.inspect=null;
  state.pointer=bounds(range())[0];
  state.full=true;
}
function view(name) {
  pause();
  state.reviewed=null;
  state.inspect=null;
  app.dataset.view=name;
  app.classList.remove('focused');
  press('focus',false);
  $('focus').innerHTML=icon('focus');
  render();
}
function reviewPass(p,i=p.start) {
  pause();
  app.dataset.view='practice';
  state.reviewed=p;
  state.inspect=i;
  render();
}
$('hosts').onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn||btn.dataset.switch===app.dataset.host)return;
  app.dataset.host=btn.dataset.switch;
  $('loop').value='1-4';
  state.pointer=19;
  state.loop='1-4';
  state.full=false;
  state.speed=75;
  view(app.dataset.view);
};
$('practice-link').onclick=()=>view('practice');
$('history-link').onclick=()=>view('history');
$('records').onclick=e=>{
  const btn=e.target.closest('[data-pass]');
  if(btn) reviewPass(log().find(p=>p.id===+btn.dataset.pass));
};
$('action').onclick=e=>{
  const btn=e.target.closest('[data-review]');
  if(btn) reviewPass(selected(),+btn.dataset.review);
};
$('sync').onclick=()=>{ if(state.reviewed) view('practice') };
$('score').onclick=e=>{
  const btn=e.target.closest('button');
  if(!btn)return;
  pause();
  const i=+(btn.dataset.note??btn.dataset.jump);
  state.inspect=i;
  if(isBrowser()&&!state.reviewed && status(i)!=='outside'){
    state.pointer=i;
    state.full=state.pointer===bounds(range())[0];
  }
  render();
};
$('play').onclick=()=>{
  if(state.running){pause();render()}
  else {if(state.reviewed)resetPosition();start()}
};
$('restart').onclick=()=>{resetPosition();render()};
$('loop').onchange=()=>{
  state.loop=$('loop').value;
  resetPosition();
  render();
};
$('click').onclick=()=>toggle('click');
$('guide').onclick=()=>{ $('guide').innerHTML=icon(toggle('guide')?'mute':'unmute') };
for(const [id,diff] of [['slower',-5],['faster',5]]) $(id).onclick=()=>{
  const playing=state.running;
  pause();
  state.speed+=diff;
  state.full=state.pointer===bounds(range())[0];
  if(playing) start(); else render();
};
for(const [id,diff] of [['zoom-out',-10],['zoom-in',10]]) $(id).onclick=()=>{
  state.scale+=diff;render();
};
$('focus').onclick=()=>{
  const focused=toggle('focus');
  app.classList.toggle('focused',focused);
  $('focus').innerHTML=icon(focused?'shrink':'focus');
  render();
};
$('show-neck').onclick=()=>{ $('neck').hidden=!toggle('show-neck'); drawScore() };
const dark = () => document.documentElement.style.colorScheme
  ? document.documentElement.style.colorScheme==='dark' : matchMedia('(prefers-color-scheme: dark)').matches;
$('theme').onclick=()=>{
  document.documentElement.style.colorScheme=dark()?'light':'dark';
  $('theme').innerHTML=icon(dark()?'sun':'moon');
};
$('theme').innerHTML=icon(dark()?'sun':'moon');

function rig() {
  $('listen').onclick=()=>toggle('listen');
  const controls=[['Gain',6.5],['Bass',4],['Mid',6],['Treble',7],['Master',4.5]];
  $('dials').innerHTML=controls.map(([label,value]) => `<label class="dial">
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M12 52A28 28 0 1 1 52 52" stroke="var(--strings)" stroke-width="3" fill="none" stroke-linecap="round"/>
      <path class="arc" d="M12 52A28 28 0 1 1 52 52" pathLength="100" stroke="var(--accent)" stroke-width="3" fill="none" stroke-linecap="round"/>
      <circle cx="32" cy="32" r="22.5" fill="var(--inset)" stroke="var(--edge)"/>
      <circle cx="32" cy="31" r="20" fill="var(--face)" stroke="var(--strings)" stroke-width=".6"/>
      <path class="needle" d="M32 11v6" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
    </svg>
    <output>${value}</output><span>${label}</span>
    <input type="range" min="0" max="10" step=".1" value="${value}" aria-label="${label}">
  </label>`).join('');
  document.querySelectorAll('.dial').forEach(el=>{
    const slider=el.querySelector('input');
    slider.oninput=()=>{
      el.querySelector('output').value=slider.valueAsNumber.toFixed(1);
      el.querySelector('.arc').setAttribute('stroke-dasharray',slider.value*10+' 100');
      el.querySelector('.needle').setAttribute('transform',`rotate(${slider.value*27-135} 32 32)`);
    };
    slider.oninput();
  });
  const opts=['Dynamic · on axis','Dynamic · off axis','Ribbon · edge'];
  for(const id of ['mic-a','mic-b']) $(id).innerHTML=opts.map(s=>'<option>'+s+'</option>').join('');
  $('mic-b').selectedIndex=2;
  $('blend').oninput=()=>{ $('mix').value=$('blend').value+'%' };
  for (const id of ['amp-power','cab-power']) $(id).onclick=()=>{
    const active=toggle(id);
    $(id).nextElementSibling.querySelectorAll('input,select').forEach(el=>{el.disabled=!active});
  };
}
rig();
render();
const resize = new ResizeObserver(drawScore);
resize.observe($('score'));
resize.observe($('neck'));
