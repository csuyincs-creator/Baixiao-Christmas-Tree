import { FILM } from './film/vtime.js';
import './style.css';
import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/jost/300.css';
import '@fontsource/jost/400.css';
import * as THREE from 'three';
import gsap from 'gsap';
import { QUALITY, TREE, DEBUG, SKIP_INTRO } from './config.js';
import { U } from './scene/uniforms.js';
import { createTree } from './scene/tree.js';
import { createDecorations } from './scene/decorations.js';
import { createStar } from './scene/star.js';
import { createEnvironment, buildEnvMap } from './scene/environment.js';
import { createParticles } from './scene/particles.js';
import { createInteractives } from './scene/interactives.js';
import { createPost } from './fx/post.js';
import { HandTracker } from './gesture/tracker.js';
import { GestureRecognizer } from './gesture/recognizer.js';
import { synthHand, synthResult } from './gesture/synth.js';
import { Cursor } from './ui/cursor.js';
import { Card } from './ui/card.js';
import { ITEMS } from './content/items.js';
import { damp, clamp, lerp, TAU } from './util.js';
import { t as tr, applyLang, toggleLang, onLang, cardText, getLang } from './i18n.js';

/* ═════════════════════════ renderer & scene ═════════════════════════ */
// in debug runs (often a background tab) let animations keep real time
gsap.ticker.lagSmoothing(DEBUG ? 0 : 1000, 16);
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: FILM });
let dpr = FILM ? (+new URLSearchParams(location.search).get('fdpr') || 1.5) : Math.min(devicePixelRatio, QUALITY.dpr);
renderer.setPixelRatio(dpr);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 1200);
scene.environment = buildEnvMap(renderer);
scene.environmentIntensity = 0.9;

const env = createEnvironment();
scene.add(env.group);
const treeRoot = new THREE.Group();
scene.add(treeRoot);
const tree = createTree();
treeRoot.add(tree.group);
const fx = createParticles();
scene.add(fx.group);
const inter = createInteractives(scene, treeRoot, ITEMS, fx);
const deco = createDecorations(tree, inter.reserved);
treeRoot.add(deco.group);
const star = createStar();
scene.add(star.group);

scene.add(new THREE.HemisphereLight(0x3d55a8, 0x160d06, 0.7));
const key = new THREE.DirectionalLight(0xffd3a0, 1.5);
key.position.set(6, 10, 9);
scene.add(key);
const rim = new THREE.DirectionalLight(0x7090ff, 2.4);
rim.position.set(-9, 6, -8);
scene.add(rim);

const post = createPost(renderer, scene, camera);
post.setSize(innerWidth, innerHeight, dpr);

/* ═════════════════════════ UI ═════════════════════════ */
const $ = (s) => document.querySelector(s);
const cursor = new Cursor($('#cursor-layer'));
const card = new Card($('#card-layer'));
card.preload(inter.list);
const ui = {
  hint: $('#hint'), status: $('#status'), statusText: $('.status__text'), controls: $('#controls'),
  title: $('#title'), greeting: $('#greeting'), guide: $('#guide'), hold: $('#hold-ring'),
  holdCircle: $('#hold-ring circle'), preview: $('#preview'), video: $('#webcam'), overlay: $('#preview-overlay'),
};

/* ═════════════════════════ app state ═════════════════════════ */
const app = {
  state: 'intro',
  angle: -0.25, omega: 0, alpha: 0, prevOmega: 0,
  zoom: 20.5, zoomTarget: 20.5, elev: 0.06, elevTarget: 0.06,
  pointer: { source: 'none', x: innerWidth / 2, y: innerHeight / 2, seen: -9 },
  hovered: null, dwell: 0, current: null, savedZoom: 20.5,
  lastInput: 0, cooldownUntil: 0,
  handMode: 'off',            // off | loading | ready | error
  handsVisible: 0, lastHandSeen: -99,
  focus: 0, focusTarget: 0,
  steer: false,               // a rotation stroke is active this frame
  zoomRef: null,
  hintShownAt: 0, interactions: 0,
};
let time = 0;
const timer = new THREE.Timer();

let statusKey = 'st.starting';
function setStatus(mode, key) {
  ui.status.dataset.mode = mode;
  statusKey = key;
  ui.statusText.textContent = tr(key);
}
applyLang();
onLang(() => {
  ui.statusText.textContent = tr(statusKey);
  if (card.open && app.current) card.refresh(app.current);
});

