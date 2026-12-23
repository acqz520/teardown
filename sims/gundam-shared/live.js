// RX-78-2 as a page you drive: the console (console.js) over the stage (stage.js), run in real time. View buttons and
// keys 1-6, DRAIN SEA (W), X-RAY (X), TRACE (T), LIGHTS (B), PAUSE (space), the throttle slider and ←/→, an orbit you
// drag and a zoom on the wheel. Left alone it plays SCRIPT as an auto tour with an operator's cursor, looped; a click,
// drag, wheel or key hands control to the visitor, and 25 s of quiet hands it back. The throttle is the one input: speed
// sets the gait (kin.gaitFor), the gait phase is integrated frame by frame, and every pose and reading comes from stateAt.
// The beam saber, rifle and shield arrive with the real hull in a later stage.
import * as THREE from 'three';
import {warmComposer} from '../kit/warm.js';
import {createConsole, V_MAX, VIEW_KEYS} from './console.js';
import {onLang, t} from './i18n.js';
import {gaitFor, HERO, legAt, M, REACTOR_RATED, stateAt, wadeAt, WATER} from './kin.js';
import {createMechStage} from './stage.js';

const W = 1600;
const H = 900;
const IDLE = 25;
// the throttle's acceleration and braking, m/s per second
const A_UP = 1.5;
const A_DOWN = 2.0;
const D2R = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smoother = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
const ss = (a, b, t) => smoother((t - a) / (b - a));
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

// the camera for each view: target, azimuth (0 in front, -90 from the right: the walk reads left to right),
// elevation, distance, screen shift
const VIEW_FN = {
  cine: (s, bx) => ({tx: bx + 1.8, ty: 9.2, tz: 0, az: -34 - 9 * Math.sin(s * 0.11), el: 4, d: 74, sx: 0, sy: -42}),
  leg: (s, bx) => ({tx: bx + 0.7, ty: 5.2, tz: 1.4, az: -86 - 4 * Math.sin(s * 0.2), el: 4, d: 50, sx: -20, sy: -14}),
  side: (s, bx) => ({tx: bx + 1.1, ty: 9.0, tz: 0, az: -90, el: 3, d: 74, sx: 0, sy: -42}),
  front: (s, bx) => ({tx: bx, ty: 9.0, tz: 0, az: -3, el: 4, d: 75, sx: 0, sy: -42}),
  top: (s, bx) => ({tx: bx + 2.7, ty: 3.6, tz: 0, az: -55 - 6 * Math.sin(s * 0.1), el: 52, d: 86, sx: 0, sy: -30}),
  // the charge: low over the water ahead of the machine and a little off its line, looking up as it bears down
  charge: (s, bx) => ({tx: bx + 0.9, ty: 9.4, tz: 0, az: -17 - 7 * Math.sin(s * 0.13), el: -3, d: 57 + 5 * Math.sin(s * 0.09), sx: 0, sy: -14}),
};
// the auto tour: the operator's moves, in seconds; slide is [from, to, duration] on the throttle
const SCRIPT = [
  {t: 4.5, btn: 'leg'},
  {t: 6.5, btn: 'xray'},
  {t: 13.0, btn: 'xray'},
  {t: 14.2, btn: 'side'},
  {t: 15.2, btn: 'drain'},
  {t: 16.0, slide: [1.6, 6.5, 2.4]},
  {t: 19.5, btn: 'trace'},
  {t: 21.4, btn: 'drain'},
  {t: 22.0, btn: 'front'},
  {t: 25.5, btn: 'top'},
  {t: 29.5, btn: 'trace'},
  {t: 30.5, btn: 'cine'},
  {t: 33.0, slide: [6.5, 2.0, 1.8]},
  {t: 36.0, btn: 'lights'},
  {t: 38.5, btn: 'lights'},
];
const DURATION = 44;
const TOUR_SPEED0 = 1.6;

