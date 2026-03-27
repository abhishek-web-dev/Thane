/* ============================================================
   BMI Calculator — script.js
   ============================================================
   GAUGE:
   • viewBox "0 0 300 170", pivot (150, 155)
   • Arc from 180° (left) → 0° (right), top half only
   • x = cx + r·cos(θ),  y = cy − r·sin(θ)   [SVG y-flip handled]
   • Segments are CONTIGUOUS — no gaps, full solid semicircle
   • Category labels drawn OUTSIDE the arc, above each segment
   • Needle points UP at rest; groupRot = 90 − bmiAngle
*/

const CX = 150, CY = 155;
const R_OUT = 118, R_IN = 78;
const BMI_MIN = 15, BMI_MAX = 42;

const SEGMENTS = [
  { lo:15,   hi:18.5, color:'#ef5350' },
  { lo:18.5, hi:25,   color:'#66bb6a' },
  { lo:25,   hi:30,   color:'#fdd835' },
  { lo:30,   hi:35,   color:'#ff7043' },
  { lo:35,   hi:40,   color:'#ef5350' },
  { lo:40,   hi:42,   color:'#b71c1c' },
];

// Labels shown outside the arc, one per major category
const CAT_LABELS = [
  { lo:15,   hi:18.5, text:'Underweight', color:'#c62828' },
  { lo:18.5, hi:25,   text:'Normal',      color:'#2e7d32' },
  { lo:25,   hi:30,   text:'Overweight',  color:'#f57f17' },
  { lo:30,   hi:35,   text:'Obese I',     color:'#bf360c' },
  { lo:35,   hi:40,   text:'Obese II',    color:'#b71c1c' },
  { lo:40,   hi:42,   text:'Obese III',   color:'#7f0000' },
];

const TICKS = [18.5, 25, 30, 35, 40];

function f(n){ return n.toFixed(2); }

function bmiToAngle(bmi){
  const b = Math.min(Math.max(bmi, BMI_MIN), BMI_MAX);
  return 180 - ((b - BMI_MIN)/(BMI_MAX - BMI_MIN)) * 180;
}

function pt(deg, r){
  const a = deg * Math.PI / 180;
  return { x: CX + r * Math.cos(a), y: CY - r * Math.sin(a) };
}

// Solid arc segment — NO gaps between segments
function segPath(lo, hi){
  const a1 = bmiToAngle(lo);   // start angle (left side of segment)
  const a2 = bmiToAngle(hi);   // end   angle (right side of segment)
  // a1 > a2 always

  const o1 = pt(a1, R_OUT), o2 = pt(a2, R_OUT);
  const i2 = pt(a2, R_IN),  i1 = pt(a1, R_IN);
  const large = (a1 - a2) > 180 ? 1 : 0;

  return [
    `M ${f(o1.x)} ${f(o1.y)}`,
    `A ${R_OUT} ${R_OUT} 0 ${large} 0 ${f(o2.x)} ${f(o2.y)}`,
    `L ${f(i2.x)} ${f(i2.y)}`,
    `A ${R_IN} ${R_IN} 0 ${large} 1 ${f(i1.x)} ${f(i1.y)}`,
    'Z'
  ].join(' ');
}

function buildGauge(){
  const svg = document.querySelector('.gauge-svg');
  const NS  = 'http://www.w3.org/2000/svg';
  svg.querySelectorAll('.gd').forEach(e => e.remove());
  const needleG = svg.querySelector('#needle-g');

  function inject(el){ el.classList.add('gd'); svg.insertBefore(el, needleG); return el; }
  function make(tag, attrs){
    const el = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k,v]) => el.setAttribute(k,v));
    return el;
  }

  // 1. Draw segments (no gaps → perfectly joined semicircle)
  SEGMENTS.forEach(s => inject(make('path',{ d:segPath(s.lo, s.hi), fill:s.color })));

  // 2. Thin divider lines between segments (clean visual separation)
  SEGMENTS.slice(0,-1).forEach(s => {
    const ang = bmiToAngle(s.hi);
    const outer = pt(ang, R_OUT);
    const inner = pt(ang, R_IN);
    inject(make('line',{
      x1:f(outer.x), y1:f(outer.y), x2:f(inner.x), y2:f(inner.y),
      stroke:'#fff', 'stroke-width':'2', 'stroke-linecap':'round'
    }));
  });

  // 3. Tick value labels (outside arc edge)
  TICKS.forEach(val => {
    const ang = bmiToAngle(val);
    const p   = pt(ang, R_OUT + 14);
    inject(make('text',{
      x:f(p.x), y:f(p.y),
      'text-anchor':'middle','dominant-baseline':'middle',
      'font-family':'DM Sans,sans-serif','font-size':'9.5',
      'font-weight':'700', fill:'#333'
    })).textContent = val;
  });

  // 4. Category labels — placed OUTSIDE the arc, along the curve
  //    Each label sits at the midpoint angle of its segment, at R_OUT + 28
  //    and is rotated tangentially so it reads along the arc
  CAT_LABELS.forEach(({ lo, hi, text, color }) => {
    const midBmi = (lo + hi) / 2;
    const ang    = bmiToAngle(midBmi);
    const r      = R_OUT + 30;
    const p      = pt(ang, r);

    // Tangent rotation: text perpendicular to radius, readable from outside
    const rot = -(ang - 90);

    // White backing rect for legibility
    const bg = make('rect',{
      x: f(p.x - 22), y: f(p.y - 7),
      width:'44', height:'14',
      rx:'3', fill:'rgba(255,255,255,0.85)',
      transform:`rotate(${f(rot)},${f(p.x)},${f(p.y)})`
    });
    inject(bg);

    const txt = make('text',{
      x:f(p.x), y:f(p.y),
      'text-anchor':'middle','dominant-baseline':'middle',
      'font-family':'DM Sans,sans-serif','font-size':'9.5',
      'font-weight':'700', fill: color,
      transform:`rotate(${f(rot)},${f(p.x)},${f(p.y)})`
    });
    txt.textContent = text;
    inject(txt);
  });
}