/* ═════════════════════════ picking ═════════════════════════ */
const ray = new THREE.Raycaster();
const vA = new THREE.Vector3(), vB = new THREE.Vector3();
function screenOf(item) {
  item.worldCenter(vA);
  const dist = camera.position.distanceTo(vA);
  vB.copy(vA).project(camera);
  if (vB.z > 1) return null;
  const s = item.obj.getWorldScale(new THREE.Vector3()).x;
  const projR = ((item.extent * s) / dist) * (innerHeight / 2) / Math.tan((camera.fov * Math.PI) / 360);
  return { x: (vB.x * 0.5 + 0.5) * innerWidth, y: (-vB.y * 0.5 + 0.5) * innerHeight, r: projR, dist, world: vA.clone() };
}
function occluded(item, sc) {
  if (!item.onTree) return false;
  ray.set(camera.position, vB.copy(sc.world).sub(camera.position).normalize());
  ray.far = sc.dist - item.extent * 0.9;
  return ray.intersectObject(tree.occluder, false).length > 0;
}
function pickAt(sx, sy) {
  let best = null, bestScore = 1;
  for (const it of inter.list) {
    if (it.busy) continue;
    const sc = screenOf(it);
    if (!sc) continue;
    const radius = Math.max(sc.r * 1.4, 34) * (it === app.hovered ? 1.4 : 1);
    const d = Math.hypot(sc.x - sx, sc.y - sy);
    if (d > radius) continue;
    if (occluded(it, sc)) continue;
    const score = d / radius;
    if (score < bestScore) { bestScore = score; best = it; best._sc = sc; }
  }
  return best;
}
function visibleItems() {
  return inter.list.filter((it) => {
    if (it.busy) return false;
    const sc = screenOf(it);
    if (!sc || occluded(it, sc)) return false;
    it._sc = sc;
    return sc.x > innerWidth * 0.18 && sc.x < innerWidth * 0.82 && sc.y > innerHeight * 0.12 && sc.y < innerHeight * 0.92;
  });
}

function setHovered(item) {
  if (app.hovered === item) return;
  if (app.hovered) app.hovered.hoverTarget = 0;
  app.hovered = item;
  app.dwell = 0;
  if (item) item.hoverTarget = 1;
  document.body.classList.toggle('hovering', !!item && app.pointer.source === 'mouse');
}

/* ═════════════════════════ actions ═════════════════════════ */
function select(item) {
  if (app.state !== 'explore' || !item || item.busy || time < app.cooldownUntil) return;
  app.state = 'reveal';
  app.current = item;
  app.savedZoom = app.zoomTarget;
  app.interactions++;
  setHovered(null);
  cursor.dwell = 0;
  cursor.showLabel('', null);
  showHint(false);
  inter.reveal(item, camera, () => openCard(item));
}
function openCard(item) {
  app.state = 'card';
  card.show(item);
  inter.settle(item);
  app.focusTarget = 1;
}
function closeCard(dir) {
  if (app.state !== 'card') return;
  app.state = 'closing';
  card.hide(dir);
  card.setCloseHot(false);
  app.focusTarget = 0;
  app.zoomTarget = app.savedZoom;
  const item = app.current;
  setTimeout(() => {
    inter.giveBack(item, camera, () => {
      app.state = 'explore';
      app.cooldownUntil = time + 0.6;
      app.current = null;
    });
  }, 250);
}
card.onClose = () => closeCard();

function wakeStar() {
  if (app.state !== 'explore' && app.state !== 'finale') return;
  star.activate();
  const p = star.group.position;
  fx.burst.emit(p, 260, { speed: 4.2, life: 2.6, size: 2.0, drag: 1.1, gravity: -0.35, intensity: 1.3, radius: 0.3 });
  fx.burst.emit(p, 120, { speed: 1.0, life: 3.5, size: 2.6, radius: 0.7, gravity: -0.12, intensity: 1.1 });
  gsap.fromTo(U.uStarI, { value: 2.6 }, { value: 1, duration: 2.4, ease: 'power2.out' });
  for (let i = 0; i < 4; i++) setTimeout(() => fx.shooting.spawn(camera), 250 + i * 380);
  app.interactions++;
}