const CSS = `
html,body{background:#04070b;overflow:hidden;margin:0;-webkit-user-select:none;user-select:none}
#app{position:absolute!important;inset:auto!important;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
#gl{touch-action:none;cursor:grab}
#gl.drag{cursor:grabbing}
.vb{pointer-events:auto;cursor:pointer}
.vb:hover{filter:brightness(1.35)}
.thrhit{position:absolute;pointer-events:auto;cursor:ew-resize;touch-action:none}
.depthpn{display:none;pointer-events:auto;z-index:20}
.depthpn.on{display:block}
.dtrack{position:absolute;left:16px;top:54px;width:236px;height:3px;background:rgba(128,170,205,.18)}
.dfill{position:absolute;left:0;top:0;height:3px;background:#45d4ff;box-shadow:0 0 6px rgba(69,212,255,.6)}
.dknob{position:absolute;top:-6.5px;width:15px;height:15px;margin-left:-7.5px;border-radius:50%;background:#061018;border:1.6px solid #e3ebf2;box-shadow:0 0 0 3px rgba(69,212,255,.18)}
.dmark{position:absolute;top:-8px;width:1px;height:19px;background:rgba(255,90,60,.55)}
.dmark b{position:absolute;left:4px;top:-6px;font:700 6.5px Inter,sans-serif;letter-spacing:1px;color:#ff5a3c;white-space:nowrap}
.dhit{position:absolute;left:4px;top:38px;width:260px;height:32px;cursor:ew-resize;touch-action:none}
.dchips{position:absolute;left:16px;right:16px;top:82px;display:flex;gap:6px}
.dchip{flex:1;height:17px;display:flex;align-items:center;justify-content:center;border:1px solid rgba(100,190,235,.26);background:rgba(10,15,21,.85);color:#e3ebf2;font:700 8px 'JetBrains Mono',monospace;letter-spacing:.6px;cursor:pointer}
.dchip:hover{filter:brightness(1.35)}
.dchip.on{background:#45d4ff;color:#061018;border-color:#45d4ff}
.vb.open{border-color:#45d4ff;color:#45d4ff}
.tourchip{position:absolute;left:800px;top:48px;transform:translateX(-50%);display:flex;align-items:center;gap:7px;height:21px;padding:0 11px;border:1px solid rgba(128,170,205,.35);background:rgba(10,15,21,.9);color:#dfe7ee;font:700 8.5px Inter,sans-serif;letter-spacing:1.4px;white-space:nowrap;cursor:pointer;pointer-events:auto}
.tourchip i{display:block;width:6px;height:6px;border-radius:50%;background:#45d4ff}
.tourchip.on i{animation:blink 1.2s steps(2) infinite}
@keyframes blink{50%{opacity:.15}}
.turn{position:fixed;left:0;right:0;bottom:18px;text-align:center;font:600 12px/1.4 'JetBrains Mono',monospace;letter-spacing:1px;color:#7d8d9c;text-transform:uppercase;display:none}
@media (orientation:portrait) and (max-width:820px){.turn{display:block}}
`;