let currentGroupRot = 90;

function animateNeedle(targetBmi){
  const g     = document.querySelector('#needle-g');
  const toRot = 90 - bmiToAngle(targetBmi);
  const from  = currentGroupRot;
  const dur   = 900, t0 = performance.now();

  function step(now){
    const t = Math.min((now-t0)/dur, 1);
    const e = t<0.5 ? 2*t*t : -1+(4-2*t)*t;
    const r = from + (toRot-from)*e;
    g.setAttribute('transform',`rotate(${f(r)},${CX},${CY})`);
    currentGroupRot = r;
    if(t<1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function getCategory(bmi){
  if(bmi<18.5) return { label:'Underweight', cls:'cat-underweight' };
  if(bmi<25)   return { label:'Normal',       cls:'cat-normal'      };
  if(bmi<30)   return { label:'Overweight',   cls:'cat-overweight'  };
  return             { label:'Obese',          cls:'cat-obese'       };
}

function calculate(){
  const ageEl=document.getElementById('age');
  const feetEl=document.getElementById('feet');
  const inchesEl=document.getElementById('inches');
  const weightEl=document.getElementById('weight');
  const age=parseFloat(ageEl.value);
  const feet=parseFloat(feetEl.value);
  const inches=parseFloat(inchesEl.value)||0;
  const weight=parseFloat(weightEl.value);

  [ageEl,feetEl,inchesEl,weightEl].forEach(el=>el.classList.remove('has-error'));
  let valid=true;
  if(!age||age<2||age>120)          { ageEl.classList.add('has-error');    valid=false; }
  if(!feet||feet<1||feet>8)         { feetEl.classList.add('has-error');   valid=false; }
  if(inches<0||inches>11)           { inchesEl.classList.add('has-error'); valid=false; }
  if(!weight||weight<1||weight>500) { weightEl.classList.add('has-error'); valid=false; }
  if(!valid){ shakeCard(); return; }

  const h = (feet*12+inches)*0.0254;
  const bmi = Math.round((weight/(h*h))*10)/10;
  showResult(bmi);
}

function showResult(bmi){
  document.querySelector('.result-placeholder').style.display='none';
  const c=document.getElementById('resultContent');
  c.style.display='flex'; c.style.animation='none';
  void c.offsetWidth; c.style.animation='';
  document.getElementById('bmiNumber').textContent=bmi.toFixed(1);
  const cat=getCategory(bmi);
  const el=document.getElementById('bmiCategory');
  el.textContent=cat.label; el.className='bmi-category '+cat.cls;
  animateNeedle(bmi);
}

function clearForm(){
  ['age','feet','inches','weight'].forEach(id=>{
    const el=document.getElementById(id); el.value=''; el.classList.remove('has-error');
  });
  document.getElementById('male').checked=true;
  document.querySelector('.result-placeholder').style.display='';
  document.getElementById('resultContent').style.display='none';
  currentGroupRot=90;
  document.querySelector('#needle-g').setAttribute('transform',`rotate(90,${CX},${CY})`);
}

function shakeCard(){
  const c=document.querySelector('.calculator-card');
  c.style.animation='none'; void c.offsetWidth; c.style.animation='shake 0.4s ease';
}

document.addEventListener('DOMContentLoaded',()=>{
  buildGauge();
  document.querySelector('#needle-g').setAttribute('transform',`rotate(90,${CX},${CY})`);
  document.getElementById('calculateBtn').addEventListener('click',calculate);
  document.getElementById('clearBtn').addEventListener('click',clearForm);
  document.querySelectorAll('input[type="number"]').forEach(el=>{
    el.addEventListener('keydown',e=>{ if(e.key==='Enter') calculate(); });
    el.addEventListener('input',()=>el.classList.remove('has-error'));
  });
});

const _s=document.createElement('style');
_s.textContent=`@keyframes shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(6px)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}`;
document.head.appendChild(_s);