/* ═════════════════════════ opening sequence ═════════════════════════ */
function intro() {
  app.state = 'intro';
  U.uReveal.value = -1.5;
  U.uGather.value = 0;
  U.uLightsOn.value = 0;
  U.uStarI.value = 0;
  star.state.ignite = 0;
  post.cinema.uniforms.uExposure.value = 0;
  app.zoom = app.zoomTarget = 27;
  app.elev = app.elevTarget = -0.12;
  const tl = gsap.timeline();
  tl.to(post.cinema.uniforms.uExposure, { value: 1, duration: 3, ease: 'power1.inOut' }, 0.2)
    .to(U.uGather, { value: 1, duration: 6, ease: 'power2.inOut' }, 0.4)
    .to(app, { zoomTarget: 20.5, elevTarget: 0.06, duration: 9, ease: 'power2.inOut' }, 0)
    .to(U.uReveal, { value: 10.4, duration: 4.8, ease: 'power1.inOut' }, 2.0)
    .to(U.uLightsOn, { value: 1, duration: 3.2, ease: 'power1.in' }, 2.4)
    .add(() => {
      // light gathers at the summit
      fx.burst.emit(star.group.position, 320, { speed: -2.2, radius: 2.6, life: 1.3, size: 2.0, drag: 0, gravity: 0, intensity: 1.5 });
    }, 6.0)
    .add(() => {
      star.activate();
      fx.burst.emit(star.group.position, 340, { speed: 4.5, life: 2.8, size: 2.0, drag: 1.2, gravity: -0.3, intensity: 1.4, radius: 0.3 });
    }, 7.25)
    .to(star.state, { ignite: 1, duration: 0.5, ease: 'expo.out' }, 7.25)
    .to(U.uStarI, { value: 1, duration: 1.2, ease: 'power2.out' }, 7.25)
    .fromTo(post.bloom, { strength: 1.4 }, { strength: 0.7, duration: 2.2, ease: 'power2.out' }, 7.25)
    .add(() => { U.uReveal.value = 99; }, 7.4)
    .add(() => ui.title.animate([{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 2400, fill: 'forwards', easing: 'cubic-bezier(.2,.7,.1,1)' }), 7.6)
    .add(() => { app.state = 'explore'; app.lastInput = time; }, 8.6)
    .add(() => ui.title.animate([{ opacity: 1 }, { opacity: 0, filter: 'blur(4px)' }], { duration: 2200, fill: 'forwards' }), 11.4)
    .add(() => { showHint(true); ui.status.classList.add('show'); }, 11.8);
  return tl;
}

/* ═════════════════════════ finale ═════════════════════════ */
let finaleTl = null;
function finale() {
  if (app.state !== 'explore') return;
  app.state = 'finale';
  app.interactions++;
  showHint(false);
  const savedZoom = app.zoomTarget;
  const tl = gsap.timeline({
    onComplete: () => { app.state = 'explore'; app.lastInput = time; finaleTl = null; },
  });
  finaleTl = tl;
  tl.to(app, { zoomTarget: 22.5, elevTarget: 0.1, duration: 3, ease: 'power2.inOut' }, 0)
    .to(app, { omega: 0.55, duration: 2.5, ease: 'power1.inOut' }, 0)
    .to(U.uFinale, { value: 1, duration: 3, ease: 'power1.inOut' }, 0.3)
    .to(post.bloom, { strength: 0.85, duration: 3 }, 0.3)
    .to(U.uGlitter, { value: 1, duration: 3 }, 1.5);
  // three waves of golden light climb the tree; ornaments glow as each passes
  for (let k = 0; k < 3; k++) {
    const t0 = 0.8 + k * 3.4;
    tl.fromTo(U.uWaveY, { value: -1 }, { value: 12.5, duration: 3.2, ease: 'power1.inOut' }, t0)
      .to(U.uWaveI, { value: 1.0, duration: 0.6 }, t0)
      .to(U.uWaveI, { value: 0, duration: 0.6 }, t0 + 2.7);
    const sorted = deco.hangers.slice().sort((a, b) => a.H.y - b.H.y);
    sorted.forEach((h, i) => {
      if (i % 3 !== k % 3) return;
      const at = t0 + clamp((h.H.y + 1) / 13.5, 0, 1) * 3.2;
      tl.add(() => {
        const w = treeRoot.localToWorld(h.H.clone());
        w.y -= h.len + h.size;
        fx.burst.emit(w, 4, { speed: 0.7, life: 1.2, size: 1.5, intensity: 1.1, gravity: 0.2, radius: 0.1 });
      }, at);
    });
    tl.add(() => star.activate(), t0 + 3.1);
  }
  // starfall: a shower of shooting stars
  for (let i = 0; i < 46; i++) tl.add(() => fx.shooting.spawn(camera, { near: Math.random() < 0.3 }), 1.2 + i * 0.2 + Math.random() * 0.15);
  // golden fireworks of dust around the crown
  for (let i = 0; i < 8; i++) {
    tl.add(() => {
      const a = Math.random() * TAU, y = lerp(3, 11, Math.random()), r = lerp(4, 7, Math.random());
      fx.burst.emit(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r - 3), 90, {
        speed: 3.6, life: 2.4, size: 1.5, drag: 1.4, gravity: -0.4, intensity: 0.32, radius: 0.35,
        colors: Math.random() < 0.3 ? ['#ffd6f0', '#fff', '#d9c8ff'] : ['#ffd28a', '#fff1d0', '#ffb35c'],
      });
    }, 2.5 + i * 0.95);
  }
  if (!FILM) tl.add(() => ui.greeting.animate([{ opacity: 0, transform: 'translateY(14px)', filter: 'blur(8px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }], { duration: 2200, fill: 'forwards', easing: 'cubic-bezier(.2,.7,.1,1)' }), 5.5)
    .add(() => ui.greeting.animate([{ opacity: 1 }, { opacity: 0, filter: 'blur(6px)' }], { duration: 2200, fill: 'forwards' }), 11.6)
    .to(U.uFinale, { value: 0, duration: 3.5, ease: 'power1.inOut' }, 12)
    .to(U.uGlitter, { value: 0, duration: 3 }, 12)
    .to(post.bloom, { strength: 0.7, duration: 3 }, 12)
    .to(app, { zoomTarget: savedZoom, elevTarget: 0.05, duration: 3.5, ease: 'power2.inOut' }, 12);
}

/* ═════════════════════════ hints ═════════════════════════ */
function showHint(v) {
  ui.hint.classList.toggle('show', v);
  if (v) app.hintShownAt = time;
}
function highlightHint(k) {
  ui.hint.querySelectorAll('.hint__item').forEach((el) => el.classList.toggle('active', el.dataset.k === k));
}

/* ═════════════════════════ hand gestures ═════════════════════════ */
const recog = new GestureRecognizer();
let lastCursorEvent = -9;
let activeHint = '';
recog
  .on('presence', ({ count }) => {
    app.handsVisible = count;
    if (count) { app.lastHandSeen = time; noteInput('hand'); }
    if (app.handMode === 'ready') setStatus(count ? 'hand' : 'nohand', count ? (count > 1 ? 'st.two' : 'st.hand') : 'st.show');
  })
  .on('cursor', ({ x, y, pinch }) => {
    app.pointer = { source: 'hand', x: x * innerWidth, y: y * innerHeight, seen: time };
    lastCursorEvent = time;
    cursor.ghost = false;
    cursor.set(x, y);
    cursor.palm = false;
    cursor.pinch = pinch ? 1 : 0;
    noteInput('hand');
    activeHint = app.hovered ? 'select' : 'point';
  })
  .on('rotate', ({ vx }) => {
    if (app.state !== 'explore') return;
    app.steer = true;
    const target = clamp(vx * 2.3, -3.6, 3.6);
    app.omega = damp(app.omega, target, 9, 1 / 30);
    activeHint = 'rotate';
    noteInput('hand');
  })
  .on('brake', () => {
    if (app.state === 'explore') { app.omega *= 0.82; app.steer = true; }
  })
  .on('pinchstart', ({ x, y }) => {
    const h = recog.hands.find((hh) => hh.pinch);
    if (h && h.cand === 'fist') return;
    if (app.state === 'explore') {
      const it = pickAt(x * innerWidth, y * innerHeight) || app.hovered;
      if (it) select(it);
    } else if (app.state === 'card' && overClose(x * innerWidth, y * innerHeight)) closeCard();
  })
  .on('fist', () => {
    if (app.state === 'card') closeCard();
  })
  .on('swipe', ({ dir }) => {
    if (app.state === 'card') closeCard(dir > 0 ? 'right' : 'left');
  })
  .on('flickup', () => { if (app.state === 'explore') wakeStar(); })
  .on('zoom', ({ ratio }) => {
    if (app.state !== 'explore') return;
    if (app.zoomRef === null) app.zoomRef = app.zoomTarget;
    app.zoomTarget = clamp(app.zoomRef / Math.pow(ratio, 1.35), 8.5, 25);
    noteInput('hand');
  })
  .on('zoomend', () => { app.zoomRef = null; })
  .on('raise', ({ progress }) => {
    const show = progress > 0.02 && app.state === 'explore';
    ui.hold.classList.toggle('show', show);
    ui.holdCircle.style.strokeDashoffset = String(276.5 * (1 - progress));
  })
  .on('finale', () => { ui.hold.classList.remove('show'); finale(); });

function overClose(x, y) {
  const r = card.closeRect();
  return x > r.left - 30 && x < r.right + 30 && y > r.top - 30 && y < r.bottom + 30;
}

const tracker = new HandTracker(ui.video, (res, t) => {
  recog.process(res, t);
  if (ui.preview.classList.contains('show')) drawPreview(res);
});
async function startCamera() {
  app.handMode = 'loading';
  setStatus('loading', 'st.starting');
  try {
    await tracker.start((s) => setStatus('loading', s));
    app.handMode = 'ready';
    setStatus('nohand', 'st.show');
  } catch (e) {
    console.warn('[starfall] hand tracking unavailable:', e);
    app.handMode = 'error';
    setStatus('demo', e?.name === 'NotAllowedError' ? 'st.declined' : 'st.nocam');
  }
}

function drawPreview(res) {
  const c = ui.overlay, g = c.getContext('2d');
  c.width = c.clientWidth * 2; c.height = c.clientHeight * 2;
  g.clearRect(0, 0, c.width, c.height);
  const conn = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  (res.landmarks || []).forEach((lm, i) => {
    g.strokeStyle = 'rgba(255, 214, 150, .85)'; g.lineWidth = 2;
    conn.forEach(([a, b]) => { g.beginPath(); g.moveTo(lm[a].x * c.width, lm[a].y * c.height); g.lineTo(lm[b].x * c.width, lm[b].y * c.height); g.stroke(); });
    g.fillStyle = '#fff3d6';
    lm.forEach((p) => { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, 3, 0, TAU); g.fill(); });
    const h = recog.hands[i];
    if (h) { g.save(); g.scale(-1, 1); g.font = '600 22px Jost, sans-serif'; g.fillText(`${h.pose}${h.pinch ? ' · pinch' : ''}`, -lm[0].x * c.width - 40, lm[0].y * c.height + 30); g.restore(); }
  });
}

/* ═════════════════════════ mouse & touch ═════════════════════════ */
const pointers = new Map();
let drag = null;
let pinchRef = null;
function noteInput(src) {
  app.lastInput = time;
  if (demo.active && src !== 'demo') stopDemo();
}
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  noteInput('mouse');
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), t: performance.now(), moved: 0 };
  else if (pointers.size === 2) { drag = null; const [a, b] = [...pointers.values()]; pinchRef = { d: Math.hypot(a.x - b.x, a.y - b.y), z: app.zoomTarget }; }
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (e.pointerType === 'mouse' || pointers.size) {
    app.pointer = { source: 'mouse', x: e.clientX, y: e.clientY, seen: time };
    cursor.hide();
    noteInput('mouse');
  }
  showControls();
  if (pinchRef && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    app.zoomTarget = clamp(pinchRef.z * (pinchRef.d / Math.max(20, Math.hypot(a.x - b.x, a.y - b.y))), 8.5, 25);
    return;
  }
  if (drag && app.state === 'explore') {
    const now = performance.now();
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const dtm = Math.max(1, now - drag.t) / 1000;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    const k = 5.2 / innerWidth;
    app.angle += dx * k;
    app.omega = lerp(app.omega, (dx * k) / dtm, 0.35);
    app.elevTarget = clamp(app.elevTarget + dy * 0.0012, -0.08, 0.32);
    app.steer = true;
    drag.x = e.clientX; drag.y = e.clientY; drag.t = now;
  }
});
const endPointer = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchRef = null;
  if (drag && pointers.size === 0) {
    const quick = performance.now() - drag.t0 < 450 && drag.moved < 8;
    if (performance.now() - drag.t > 90) app.omega *= 0.3; // held still before release: no fling
    if (quick) {
      if (app.state === 'explore') {
        const it = pickAt(e.clientX, e.clientY);
        if (it) select(it);
        else if (nearStar(e.clientX, e.clientY)) wakeStar();
      }
    }
    drag = null;
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { if (app.pointer.source === 'mouse') app.pointer.source = 'none'; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  noteInput('mouse');
  if (app.state !== 'explore') return;
  app.zoomTarget = clamp(app.zoomTarget * Math.exp(e.deltaY * 0.0012), 8.5, 25);
}, { passive: false });
canvas.addEventListener('dblclick', (e) => { if (nearStar(e.clientX, e.clientY)) wakeStar(); });
function nearStar(x, y) {
  const p = star.group.position.clone().project(camera);
  const sx = (p.x * 0.5 + 0.5) * innerWidth, sy = (-p.y * 0.5 + 0.5) * innerHeight;
  return Math.hypot(sx - x, sy - y) < 70;
}