export function runLive() {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  document.title = 'RX-78-2 · teardown';
  const app = document.getElementById('app');
  const canvas = document.createElement('canvas');
  canvas.id = 'gl';
  app.appendChild(canvas);
  const st = createMechStage({canvas});
  const ui = createConsole(app);
  st.setLegView(ui.legView);

  // ------------------------------------------------------------ quality tiers: AO first, then MSAA and the shadow map
  const TIERS = [
    {samples: 4, shadow: 2048, ao: true, bloom: true, rain: 5000, refl: 0.5, pr: 2},
    {samples: 4, shadow: 2048, ao: false, bloom: true, rain: 3500, refl: 0.4, pr: 1.5},
    {samples: 0, shadow: 1024, ao: false, bloom: true, rain: 2000, refl: 0.3, pr: 1.1},
  ];
  const light = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700;
  // ?tier=N pins a tier (review captures), otherwise it steps down on a slow GPU
  const pinned = new URLSearchParams(location.search).get('tier');
  let tier = pinned !== null ? clamp(Number(pinned), 0, 2) : light ? 2 : 0;
  let fitReady = false;
  const applyTier = () => {
    const {pr, ...q} = TIERS[tier];
    st.setQuality(q);
    if (fitReady) fit();
  };
  applyTier();

  let scale = 1;
  const fit = () => {
    scale = Math.min(innerWidth / W, innerHeight / H);
    app.style.transform = `translate(${(innerWidth - W * scale) / 2}px, ${(innerHeight - H * scale) / 2}px) scale(${scale})`;
    st.resize(W, H, clamp((devicePixelRatio || 1) * scale, 0.75, TIERS[tier].pr));
  };
  addEventListener('resize', fit);
  fit();
  fitReady = true;
  const toStage = (cx, cy) => {
    const r = app.getBoundingClientRect();
    return [(cx - r.left) / scale, (cy - r.top) / scale];
  };

  const tourChip = document.createElement('div');
  tourChip.className = 'tourchip';
  ui.root.appendChild(tourChip);
  const turnNote = document.createElement('div');
  turnNote.className = 'turn';
  turnNote.textContent = t('turn');
  document.body.appendChild(turnNote);
  const [kx0, ky] = ui.knobAt(0);
  const [kx1] = ui.knobAt(V_MAX);
  const thrHit = document.createElement('div');
  thrHit.className = 'thrhit';
  Object.assign(thrHit.style, {left: `${kx0 - 12}px`, top: `${ky - 13}px`, width: `${kx1 - kx0 + 24}px`, height: '26px'});
  ui.root.appendChild(thrHit);

  // ------------------------------------------------------------ state
  let T = 0;
  let simT = 0;
  let reactorOut = 4e5;
  let phi = 0;
  let bx = 0;
  let dist = 0;
  let speed = TOUR_SPEED0;
  let speedTarget = TOUR_SPEED0;
  // how hard the machine is speeding up, 0..1 and smoothed: it twists the body into the first steps
  let lastSpeed = speed;
  let drive = 0;
  let paused = false;
  let dragging = false;
  // ------------------------------------------------------------ the sea's depth: a panel under its button
  // a slider from a dry floor to just under the hip, the boot top's and the knee's heights marked, a row of presets.
  // The setting moves at once; the sea eases to it
  const D_MAX = 40;
  const PRESETS = [0, 5, 15, 25, 35];
  let depth = WATER;
  let depthNow = WATER;
  const TW = 236;
  const dx = (d) => (d / D_MAX) * TW;
  const bb = ui.btn.depth;
  const dp = document.createElement('div');
  dp.className = 'pn depthpn';
  const dpX = parseFloat(bb.style.left) + parseFloat(bb.style.width) - 268;
  Object.assign(dp.style, {left: `${dpX}px`, top: '38px', width: '268px', height: '110px'});
  dp.innerHTML = `<div class="hd" style="position:absolute;left:12px;top:11px"><i>›››</i><span data-k="t"></span></div>
    <div class="vl mono" data-k="v" style="position:absolute;right:14px;top:9px;color:#45d4ff"></div>
    <div class="dtrack"><div class="dfill"></div>${[['dAnkle', M.ankle], ['dKnee', M.ankle + M.shin]]
      .map(([k, h]) => `<div class="dmark" style="left:${dx(h).toFixed(1)}px"><b data-k="${k}"></b></div>`).join('')}<div class="dknob"></div></div>
    <svg style="position:absolute;left:16px;top:64px" width="${TW}" height="14">${[0, 10, 20, 30, 40]
      .map((v) => `<line x1="${dx(v)}" x2="${dx(v)}" y1="0" y2="4" stroke="#7c8b99" stroke-width=".8"/><text x="${Math.min(TW - 10, Math.max(4, dx(v)))}" y="12" font-size="6.5" text-anchor="middle" fill="#7c8b99">${v}${v === D_MAX ? ' m' : ''}</text>`).join('')}</svg>
    <div class="dhit"></div>
    <div class="dchips">${PRESETS.map((d) => `<div class="dchip" data-d="${d}"></div>`).join('')}</div>`;
  ui.root.appendChild(dp);
  const dEl = (k) => dp.querySelector(`[data-k=${k}]`);
  const dFill = dp.querySelector('.dfill');
  const dKnob = dp.querySelector('.dknob');
  const chips = [...dp.querySelectorAll('.dchip')];
  const labelDepth = () => {
    bb.textContent = `${t('depth')} ${Math.round(depth)} m`;
    dEl('t').textContent = t('depth');
    dEl('dAnkle').textContent = t('dAnkle');
    dEl('dKnee').textContent = t('dKnee');
    for (const c of chips) c.textContent = +c.dataset.d === 0 ? t('dDry') : `${c.dataset.d} m`;
  };
  const paintDepth = () => {
    dEl('v').textContent = `${depthNow.toFixed(1)} m`;
    dFill.style.width = `${dx(depthNow).toFixed(1)}px`;
    dKnob.style.left = `${dx(depth).toFixed(1)}px`;
  };
  // to the nearest half metre
  const setDepth = (d) => {
    depth = Math.round(clamp(d, 0, D_MAX) * 2) / 2;
    labelDepth();
    for (const c of chips) c.classList.toggle('on', Math.abs(+c.dataset.d - depth) < 0.01);
  };
  const toggleDepth = (on = !dp.classList.contains('on')) => {
    dp.classList.toggle('on', on);
    bb.classList.toggle('open', on);
  };
  const closeDepth = () => toggleDepth(false);
  for (const c of chips)
    c.addEventListener('click', () => {
      takeOver();
      lastInput = T;
      setDepth(+c.dataset.d);
    });
  {
    const onMove = (e) => {
      const [x] = toStage(e.clientX, e.clientY);
      setDepth(((x - dpX - 16) / TW) * D_MAX);
      lastInput = T;
    };
    // as with the throttle: no default, so a fast drag off the track never starts a text selection
    dp.querySelector('.dhit').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      takeOver();
      const up = () => {
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
      };
      addEventListener('pointermove', onMove);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
      onMove(e);
    });
  }
  // a press anywhere else closes the panel
  addEventListener('pointerdown', (e) => {
    if (dp.classList.contains('on') && !dp.contains(e.target) && !bb.contains(e.target)) closeDepth();
  });
  onLang(labelDepth);
  setDepth(depth);
  paintDepth();
  const tog = {xray: 0, core: 0, trace: 0, drain: 0, lights: 1};
  const togT = {xray: 0, core: 0, trace: 0, drain: 0, lights: 1};
  let view = 'cine';
  let viewAt0 = 0;
  const off = {az: 0, el: 0, k: 1};
  const cam = {...VIEW_FN.cine(0, 0)};
  let ring = {t: -9, x: 0, y: 0};
  const hist = [];
  let lastSample = -1;
  const wasStance = [true, true];
  const callO = {};
  let jolt = {t: -9, k: 0};
  // punches: when each arm (left, right) last threw one, sim seconds; the next goes to the arm that threw least recently
  const punchT = [-99, -99];
  const fist = [null, null];
  const fistV = [0, 0];
  let lastAn = null;
  // the eight joint motors' temperatures, integrated frame by frame
  const motorT = {};

  const setView = (v) => {
    if (v === view) return;
    view = v;
    viewAt0 = T;
  };
  const setPaused = (p) => {
    paused = p;
    ui.btn.pause.textContent = t(p ? 'resume' : 'pause');
  };
  onLang(() => {
    setPaused(paused);
    turnNote.textContent = t('turn');
    tourChip.innerHTML = '';
  });
  setPaused(paused);
  // what a button does, for the visitor and the tour alike
  const act = (k) => {
    if (VIEW_KEYS.includes(k)) {
      if (togT.core && k !== 'cine') togT.core = 0;
      setView(k);
      Object.assign(off, {az: 0, el: 0, k: 1});
    } else if (k === 'xray') togT.xray = togT.xray ? 0 : 1;
    else if (k === 'trace') {
      togT.trace = togT.trace ? 0 : 1;
      if (togT.trace) st.clearTrails();
    } else if (k === 'drain') togT.drain = togT.drain ? 0 : 1;
    else if (k === 'lights') togT.lights = togT.lights ? 0 : 1;
    else if (k === 'depth') toggleDepth();
    else if (k === 'pause') setPaused(!paused);
  };
  const pulseAt = (x, y) => (ring = {t: T, x, y});

  // ------------------------------------------------------------ the tour
  const AP = {on: true, t0: 0, loop: 0, next: 0};
  let lastInput = 0;
  const resetForTour = () => {
    Object.assign(togT, {xray: 0, trace: 0, drain: 0});
    if (paused) setPaused(false);
    speedTarget = TOUR_SPEED0;
    setView('cine');
    Object.assign(off, {az: 0, el: 0, k: 1});
  };
  const startTour = () => {
    AP.on = true;
    AP.t0 = T;
    AP.loop = 0;
    AP.next = 0;
    resetForTour();
  };
  const takeOver = () => {
    lastInput = T;
    if (!AP.on) return;
    AP.on = false;
    speedTarget = speed;
  };
  // where the cursor stands for an event: the button, or the throttle knob at the slide's start
  const posOf = (e) => (e.btn ? ui.spot(e.btn) : ui.knobAt(e.slide[0]));
  const endOf = (e) => (e.btn ? ui.spot(e.btn) : ui.knobAt(e.slide[1]));
  const tourCursor = (c) => {
    let i = SCRIPT.findIndex((e) => e.t > c);
    if (i < 0) i = SCRIPT.length;
    const prev = SCRIPT[i - 1];
    const next = SCRIPT[i];
    const rest = [1210, 470];
    const from = prev ? endOf(prev) : rest;
    // during a slide the cursor rides the knob
    if (prev?.slide && c < prev.t + prev.slide[2]) {
      const [a, b, d] = prev.slide;
      const [x, y] = ui.knobAt(a + (b - a) * ss(prev.t, prev.t + d, c));
      return {x, y, press: true};
    }
    if (!next) return {x: from[0], y: from[1], press: false};
    const to = posOf(next);
    const k = ss(next.t - 1.0, next.t - 0.08, c);
    const arc = Math.sin(k * Math.PI) * 24;
    return {x: from[0] + (to[0] - from[0]) * k, y: from[1] + (to[1] - from[1]) * k - arc, press: c > next.t - 0.08 && c < next.t + 0.12};
  };

  tourChip.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    lastInput = T;
    if (AP.on) takeOver();
    else startTour();
  });
  addEventListener('pointerdown', takeOver);
  for (const k of [...VIEW_KEYS, 'drain', 'depth', 'xray', 'trace', 'lights', 'pause'])
    ui.btn[k].addEventListener('click', () => {
      takeOver();
      const [x, y] = ui.spot(k);
      pulseAt(x, y);
      act(k);
    });
  {
    const onMove = (e) => {
      const [x] = toStage(e.clientX, e.clientY);
      speedTarget = clamp(((x - kx0) / (kx1 - kx0)) * V_MAX, 0, V_MAX);
      lastInput = T;
    };
    // a fast drag runs off the slider over the console's text: no default, so the press never starts a selection
    thrHit.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      takeOver();
      dragging = true;
      const up = () => {
        dragging = false;
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
      };
      addEventListener('pointermove', onMove);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
      onMove(e);
    });
  }
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.toLowerCase();
    const v = {1: 'cine', 2: 'leg', 3: 'side', 4: 'front', 5: 'top', 6: 'charge'}[key];
    if (v) ui.btn[v].click();
    else if (key === 'x') ui.btn.xray.click();
    else if (key === 'w') ui.btn.drain.click();
    else if (key === 'd') ui.btn.depth.click();
    else if (key === '[' || key === ']') setDepth(depth + (key === ']' ? 1 : -1));
    else if (key === 'escape') closeDepth();
    else if (key === 't') ui.btn.trace.click();
    else if (key === 'b') ui.btn.lights.click();
    else if (key === ' ') ui.btn.pause.click();
    else if (key === 'l') ui.btn.lang.click();
    else if (key === 'arrowright' || key === 'arrowleft') {
      takeOver();
      speedTarget = clamp(speedTarget + (key === 'arrowright' ? 0.5 : -0.5), 0, V_MAX);
    } else return;
    e.preventDefault();
  });
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    drag = {x: e.clientX, y: e.clientY};
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('drag');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = (e.clientX - drag.x) / scale;
    const dy = (e.clientY - drag.y) / scale;
    drag = {x: e.clientX, y: e.clientY};
    off.az -= dx * 0.3;
    off.el = clamp(off.el + dy * 0.2, -10, 70);
    lastInput = T;
  });
  const endDrag = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      takeOver();
      off.k = clamp(off.k * Math.exp(e.deltaY * 0.0012), 0.4, 2.2);
    },
    {passive: false},
  );

  // ------------------------------------------------------------ histories for the charts
  const windowOf = (secs) => hist.filter((h) => h.t >= simT - secs);
  const footfallOf = (rows) => {
    const out = [[], []];
    const t0 = simT - 6;
    for (const side of [0, 1]) {
      let start = null;
      for (const h of rows) {
        if (h.st[side] && start === null) start = h.t;
        if (!h.st[side] && start !== null) {
          out[side].push([(start - t0) / 6, (h.t - t0) / 6]);
          start = null;
        }
      }
      if (start !== null) out[side].push([(start - t0) / 6, 1]);
    }
    return out;
  };
  let pathOf = null;
  let anklePath = [];
  const pathFor = (g) => {
    if (!pathOf || Math.abs(g.amp - pathOf.amp) > 0.01 || Math.abs(g.run - pathOf.run) > 0.01 || Math.abs(g.S - pathOf.S) > 0.05) {
      pathOf = g;
      anklePath = Array.from({length: 72}, (_, i) => legAt(HERO ? 1 : -1, i / 72, g).A);
    }
    return anklePath;
  };

  // ------------------------------------------------------------ the frame
  startTour();
  let last = performance.now();
  const perf = {n: 0, sum: 0, slow: 0, age: 0};
  let odd = false;
  const frame = (now) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    T += dt;
    if (pinned === null && tier < TIERS.length - 1) {
      perf.age += dt;
      if (perf.age > 0.4) {
        perf.sum += dt;
        perf.n++;
        if (perf.sum >= 0.5 && perf.n >= 6) {
          perf.slow = perf.sum / perf.n > 0.022 ? perf.slow + 1 : 0;
          perf.sum = 0;
          perf.n = 0;
          if (perf.slow >= (perf.age < 6 ? 1 : 2)) {
            tier++;
            applyTier();
            Object.assign(perf, {age: 0, slow: 0});
          }
        }
      }
    }

    // the operator: the tour's script, or the visitor's last choices
    let cursor;
    let tourSliding = false;
    if (AP.on) {
      const c = T - AP.t0;
      const loop = Math.floor(c / DURATION);
      if (loop > AP.loop) {
        AP.loop = loop;
        AP.next = 0;
        resetForTour();
      }
      const cyc = c - loop * DURATION;
      while (AP.next < SCRIPT.length && SCRIPT[AP.next].t <= cyc) {
        const e = SCRIPT[AP.next++];
        if (e.btn) {
          act(e.btn);
          const [x, y] = ui.spot(e.btn);
          pulseAt(x, y);
        }
      }
      for (const e of SCRIPT)
        if (e.slide && cyc >= e.t && cyc < e.t + e.slide[2] + 0.1) {
          speedTarget = e.slide[0] + (e.slide[1] - e.slide[0]) * ss(e.t, e.t + e.slide[2], cyc);
          tourSliding = true;
        }
      cursor = tourCursor(cyc);
      const rk = Math.max(0, 1 - (T - ring.t) / 0.55);
      cursor = {...cursor, ring: rk, ringX: ring.x, ringY: ring.y};
    } else {
      if (T - lastInput > IDLE) startTour();
      const rk = Math.max(0, 1 - (T - ring.t) / 0.55);
      cursor = {x: -99, y: -99, press: false, ring: rk, ringX: ring.x, ringY: ring.y};
    }
    // a two-thousand-tonne machine gathers speed over seconds: the throttle eases in with its acceleration held to
    // A_UP (and its braking to A_DOWN), so a full-throttle start takes some five seconds
    speed += clamp((speedTarget - speed) * (1 - Math.exp(-dt / 0.6)), -A_DOWN * dt, A_UP * dt);
    if (dt > 0) drive += (clamp((speed - lastSpeed) / dt / A_UP, 0, 1) - drive) * (1 - Math.exp(-dt / 0.5));
    lastSpeed = speed;
    // the sea drains and floods over a couple of seconds; the rest switch quickly
    for (const k in tog) tog[k] += (togT[k] - tog[k]) * (1 - Math.exp(-dt / (k === 'drain' ? 0.7 : 0.22)));
    // the sea eases to the depth set: the panel's fill follows the sea, its knob the setting
    depthNow += (depth - depthNow) * (1 - Math.exp(-dt / 0.7));
    paintDepth();

    // the gait: speed sets amplitude and cadence, the phase integrates
    const g = gaitFor(speed);
    g.drive = drive;
    const {amp, f} = g;
    if (!paused) {
      simT += dt;
      phi += f * dt;
      bx += speed * dt;
      dist += speed * dt;
    }
    const s = stateAt(phi, g);
    // the joint motors heat with their current and cool toward the night air
    if (!paused && dt > 0)
      for (const a of s.acts) {
        const mt = (motorT[a.name] ??= {T: 28});
        mt.T = Math.min(130, Math.max(28, mt.T + (((a.i / M.iRated) ** 2) * 67 - (mt.T - 28)) / 220 * dt));
        a.temp = mt.T;
      }
    // the accumulators carry the pumps' peaks: the reactor sees the demand averaged over about a step
    if (!paused) reactorOut += (s.reactor - reactorOut) * (1 - Math.exp(-dt / 1.4));
    s.reactor = reactorOut;
    // footfalls at touchdown (a ripple ring, spray, a jolt through the camera), trails while TRACE is on
    s.legs.forEach((L, i) => {
      if (!paused && L.stance && !wasStance[i] && amp > 0.2) {
        const k = clamp(0.35 + 0.65 * amp * Math.min(1, speed / 4), 0, 1) * (1 + 0.5 * g.run);
        // the boot lands on the floor under the water: the surface heaves where the shin goes through it
        const w = wadeAt(L, st.level);
        if (w.wet) st.addImpact(bx + w.x, w.z, simT, k);
        jolt = {t: simT, k};
      }
      wasStance[i] = L.stance;
      if (tog.trace > 0.01 && !paused) st.pushTrail(i, [bx + L.footW[0], L.footW[1], L.footW[2]], tog.trace);
    });
    if (!paused && simT - lastSample >= 1 / 30) {
      lastSample = simT;
      const byName = Object.fromEntries(s.acts.map((a) => [a.name, a.tau]));
      hist.push({t: simT, st: [s.legs[0].share > 0.02, s.legs[1].share > 0.02], F: [s.legs[0].F / 1e3, s.legs[1].F / 1e3], kp: [byName['L-KNEE'], byName['R-KNEE']], P: s.reactor});
      while (hist.length > 2 && hist[0].t < simT - 12.5) hist.shift();
    }

    // the camera eases toward the view's own move plus the visitor's orbit
    const since = T - viewAt0;
    const tgt = VIEW_FN[view](since, bx);
    tgt.az += off.az;
    tgt.el = clamp(tgt.el + off.el, view === 'charge' ? -10 : 1, 82);
    tgt.d *= off.k;
    const k = 1 - Math.exp(-dt / 0.6);
    const dAz = wrapDeg(tgt.az - cam.az);
    cam.az += dAz * k;
    for (const key of ['tx', 'ty', 'tz', 'el', 'd', 'sx', 'sy']) cam[key] += (tgt[key] - cam[key]) * k;
    const swing = Math.min(1, Math.abs(dAz) / 90);
    const load = clamp(s.reactor / REACTOR_RATED, 0, 1);
    // a heavy footfall shakes the shot: a damped vertical jolt on the look point
    const ja = simT - jolt.t;
    const shake = (ja > 0 ? jolt.k * Math.exp(-ja * 5) * Math.sin(ja * 38) * 0.5 : 0) * (view === 'charge' ? 2.4 : 1);
    // the camera never goes under the sea: low shots lift their angle to stay a few metres over it
    const camTy = cam.ty + shake * cam.d * 0.004;
    const camD = cam.d + 30 * swing;
    let camEl = (cam.el + 8 * swing) * D2R;
    const over = depthNow * (1 - tog.drain) + 3;
    if (camTy + camD * Math.sin(camEl) < over) camEl = Math.asin(clamp((over - camTy) / camD, -1, 1));
    // lightning: a double flicker every 13.7 s
    const lu = T % 13.7;
    const flash = Math.exp(-lu * 10) + (lu > 0.22 ? 0.7 * Math.exp(-(lu - 0.22) * 7) : 0);
    const an = st.frame(s, bx, simT, {...cam, ty: camTy, el: camEl, az: (cam.az + (view === 'charge' ? shake * 0.5 : 0)) * D2R, d: camD}, {xray: tog.xray, drain: tog.drain, depth: depthNow, load, trail: tog.trace, lights: tog.lights, flash: Math.min(1, flash)});

    lastAn = an;

    // callouts: the hero leg's parts in LEG view or X-RAY
    const L = s.legs[HERO];
    const kA = s.acts.find((a) => a.key === 'knee' && a.side === L.side);
    const hA = s.acts.find((a) => a.key === 'hip' && a.side === L.side);
    const legOn = view === 'leg' || tog.xray > 0.5 ? 1 : 0;
    const fmt = (a) => t('cyl', (Math.abs(a.tau) / 1e3).toFixed(0), a.i.toFixed(0));
    const defs = [
      {id: 'hip', on: legOn, at: an.hipAct, name: t('hipCyl'), sub: fmt(hA), dx: 70, dy: -46},
      {id: 'knee', on: legOn, at: an.kneeAct, name: t('kneeCyl'), sub: fmt(kA), dx: -80, dy: -40},
      {id: 'kj', on: legOn, at: an.knee, name: t('kneeJ'), sub: t('bend', ((L.flex * 180) / Math.PI).toFixed(1)), dx: 86, dy: 18},
      {id: 'ankle', on: legOn, at: an.ankle, name: t('ankle'), sub: L.stance ? t('onFoot', (L.F / 1e3).toFixed(0)) : t('inAir', ((L.pitch * 180) / Math.PI).toFixed(0)), dx: -84, dy: 34},
    ];
    const callouts = defs.map((c) => {
      const p = st.project(c.at);
      const vis = p && !ui.covered(p[0], p[1]) && !ui.covered(p[0] + c.dx * 1.6, p[1] + c.dy) ? c.on : 0;
      callO[c.id] = (callO[c.id] ?? 0) + (vis - (callO[c.id] ?? 0)) * (1 - Math.exp(-dt / 0.18));
      return {...c, at: p, o: callO[c.id]};
    });

    odd = !odd;
    if (tier > 0 && odd) ui.pointer(cursor);
    else {
      const rows6 = windowOf(6);
      const rows12 = windowOf(12).filter((_, i) => i % 2 === 0);
      ui.update({
        st: s,
        speed,
        amp,
        f,
        gait: g,
        dist,
        drag: dragging || tourSliding,
        view,
        xray: tog.xray,
        drain: tog.drain,
        water: st.level,
        trace: tog.trace,
        lights: tog.lights,
        anklePath: pathFor(g),
        reactorHist: rows12.map((h) => h.P),
        footfall: footfallOf(rows6),
        loadHist: [rows6.map((h) => h.F[0]), rows6.map((h) => h.F[1])],
        kneeHist: [rows6.map((h) => h.kp[0]), rows6.map((h) => h.kp[1])],
        callouts,
        cursor,
      });
    }

    if (tourChip.classList.contains('on') !== AP.on || !tourChip.firstChild) {
      tourChip.classList.toggle('on', AP.on);
      tourChip.innerHTML = AP.on ? `<i></i>${t('tourOn')}` : t('tourOff');
    }
    if (!window.SIM_SHOWN) {
      window.SIM_SHOWN = true;
      dispatchEvent(new Event('simframe'));
    }
    requestAnimationFrame(frame);
  };
  // 着色器预热偶发不返回(某条程序编译不完成就永远 pending):4 秒后强制起循环,首页帧自己边画边编译
  let loopStarted = false;
  const startLoop = () => {
    if (loopStarted) return;
    loopStarted = true;
    requestAnimationFrame(frame);
  };
  warmComposer(st.renderer, st.composer, st.scene, st.camera)
    .then(startLoop)
    .catch((e) => {
      console.error('warm failed', e);
      startLoop();
    });
  setTimeout(startLoop, 4000);
  window.LIVE = {st, cam, startTour, takeOver, act, THREE, get tier() {
    return tier;
  }, get T() {
    return T;
  }, get speed() {
    return speed;
  }, setSpeed: (v) => (speedTarget = v)};
}