addEventListener('keydown', (e) => {
  noteInput('key');
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (ui.guide.classList.contains('show')) toggleGuide(false); else closeCard(); }
  else if (k === 'f') finale();
  else if (k === 's') wakeStar();
  else if (k === 'h') toggleGuide();
  else if (k === 'v') togglePreview();
  else if (k === 'd') startDemo();
  else if (k === 'enter') toggleFullscreen();
  else if (k === 'l') toggleLang();
  else if (k === 'arrowleft' && app.state === 'explore') app.omega -= 0.9;
  else if (k === 'arrowright' && app.state === 'explore') app.omega += 0.9;
});

let controlsTimer = 0;
function showControls() {
  ui.controls.classList.add('show');
  document.body.classList.remove('mouse-hidden');
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(() => {
    ui.controls.classList.remove('show');
    if (app.handMode === 'ready') document.body.classList.add('mouse-hidden');
  }, 2800);
}
ui.controls.addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'fullscreen') toggleFullscreen();
  if (act === 'camera') togglePreview();
  if (act === 'finale') finale();
  if (act === 'help') toggleGuide();
  if (act === 'lang') toggleLang();
});
ui.guide.addEventListener('click', () => toggleGuide(false));
function toggleGuide(v) { ui.guide.classList.toggle('show', v); }
function togglePreview() {
  ui.preview.classList.toggle('show');
  if (app.handMode === 'off' || app.handMode === 'error') startCamera();
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

/* ═════════════════════════ demonstration mode ═════════════════════════ */
const demo = { active: false, step: 'spin', t: 0, from: null, to: null, item: null, cycle: 0, recent: [] };
function startDemo() {
  if (demo.active || app.state === 'intro') return;
  demo.active = true; demo.step = 'spin'; demo.t = 0;
  cursor.ghost = true;
  setStatus(app.handMode === 'ready' ? 'nohand' : 'demo', 'st.demo');
}
function stopDemo() {
  demo.active = false;
  cursor.ghost = false;
  cursor.hide();
  cursor.dwell = 0;
  if (app.handMode === 'ready') setStatus(app.handsVisible ? 'hand' : 'nohand', app.handsVisible ? 'st.hand' : 'st.show');
  else if (app.handMode === 'error') setStatus('demo', 'st.quiet');
}
function updateDemo(dt) {
  if (!demo.active) {
    const idle = time - app.lastInput;
    const noHands = time - app.lastHandSeen > 45;
    const threshold = app.handMode === 'ready' ? 60 : 12;
    if (app.state === 'explore' && idle > threshold && noHands) startDemo();
    return;
  }
  demo.t += dt;
  const ease = (x) => x * x * (3 - 2 * x);
  switch (demo.step) {
    case 'spin':
      if (app.state === 'explore') app.omega = damp(app.omega, demo.t < 2.6 ? 0.9 : 0.0, 2, dt);
      if (demo.t > 4.2) {
        demo.cycle++;
        if (demo.cycle % 5 === 0) { finale(); demo.step = 'wait-finale'; demo.t = 0; break; }
        if (demo.cycle % 3 === 0) wakeStar();
        const vis = visibleItems().filter((i) => !demo.recent.includes(i.id));
        const pool = vis.length ? vis : visibleItems();
        if (!pool.length) { demo.t = 0; break; }
        demo.item = pool[Math.floor(Math.random() * pool.length)];
        demo.recent.push(demo.item.id); if (demo.recent.length > 5) demo.recent.shift();
        demo.from = { x: app.pointer.source === 'demo' ? app.pointer.x : innerWidth * 0.62, y: app.pointer.source === 'demo' ? app.pointer.y : innerHeight * 0.75 };
        demo.step = 'seek'; demo.t = 0;
      }
      break;
    case 'seek': {
      const sc = screenOf(demo.item);
      if (!sc) { demo.step = 'spin'; demo.t = 0; break; }
      const k = ease(clamp(demo.t / 1.5));
      const x = lerp(demo.from.x, sc.x, k) + Math.sin(demo.t * 3) * 8 * (1 - k);
      const y = lerp(demo.from.y, sc.y, k) + Math.cos(demo.t * 2.3) * 6 * (1 - k);
      app.pointer = { source: 'demo', x, y, seen: time };
      cursor.set(x / innerWidth, y / innerHeight);
      if (demo.t > 1.6) { demo.step = 'dwell'; demo.t = 0; }
      break;
    }
    case 'dwell': {
      const sc = screenOf(demo.item);
      if (sc) { app.pointer = { source: 'demo', x: sc.x, y: sc.y, seen: time }; cursor.set(sc.x / innerWidth, sc.y / innerHeight); }
      if (app.state !== 'explore') { demo.step = 'read'; demo.t = 0; cursor.hide(); }
      break;
    }
    case 'read':
      if (app.state === 'card' && demo.t > 9) { closeCard(); demo.step = 'return'; demo.t = 0; }
      break;
    case 'return':
    case 'wait-finale':
      if (app.state === 'explore' && demo.t > 3) { demo.step = 'spin'; demo.t = 0; }
      break;
  }
}

/* ═════════════════════════ per-frame ═════════════════════════ */
function updateInteraction(dt) {
  // hand cursor disappears when no pointing hand
  if (app.pointer.source === 'hand' && time - lastCursorEvent > 0.18) {
    cursor.hide();
    app.pointer.source = 'none';
  }
  // show the open palm as a soft ring so people see where their hand is
  const openHand = recog.hands.find((h) => h.pose === 'open');
  if (openHand && app.pointer.source !== 'hand' && !demo.active) {
    cursor.palm = true;
    cursor.set(clamp((openHand.palm.x - 0.14) / 0.72), clamp((openHand.palm.y - 0.1) / 0.62));
    if (!app.steer) activeHint = 'rotate';
  } else if (cursor.palm && app.pointer.source !== 'hand') { cursor.palm = false; cursor.hide(); }

  const P = app.pointer;
  const live = P.source === 'mouse' || (P.source !== 'none' && time - P.seen < 0.4);
  if (app.state === 'explore' && live) {
    const it = pickAt(P.x, P.y);
    setHovered(it);
    if (it && P.source !== 'mouse') {
      // dwell-to-select for hands and the demo ghost
      const pointing = P.source === 'demo' || recog.hands.some((h) => h.pose === 'point');
      app.dwell = pointing ? app.dwell + dt / (P.source === 'demo' ? 1.3 : 1.5) : Math.max(0, app.dwell - dt);
      if (app.dwell >= 1) select(it);
    } else app.dwell = 0;
    if (it && it._sc) {
      const right = it._sc.x < innerWidth * 0.66;
      cursor.showLabel(cardText(it.def).kicker, { x: it._sc.x + (right ? 1 : -1) * (it._sc.r + 30), y: it._sc.y, align: right ? 'left' : 'right' });
    } else cursor.showLabel('', null);
  } else if (app.state === 'explore') {
    setHovered(null);
    cursor.showLabel('', null);
  }
  if (app.state === 'card' && P.source === 'hand' && live) {
    const hot = overClose(P.x, P.y);
    card.setCloseHot(hot);
    app.dwell = hot ? app.dwell + dt / 1.2 : 0;
    if (app.dwell >= 1) { app.dwell = 0; closeCard(); }
  }
  cursor.dwell = app.dwell;
  cursor.hoverTarget = app.hovered ? 1 : 0;

  // a delicate ring of motes around the hovered ornament
  if (app.hovered && Math.random() < dt * 30) {
    const it = app.hovered;
    const c = it.worldCenter(new THREE.Vector3());
    const a = Math.random() * TAU;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    const r = it.extent * 1.5;
    const p = c.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    const tdir = right.clone().multiplyScalar(-Math.sin(a)).addScaledVector(up, Math.cos(a));
    fx.burst.emit(p, 1, { speed: 0.5, dir: tdir, spread: 0.05, life: 0.9, size: 1.3, gravity: 0, drag: 0.5, intensity: 2, colors: [it.def.look.glow ?? '#ffd08a', '#fff2d6'] });
  }

  // hints
  if (app.state === 'explore') {
    const idle = time - app.lastInput;
    if (!ui.hint.classList.contains('show') && (idle > 25 || (app.interactions < 2 && time - app.hintShownAt > 30))) showHint(true);
    if (ui.hint.classList.contains('show') && app.interactions >= 2 && time - app.hintShownAt > 14) showHint(false);
  }
  highlightHint(activeHint);
  activeHint = '';
}

function updateTree(dt) {
  if (app.state === 'reveal' || app.state === 'card' || app.state === 'closing') {
    app.omega = damp(app.omega, 0, 5, dt);
  } else if (app.state === 'finale') {
    // the finale timeline drives omega
  } else if (!app.steer) {
    // inertia with gentle friction, and a whisper of drift when nobody is near
    const idle = time - app.lastInput;
    const drift = idle > 8 && !demo.active ? 0.06 : 0;
    app.omega = damp(app.omega, drift, idle > 8 ? 0.4 : 0.55, dt);
  }
  app.steer = false;
  app.angle += app.omega * dt;
  treeRoot.rotation.y = app.angle;
  const a = (app.omega - app.prevOmega) / Math.max(dt, 1e-3);
  app.alpha = lerp(app.alpha, a, 0.3);
  app.prevOmega = app.omega;
  U.uSpinVel.value = app.omega;
  U.uSpin.value = app.angle;
}

const camTarget = new THREE.Vector3();
function updateCamera(dt) {
  app.zoom = damp(app.zoom, app.zoomTarget, 3.2, dt);
  app.elev = damp(app.elev, app.elevTarget, 2.5, dt);
  const close = clamp((20.5 - app.zoom) / 11.5);
  // when close, let the pointer guide where we look up and down the tree
  const P = app.pointer;
  const py = P.source !== 'none' && app.state === 'explore' ? P.y / innerHeight : 0.5;
  const px = P.source !== 'none' && app.state === 'explore' ? P.x / innerWidth : 0.5;
  const lookY = 4.55 + close * (0.5 - py) * 7;
  camTarget.y = damp(camTarget.y || 4.55, lookY, 2, dt);
  const breathe = Math.sin(time * 0.17) * 0.12;
  const sway = (px - 0.5) * 0.06 * (1 - close * 0.5) + Math.sin(time * 0.11) * 0.015;
  const d = app.zoom;
  camera.position.set(Math.sin(sway) * d * Math.cos(app.elev), camTarget.y + 0.2 + d * Math.sin(app.elev) + breathe, Math.cos(sway) * d * Math.cos(app.elev));
  camera.lookAt(0, camTarget.y, 0);
  U.uFocusDist.value = camera.position.length() - 1.0;
}

// performance governor: lower resolution if the frame rate sags
const perf = { acc: 0, n: 0, t: 0, fps: 60 };
function governor(dt) {
  perf.acc += dt; perf.n++;
  if (perf.acc > 2) {
    perf.fps = perf.n / perf.acc;
    perf.acc = 0; perf.n = 0;
    const visible = !document.hidden && perf.fps > 12;
    perf.low = visible && perf.fps < 40 ? (perf.low || 0) + 1 : 0;
    perf.high = visible && perf.fps > 57 ? (perf.high || 0) + 1 : 0;
    const maxDpr = Math.min(devicePixelRatio, QUALITY.dpr);
    if (app.state !== 'intro' && perf.low >= 2 && dpr > 0.85) {
      perf.low = 0;
      dpr = Math.max(0.85, dpr - 0.15);
      applySize();
      console.info('[starfall] lowering resolution →', dpr.toFixed(2));
    } else if (perf.high >= 4 && dpr < maxDpr - 0.01) {
      perf.high = 0;
      dpr = Math.min(maxDpr, dpr + 0.1);
      applySize();
      console.info('[starfall] raising resolution →', dpr.toFixed(2));
    }
  }
}

function applySize() {
  renderer.setPixelRatio(dpr);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  // keep the whole tree in frame on narrow (portrait) screens
  camera.fov = camera.aspect < 0.8 ? 56 : camera.aspect < 1.5 ? 45 : 40;
  camera.updateProjectionMatrix();
  post.setSize(innerWidth, innerHeight, dpr);
  U.uPixel.value = (innerHeight * dpr) / 1000;
}
addEventListener('resize', applySize);
applySize();

function simulate(dt, { filmCamera = false } = {}) {
  time += dt;
  U.uTime.value = time;
  if (!FILM) updateDemo(dt);
  updateInteraction(dt);
  updateTree(dt);
  if (!filmCamera) updateCamera(dt);
  deco.update(dt, time, app.omega, app.alpha, U.uReveal.value);
  inter.update(dt, time);
  star.update(dt, time, camera);
  env.update(dt, time);
  fx.shooting.update(dt, camera, app.state === 'card' ? 0.4 : 1);
  fx.burst.update(dt);
  app.focus = damp(app.focus, app.focusTarget, app.focusTarget ? 2.2 : 3.5, dt);
  post.cinema.uniforms.uFocus.value = app.focus;
  U.uDim.value = app.focus;
  post.render(dt);
  cursor.draw(dt, time);
}
function frame() {
  timer.update();
  const raw = timer.getDelta();
  simulate(Math.min(raw, 1 / 20));
  governor(raw);
  requestAnimationFrame(frame);
}

/* ═════════════════════════ boot ═════════════════════════ */
// warm up shader programs before the opening so nothing hitches mid-sequence
renderer.compile(scene, camera);
if (FILM) {
  document.body.classList.add('film');
  app.state = 'explore';
  app.lastInput = 1e9;
} else {
  if (SKIP_INTRO) {
    app.state = 'explore';
    ui.status.classList.add('show');
    showHint(true);
  } else intro();
  requestAnimationFrame(frame);
  if (!new URLSearchParams(location.search).has('nocam')) startCamera();
  else { app.handMode = 'error'; setStatus('demo', 'st.off'); }
  showControls();
}

/* ═════════════════════════ test & debug API ═════════════════════════ */
const sim = {
  /** Feed one synthetic frame: hands = [{pose, x, y}] (screen coords 0..1). */
  feed(hands, t = performance.now()) {
    recog.process(synthResult(hands.map((h) => synthHand(h.pose, h.x, h.y))), t);
  },
  /** Play a sequence in real time: [{hands:[...], ms}], interpolating positions. */
  async play(seq, frameMs = 33) {
    let prev = null;
    for (const step of seq) {
      const frames = Math.max(1, Math.round((step.ms ?? 300) / frameMs));
      for (let f = 1; f <= frames; f++) {
        const k = f / frames;
        const hands = step.hands.map((h, i) => {
          const p = prev?.hands?.[i];
          return p && step.lerp !== false ? { pose: h.pose, x: lerp(p.x, h.x, k), y: lerp(p.y, h.y, k) } : h;
        });
        sim.feed(hands);
        await new Promise((r) => setTimeout(r, frameMs));
      }
      prev = step;
    }
    sim.feed([]);
  },
};
window.starfall = {
  app, U, recog, sim, inter, deco, tree, star, post, camera, renderer, perf, fx, gsap,
  select: (id) => select(inter.list.find((i) => i.id === id)),
  close: () => closeCard(),
  finale, wakeStar, startDemo, stopDemo,
  screenOf: (id) => screenOf(inter.list.find((i) => i.id === id)),
  visible: () => visibleItems().map((i) => i.id),
  setAngle: (a) => { app.angle = a; app.omega = 0; },
};
if (FILM) {
  import('./film/director.js').then(({ createDirector }) => {
    window.film = createDirector({
      app, U, recog, inter, deco, tree, treeRoot, star, post, camera, renderer, fx, gsap, card, cursor, scene,
      simulate, select, closeCard, finale, wakeStar, screenOf, pickAt, applySize,
    });
  });
}
if (DEBUG) console.info('[starfall] debug API on window.starfall');
