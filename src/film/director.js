import * as THREE from 'three';
import { advanceTo } from './vtime.js';
import { handLandmarks, aimIndex, blendParams, POSES } from './hand.js';
import { GesturePanel } from './panel.js';
import LINES from '../../film/lines.json';
import './film.css';

/*
 * STARFALL — the film.
 * A deterministic, frame-by-frame director. Every frame:
 *   1. advance the virtual clock (timers, GSAP)
 *   2. place the camera, steer the tree, feed the scripted hand(s) to the REAL
 *      gesture recogniser — so every interaction on screen is caused by the gesture shown
 *   3. simulate + render the scene
 *   4. draw the gesture panel, subtitles, title lockups, card choreography
 */
export const FPS = 60;
export const DURATION = 44.1;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const smoother = (t) => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeIn = (t) => Math.pow(clamp(t), 2.2);
const win = (t, a, b, fi = 0.3, fo = 0.3) => smooth((t - a) / fi) * (1 - smooth((t - (b - fo)) / fo));

/* ───────────── camera keys: [t, az, r, h, tx, ty, tz, fov, aperture] ───────────── */
const CAM = [
  [0.0, 0.30, 8.0, 9.0, null, null, null, 46, 0],
  [0.5, 0.30, 7.8, 9.2, null, null, null, 46, 0],
  [1.55, 0.22, 6.4, 10.4, 0, 10.35, 0, 42, 0],
  [1.9, 0.2, 7.6, 9.8, 0, 9.6, 0, 42, 0],
  [2.7, 0.12, 13.8, 7.5, 0.2, 7.2, 0, 40, 0],
  [3.7, 0.02, 19.6, 6.0, 0.6, 5.3, 0, 38, 0],
  [5.6, -0.14, 20.2, 5.6, 0.9, 5.1, 0, 38, 0],
  [7.4, -0.3, 17.0, 5.3, 1.1, 5.0, 0, 38, 0.06],
  [9.0, -0.38, 14.0, 5.1, 1.2, 5.0, 0, 38, 0.12],
  [11.1, -0.45, 13.0, 5.4, 1.0, 5.25, 0, 38, 0.14],
  [15.3, -0.2, 12.4, 5.9, 0.8, 5.7, 0, 38, 0.12],
  [18.4, 0.04, 11.0, 6.1, 0.5, 5.9, 0, 38, 0.12],
  [21.0, 0.03, 10.7, 6.1, 0.5, 5.95, 0, 38, 0.12],
  [24.4, 0.02, 10.4, 6.0, 0.5, 5.9, 0, 38, 0.12],
  [25.8, 0.0, 11.8, 2.7, 0, 1.25, 4.6, 40, 0.1],
  [27.0, 0.0, 11.2, 2.45, 0, 1.05, 4.8, 40, 0.1],
  [32.4, -0.02, 10.7, 2.5, 0, 1.1, 4.8, 40, 0.1],
  [33.3, 0.0, 14.0, 4.2, 0.3, 4.8, 0, 40, 0.05],
  [35.0, 0.12, 16.0, 4.6, 0.3, 5.5, 0, 40, 0.03],
  [37.4, 0.48, 18.6, 4.0, 0.0, 6.0, 0, 42, 0.02],
  [39.8, 0.82, 20.6, 4.5, 0.0, 6.0, 0, 42, 0.02],
  [42.2, 1.0, 20.2, 5.0, 0.0, 5.8, 0, 41, 0.02],
  [44.1, 1.06, 19.6, 5.2, 0.0, 5.8, 0, 41, 0.02],
];
const OFF = [[0, 0], [38.0, 0], [41.0, 3.1], [44.1, 3.3]];
const MACRO = { az: -0.45, r: 3.55, h: 5.55, fov: 30, ap: 1.0 };

/** cardinal (Catmull–Rom-style) spline through timed keys, per channel */
function splineAt(keys, t, ch) {
  const n = keys.length;
  if (t <= keys[0][0]) return keys[0][ch];
  if (t >= keys[n - 1][0]) return keys[n - 1][ch];
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
  const t1 = k1[0], t2 = k2[0];
  const u = (t - t1) / (t2 - t1);
  const p1 = k1[ch], p2 = k2[ch];
  const m1 = i === 0 ? 0 : ((p2 - k0[ch]) / (t2 - k0[0])) * (t2 - t1);
  const m2 = i + 2 >= n ? 0 : ((k3[ch] - p1) / (k3[0] - t1)) * (t2 - t1);
  const u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
}

/* ───────────── hand tracks ───────────── */
// spec: { pose, x, y } (palm) | { pose, aim: itemId } | { pose, at: [sx, sy] } (index tip on screen point)
const P = (pose, extra = {}) => ({ pose, ...extra });
const TRACK_A = [
  [0.0, P('point', { x: 0.68, y: 0.36, roll: -0.25 })],
  [0.38, P('point', { x: 0.7, y: 0.33, roll: -0.3 })],
  [1.3, P('point', { x: 0.5, y: 0.78, roll: 0.05, pitch: -0.5 })],
  [1.7, P('point', { x: 0.5, y: 0.8, roll: 0.05, pitch: -0.5 })],
  [2.4, P('relax', { x: 0.53, y: 0.72 })],
  [6.3, P('relax', { x: 0.52, y: 0.62 })],
  [7.0, P('relax', { x: 0.33, y: 0.58 })],
  [7.3, P('open', { x: 0.33, y: 0.56 })],
  [7.6, P('open', { x: 0.32, y: 0.56 })],
  [8.1, P('open', { x: 0.68, y: 0.53, roll: -0.12 })],
  [8.95, P('open', { x: 0.34, y: 0.57 })],
  [9.1, P('open', { x: 0.33, y: 0.57 })],
  [9.6, P('open', { x: 0.69, y: 0.53, roll: -0.12 })],
  [10.5, P('open', { x: 0.55, y: 0.58 })],
  [10.9, P('relax', { x: 0.5, y: 0.62 })],
  [11.3, P('open', { x: 0.445, y: 0.58, roll: 0.15 })],
  [11.6, P('open', { x: 0.445, y: 0.58, roll: 0.15 })],
  [12.8, P('open', { x: 0.25, y: 0.56, roll: 0.3 })],
  [14.0, P('open', { x: 0.25, y: 0.56, roll: 0.3 })],
  [14.85, P('open', { x: 0.44, y: 0.58, roll: 0.15 })],
  [15.25, P('relax', { x: 0.5, y: 0.62 })],
  [15.7, P('point', { at: [0.66, 0.6] })],
  [16.45, P('point', { aim: 'decoy' })],
  [16.75, P('point', { aim: 'decoy' })],
  [17.45, P('point', { aim: 'cluster' })],
  [18.45, P('point', { aim: 'cluster' })],
  [18.62, P('pinch', { aim: 'cluster' })],
  [19.3, P('pinch', { aim: 'cluster' })],
  [19.9, P('relax', { x: 0.62, y: 0.7 })],
  [23.4, P('relax', { x: 0.56, y: 0.62 })],
  [23.7, P('fist', { x: 0.55, y: 0.6 })],
  [24.7, P('fist', { x: 0.55, y: 0.6 })],
  [25.1, P('relax', { x: 0.55, y: 0.66 })],
  [25.8, P('point', { at: [0.42, 0.52] })],
  [26.25, P('point', { aim: 'earthrise' })],
  [26.64, P('point', { aim: 'earthrise' })],
  [26.82, P('pinch', { aim: 'earthrise' })],
  [27.4, P('pinch', { aim: 'earthrise' })],
  [28.0, P('relax', { x: 0.6, y: 0.7 })],
  [31.45, P('open', { x: 0.62, y: 0.58 })],
  [31.95, P('open', { x: 0.66, y: 0.57 })],
  [32.22, P('open', { x: 0.22, y: 0.55, roll: 0.15 })],
  [32.65, P('relax', { x: 0.3, y: 0.66 })],
  [33.1, P('open', { x: 0.38, y: 0.66, roll: 0.1 })],
  [33.9, P('lift', { x: 0.37, y: 0.325, size: 1.85, roll: 0.12, pitch: -0.05 })],
  [36.0, P('lift', { x: 0.37, y: 0.32, size: 1.85, roll: 0.12, pitch: -0.05 })],
  [36.9, P('open', { x: 0.31, y: 0.33, size: 1.85, roll: 0.28 })],
  [38.4, P('open', { x: 0.33, y: 0.36, size: 1.9, roll: 0.24 })],
  [39.4, P('relax', { x: 0.42, y: 0.68 })],
  [44.1, P('relax', { x: 0.46, y: 0.7 })],
];
const TRACK_B = [ // the second (left) hand; null = not present
  [11.15, null],
  [11.3, P('open', { x: 0.555, y: 0.58, roll: -0.15 })],
  [11.6, P('open', { x: 0.555, y: 0.58, roll: -0.15 })],
  [12.8, P('open', { x: 0.75, y: 0.56, roll: -0.3 })],
  [14.0, P('open', { x: 0.75, y: 0.56, roll: -0.3 })],
  [14.85, P('open', { x: 0.556, y: 0.58, roll: -0.15 })],
  [15.05, null],
  [33.05, null],
  [33.1, P('open', { x: 0.62, y: 0.66, roll: -0.1 })],
  [33.9, P('lift', { x: 0.63, y: 0.325, size: 1.85, roll: -0.12, pitch: -0.05 })],
  [36.0, P('lift', { x: 0.63, y: 0.32, size: 1.85, roll: -0.12, pitch: -0.05 })],
  [36.9, P('open', { x: 0.69, y: 0.33, size: 1.85, roll: -0.28 })],
  [38.4, P('open', { x: 0.67, y: 0.36, size: 1.9, roll: -0.24 })],
  [39.35, null],
];

const LABELS = [
  [0, '指尖牵引', '摘下一颗星', 0, 'down', 8],
  [2.5, '手势就绪', '抬起手，开始探索', 0, null, 'palm'],
  [7.15, '左右挥手', '旋转圣诞树', 1, 'h', 'palm'],
  [11.1, '双手张合', '缩放视角', 2, 'spread', 'palm'],
  [15.2, '食指指向', '瞄准装饰物', 3, null, 8],
  [18.5, '双指捏合', '开启盲盒', 4, null, 8],
  [23.5, '握紧拳头', '关闭卡片', 5, null, 'palm'],
  [25.4, '食指指向', '瞄准礼物', 3, null, 8],
  [27.25, '双指捏合', '开启盲盒', 4, null, 8],
  [31.4, '挥手划走', '关闭卡片', 1, 'h', 'palm'],
  [32.95, '双手托举', '星河绽放', 6, 'up', 'palm'],
];

const SUB_AT = { n1: 3.65, n2: 7.9, n3: 12.15, n4: 15.65, n5: 20.2, n6: 27.0, n7: 35.3, n8: 41.3 };

export function createDirector(S) {
  const { app, U, recog, inter, star, post, camera, fx, gsap, card, scene, treeRoot } = S;
  gsap.ticker.remove(gsap.updateRoot);
  gsap.ticker.lagSmoothing(0);

  /* ── overlays ── */
  const el = (tag, id, html = '') => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; document.body.appendChild(e); return e; };
  const panelCanvas = el('canvas', 'gpanel');
  const panel = new GesturePanel(panelCanvas);
  const subs = el('div', 'subs', '<div class="zh"></div><div class="en"></div>');
  if (new URLSearchParams(location.search).has('nosubs')) subs.style.display = 'none';
  const ftitle = el('div', 'ftitle', '<div class="t1">星落</div><div class="t2">STARFALL</div><div class="rule"></div><div class="t3">指尖上的圣诞星河</div>');
  const fend = el('div', 'fend', '<div class="t1">星落</div><div class="t2">STARFALL</div><div class="rule"></div><div class="t3">在指尖，点亮整片星河</div><div class="t4">一棵可以用手势探索的圣诞树 · An interactive Christmas tree</div>');
  const ffade = el('div', 'ffade');
  const flash = el('div', 'fflash');

  /* ── falling star for the opening ── */
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,240,210,.85)'); gr.addColorStop(0.4, 'rgba(255,190,110,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    g.translate(128, 128);
    for (const rot of [0, Math.PI / 2]) {
      g.save(); g.rotate(rot);
      const lg = g.createLinearGradient(-128, 0, 128, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.9)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(-128, -1.5, 256, 3); g.restore();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color(2.2, 1.9, 1.5), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  comet.visible = false;
  comet.renderOrder = 40;
  scene.add(comet);
  const starTop = new THREE.Vector3(0, 10.5, 0);
  // start the star in front of the galaxy, as seen from the opening camera
  const cam0 = new THREE.Vector3(Math.sin(0.3) * 8, 9, Math.cos(0.3) * 8);
  const galaxyDir = new THREE.Vector3(52, 46, -150).sub(cam0).normalize();
  const S0 = cam0.clone().addScaledVector(galaxyDir, 34);
  const SC = new THREE.Vector3(S0.x * 0.35, 19, S0.z * 0.2);
  const cometAt = (k, out) => {
    const u = 1 - k;
    return out.set(u * u * S0.x + 2 * u * k * SC.x + k * k * starTop.x, u * u * S0.y + 2 * u * k * SC.y + k * k * starTop.y, u * u * S0.z + 2 * u * k * SC.z + k * k * starTop.z);
  };
  const T_FALL0 = 0.55, T_IMPACT = 1.55;

  /* ── state ── */
  const events = [];
  const log = (type, data = {}) => events.push({ t: +curT.toFixed(3), type, ...data });
  let curT = 0, lastState = app.state, raiseP = 0, lastHover = null, rotating = 0, shakeT = -9;
  let angleCap = {}, impactDone = false;
  recog.on('raise', ({ progress }) => { raiseP = progress; });
  recog.on('pinchstart', () => { if (app.state === 'explore') log('pinch'); });
  recog.on('fist', () => log('fist'));
  recog.on('swipe', ({ dir }) => log('swipe', { dir }));
  recog.on('zoom', () => {});
  recog.on('rotate', ({ vx }) => { if (rotating <= 0) log('whoosh', { v: +Math.abs(vx).toFixed(2) }); rotating = 0.25; });

  // opening state: everything dark
  U.uReveal.value = 99;
  U.uRevealTop.value = 12;
  U.uLightsOn.value = 0;
  U.uGather.value = 0;
  U.uStarI.value = 0;
  star.state.ignite = 0;
  app.angle = -0.75;

  /* ── tree angle choreography ── */
  const itemById = (id) => inter.list.find((i) => i.id === id);
  function clusterAngle(camAz) {
    const it = itemById('cluster');
    const aLocal = it.def.place.az;
    const phi = Math.PI / 2 - camAz - 0.32;
    return aLocal - phi; // θ = a_local − φ
  }
  function steer(t, dt) {
    if (app.state !== 'explore') return;
    let target = null;
    if (t < 7.3) target = -0.75 + 0.07 * t;
    else if (t >= 11.0 && t < 18.6) {
      const T = 6.2;
      if (angleCap.a == null) {
        angleCap.a = app.angle;
        angleCap.v = app.omega;
        let th = clusterAngle(0.04);
        const TAU = Math.PI * 2;
        const ahead = app.angle + Math.max(0.6, app.omega * T * 0.45);
        while (th < ahead) th += TAU;
        while (th > ahead + TAU) th -= TAU;
        angleCap.b = th;
      }
      const u = clamp((t - 11.0) / T), u2 = u * u, u3 = u2 * u;
      target = (2 * u3 - 3 * u2 + 1) * angleCap.a + (u3 - 2 * u2 + u) * angleCap.v * T + (-2 * u3 + 3 * u2) * angleCap.b;
    } else if (t >= 25.3 && t < 32.4) {
      if (angleCap.d == null) angleCap.d = { a: app.angle, t };
      const s = t - angleCap.d.t;
      target = angleCap.d.a + 0.06 * (s - (1 - Math.exp(-s)) );
    }
    if (target == null) return;
    const next = target;
    app.omega = (next - app.angle) / dt;
    app.angle = next - app.omega * dt;
    app.steer = true;
  }

  /* ── hands ── */
  function decoyId() {
    const vis = inter.list.filter((i) => i.onTree && i.id !== 'cluster' && !i.busy).map((i) => ({ i, s: S.screenOf(i) }))
      .filter(({ s }) => s && s.x > innerWidth * 0.25 && s.x < innerWidth * 0.7 && s.y > innerHeight * 0.2 && s.y < innerHeight * 0.85);
    vis.sort((a, b) => a.s.dist - b.s.dist);
    return vis[0]?.i.id ?? null;
  }
  let decoy = null;
  function resolve(spec, mirror) {
    if (!spec) return null;
    const base = { ...POSES[spec.pose], size: 2.05, roll: 0, yaw: 0, pitch: -0.2, ...spec, curl: POSES[spec.pose].curl.slice() };
    let at = spec.at;
    if (spec.aim) {
      const id = spec.aim === 'decoy' ? (decoy ||= decoyId()) : spec.aim;
      const s = id ? S.screenOf(itemById(id)) : null;
      at = s ? [s.x / innerWidth, s.y / innerHeight] : [0.6, 0.5];
    }
    let p = base;
    if (at) p = aimIndex(base, 0.14 + at[0] * 0.72, 0.1 + at[1] * 0.62);
    if (mirror) p.mirror = true;
    return p;
  }
  function handAt(track, t, mirror) {
    let i = 0;
    while (i < track.length - 1 && t >= track[i + 1][0]) i++;
    const [t0, s0] = track[i];
    if (i === track.length - 1 || t < t0) return s0 && t >= t0 ? resolve(s0, mirror) : null;
    const [t1, s1] = track[i + 1];
    if (!s0) return null;
    const a = resolve(s0, mirror);
    if (!s1) return a;
    const b = resolve(s1, mirror);
    const k = smooth((t - t0) / (t1 - t0));
    return blendParams(a, b, k);
  }
  const live = (p, t, seed) => p && ({ ...p, x: p.x + Math.sin(t * 1.7 + seed) * 0.003 + Math.sin(t * 3.1 + seed * 2) * 0.0015, y: p.y + Math.cos(t * 1.3 + seed) * 0.003 });
  function landmarksOf(p) {
    if (!p) return null;
    const L = handLandmarks(p);
    if (p.mirror) {
      // mirror the hand about its palm for a left hand
      const cx = (L.screen[0].x + L.screen[9].x) / 2;
      L.screen = L.screen.map((q) => ({ ...q, x: 2 * cx - q.x }));
      L.image = L.screen.map((q) => ({ x: 1 - q.x, y: q.y, z: q.z }));
      L.world = L.world.map((q) => ({ ...q, x: -q.x }));
    }
    return L;
  }

  /* ── camera ── */
  const tgt = new THREE.Vector3(), tmp = new THREE.Vector3();
  function placeCamera(t, dt) {
    let az = splineAt(CAM, t, 1), r = splineAt(CAM, t, 2), h = splineAt(CAM, t, 3);
    let fov = splineAt(CAM, t, 7), ap = splineAt(CAM, t, 8);
    // target: opening looks at the galaxy, then follows the falling star
    if (t < T_IMPACT + 0.01) {
      const camPos = new THREE.Vector3(Math.sin(az) * r, h, Math.cos(az) * r);
      const sky = camPos.clone().addScaledVector(galaxyDir, 60);
      const k = clamp((t - T_FALL0) / (T_IMPACT - T_FALL0));
      const follow = smooth((t - 0.45) / 0.55);
      cometAt(Math.pow(k, 1.7), tmp);
      tmp.lerp(starTop, 0.45);
      tgt.copy(sky).lerp(tmp, follow);
      if (t > T_IMPACT - 0.25) tgt.lerp(starTop, smooth((t - (T_IMPACT - 0.25)) / 0.25));
    } else {
      tgt.set(splineAt(CAM.slice(2), t, 4), splineAt(CAM.slice(2), t, 5), splineAt(CAM.slice(2), t, 6));
    }
    // zoom shot: two hands pull us in towards the crown
    const zw = win(t, 11.2, 15.4, 0.4, 0.8);
    if (zw > 0) {
      app.zoom = lerp(app.zoom, app.zoomTarget, 1 - Math.exp(-3.2 * dt));
      const z = smoother(clamp((20.5 - app.zoom) / 12)) * zw;
      const mAz = MACRO.az + Math.sin(t * 0.35) * 0.06;
      const R = 2.05;
      const mT = tmp.set(Math.sin(mAz) * R, 5.35, Math.cos(mAz) * R);
      az = lerp(az, mAz, z); r = lerp(r, MACRO.r, z); h = lerp(h, MACRO.h, z);
      fov = lerp(fov, MACRO.fov, z); ap = lerp(ap, MACRO.ap, z);
      tgt.lerp(mT, z);
    }
    const off = splineAt(OFF, t, 1);
    if (off) tgt.add(tmp.set(-Math.cos(az) * off, 0, Math.sin(az) * off));
    camera.position.set(Math.sin(az) * r, h, Math.cos(az) * r);
    // impact shake
    const sk = t - shakeT;
    if (sk >= 0 && sk < 0.6) {
      const a = 0.09 * Math.exp(-sk * 7);
      camera.position.x += Math.sin(sk * 90) * a; camera.position.y += Math.cos(sk * 77) * a;
    }
    camera.up.set(Math.sin(t * 0.21) * 0.012, 1, 0).normalize();
    camera.lookAt(tgt);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    // focus: the presented object while revealing, otherwise the look-at point
    let focus = camera.position.distanceTo(tgt);
    if (app.current && (app.state === 'reveal' || app.state === 'card')) {
      focus = camera.position.distanceTo(app.current.obj.getWorldPosition(tmp));
      ap = Math.max(ap, 0.42);
    }
    post.cinema.uniforms.uDof.value = ap;
    post.cinema.uniforms.uDofFocus.value = focus;
    U.uFocusDist.value = focus;
  }

  /* ── opening choreography (driven by film time) ── */
  function hook(t) {
    const k = clamp((t - T_FALL0) / (T_IMPACT - T_FALL0));
    comet.visible = t >= T_FALL0 - 0.15 && t < T_IMPACT + 0.05;
    if (comet.visible) {
      cometAt(Math.pow(k, 1.7), comet.position);
      const appear = smooth((t - (T_FALL0 - 0.15)) / 0.3);
      comet.scale.setScalar((0.35 + 0.75 * k) * appear);
      fx.burst.emit(comet.position, 55, { speed: 0.22, life: 1.7, size: 1.8, gravity: -0.12, drag: 1.8, intensity: 1.25, radius: 0.07, colors: ['#ffe9c2', '#ffd28a', '#ffffff'] });
    }
    if (!impactDone && t >= T_IMPACT) {
      impactDone = true;
      shakeT = t;
      log('impact');
      star.activate();
      gsap.to(star.state, { ignite: 1, duration: 0.5, ease: 'expo.out' });
      gsap.to(U.uStarI, { value: 1, duration: 1.0, ease: 'power2.out' });
      gsap.fromTo(post.bloom, { strength: 1.9 }, { strength: 0.72, duration: 2.4, ease: 'power2.out' });
      gsap.fromTo(post.cinema.uniforms.uExposure, { value: 1.45 }, { value: 1, duration: 0.9, ease: 'power2.out' });
      gsap.fromTo(U.uRevealTop, { value: 11.2 }, { value: -1.2, duration: 1.7, ease: 'power1.in' });
      gsap.to(U.uLightsOn, { value: 1, duration: 1.6, ease: 'power1.in' });
      gsap.to(U.uGather, { value: 1, duration: 3.2, ease: 'power2.inOut' });
      fx.burst.emit(starTop, 420, { speed: 4.6, life: 2.6, size: 2.0, drag: 1.2, gravity: -0.35, intensity: 1.4, radius: 0.3 });
      fx.burst.emit(starTop, 160, { speed: 1.2, life: 3.2, size: 2.6, radius: 0.6, gravity: -0.1, intensity: 1.0 });
      panel.burst(0.5, 0.8);
      for (let i = 0; i < 3; i++) setTimeout(() => fx.shooting.spawn(camera), 350 + i * 420);
    }
  }

  /* ── overlays ── */
  function drawOverlays(t, dt, hands) {
    // labels
    let L = LABELS[0];
    for (const l of LABELS) if (t >= l[0]) L = l;
    panel.setLabel(L[1], L[2]);
    const pinchGlow = hands.A ? hands.A.pinch ?? 0 : 0;
    const arrowAlpha = L[4] ? win(t, L[0], (LABELS[LABELS.indexOf(L) + 1]?.[0] ?? 99), 0.3, 0.6) : 0;
    const arrow = L[4] ? { kind: L[4], alpha: arrowAlpha * (L[4] === 'up' ? 1 - smooth((raiseP - 0.95) / 0.05) : 1) } : null;
    const screens = [hands.LA?.screen, hands.LB?.screen].filter(Boolean);
    let progress = null;
    if (raiseP > 0 && hands.LA && hands.LB) {
      progress = { x: (hands.LA.screen[9].x + hands.LB.screen[9].x) / 2, y: Math.min(hands.LA.screen[12].y, hands.LB.screen[12].y) - 0.05, v: raiseP };
    }
    panel.draw({
      visible: t > 0.12 && t < 43.8,
      hands: screens,
      trailKey: [L[5], 'palm'],
      arrow, progress, pinchGlow, focusIndex: L[5] === 8, step: L[3],
    }, dt, t);
    if (pinchGlow > 0.85 && !hands.burstDone) { /* handled in pinch watcher */ }

    // subtitles
    let line = null;
    for (const l of LINES) {
      const a = SUB_AT[l.id];
      if (t >= a - 0.12 && t < a + l.dur + 0.45) line = { ...l, a };
    }
    if (line) {
      const o = win(t, line.a - 0.12, line.a + line.dur + 0.45, 0.18, 0.3);
      subs.style.opacity = o;
      if (subs.dataset.id !== line.id) {
        subs.dataset.id = line.id;
        subs.querySelector('.zh').textContent = line.zh;
        subs.querySelector('.en').textContent = line.en;
      }
    } else subs.style.opacity = 0;

    // title lockup
    const ta = win(t, 3.85, 7.1, 0.9, 0.7);
    ftitle.style.opacity = ta;
    ftitle.style.transform = `translateY(${(1 - easeOut((t - 3.85) / 1.4)) * 14}px)`;
    ftitle.style.filter = 'none';
    ftitle.querySelector('.t2').style.letterSpacing = `${0.55 + 0.25 * smooth((t - 3.85) / 3)}em`;
    // end lockup
    const ea = win(t, 40.3, 44.2, 1.1, 0.3);
    fend.style.opacity = ea;
    fend.style.transform = `translateY(${(1 - easeOut((t - 40.3) / 1.6)) * 16}px)`;
    fend.style.filter = 'none';
    fend.querySelector('.t2').style.letterSpacing = `${0.55 + 0.2 * smooth((t - 40.3) / 3.5)}em`;
    // fades
    ffade.style.opacity = Math.max(1 - smooth(t / 0.35), smooth((t - 43.35) / 0.75));
    flash.style.opacity = Math.max(0, 1 - (t - T_IMPACT) / 0.35) * (t >= T_IMPACT ? 0.55 : 0);

    cardChoreo(t);
  }

  /* ── card entrance / exit driven by film time ── */
  const parts = ['.card__kicker', '.card__title', '.card__deck', '.card__facts', '.card__text', '.card__foot'].map((s) => card.el.querySelector(s));
  const delays = [0.55, 0.65, 0.8, 0.95, 0.9, 1.3];
  function cardChoreo(t) {
    if (card.shownAt == null) return;
    const s = t - card.shownAt;
    const E = card.el;
    if (card.hiddenAt == null) {
      const k = easeOut(s / 1.0);
      E.style.opacity = k;
      E.style.transform = `translateY(${26 * (1 - k)}px) scale(${0.975 + 0.025 * k})`;
    } else {
      const c = t - card.hiddenAt;
      const k = smooth(c / 0.7);
      E.style.opacity = 1 - k;
      if (card.hideDir === 'left') E.style.transform = `translateX(${-k * 70}vw) rotate(${-6 * k}deg)`;
      else if (card.hideDir === 'right') E.style.transform = `translateX(${k * 70}vw) rotate(${6 * k}deg)`;
      else E.style.transform = `translateY(${-14 * k}px) scale(${1 - 0.015 * k})`;
    }
    const ki = easeOut((s - 0.15) / 1.3);
    card.img.style.clipPath = `inset(${50 * (1 - ki)}% 0 ${50 * (1 - ki)}% 0)`;
    card.img.style.transform = `scale(${1.12 - 0.12 * clamp(s / 9)})`;
    parts.forEach((p, i) => {
      if (!p) return;
      const k = easeOut((s - delays[i]) / 0.9);
      p.style.opacity = k;
      p.style.transform = `translateY(${10 * (1 - k)}px)`;
    });
  }

  /* ── event watchers for the soundtrack ── */
  let pinchWas = 0;
  function watch(t, dt, hands) {
    rotating -= dt;
    if (app.state !== lastState) {
      const it = app.current;
      if (app.state === 'reveal') {
        log('select', { kind: it?.kind, id: it?.id });
        const k = it?.kind;
        if (k === 'orb') { events.push({ t: +(t + 1.35).toFixed(3), type: 'spinup' }); events.push({ t: +(t + 2.6).toFixed(3), type: 'shatter' }); }
        if (k === 'gift') { events.push({ t: +(t + 1.35).toFixed(3), type: 'untie' }); events.push({ t: +(t + 2.35).toFixed(3), type: 'lid' }); }
        if (k === 'charm') events.push({ t: +(t + 2.65).toFixed(3), type: 'constellation' });
      }
      if (app.state === 'card') log('card_open');
      if (app.state === 'closing') log('card_close', { dir: card.hideDir });
      if (app.state === 'explore' && lastState === 'closing') log('home');
      if (app.state === 'finale') {
        log('finale');
        [0.8, 4.2, 7.6].forEach((d) => events.push({ t: +(t + d).toFixed(3), type: 'wave' }));
      }
      lastState = app.state;
    }
    if (app.hovered !== lastHover) { if (app.hovered) log('hover', { id: app.hovered.id }); lastHover = app.hovered; }
    const pg = hands.A?.pinch ?? 0;
    if (pg > 0.8 && pinchWas <= 0.8 && hands.LA) panel.burst(hands.LA.screen[8].x, hands.LA.screen[8].y);
    pinchWas = pg;
    if (hands.A && hands.A.curl[2] > 0.95 && hands.A.curl[1] > 0.95 && !hands.fistBurst) { /* fist visual */ }
  }

  /* ── one frame ── */
  let frameIndex = -1;
  const trace = [];
  const hands = {};
  let fistShown = false;
  async function frame(i) {
    const dt = 1 / FPS;
    const t = i / FPS;
    curT = t;
    advanceTo(t);
    gsap.updateRoot(t);
    frameIndex = i;

    hook(t);
    // hands → recogniser (from the moment the tree is alive)
    hands.A = live(handAt(TRACK_A, t, false), t, 1.3);
    hands.B = live(handAt(TRACK_B, t, true), t, 4.1);
    hands.LA = landmarksOf(hands.A);
    hands.LB = landmarksOf(hands.B);
    if (t >= 3.2) {
      const list = [hands.LA, hands.LB].filter(Boolean);
      recog.process({ landmarks: list.map((l) => l.image), worldLandmarks: list.map((l) => l.world) }, t * 1000);
    }
    const isFist = hands.A && hands.A.curl[1] > 0.95 && hands.A.curl[3] > 0.95;
    if (isFist && !fistShown && hands.LA) { panel.burst((hands.LA.screen[0].x + hands.LA.screen[9].x) / 2, (hands.LA.screen[0].y + hands.LA.screen[9].y) / 2, '255, 190, 150'); fistShown = true; }
    if (!isFist) fistShown = false;

    steer(t, dt);
    placeCamera(t, dt);
    if (app.state === 'finale' || U.uFinale.value > 0) {
      U.uFinale.value = Math.min(U.uFinale.value, 0.55);
      post.bloom.strength = Math.min(post.bloom.strength, 0.74);
    }
    S.simulate(dt, { filmCamera: true });
    trace.push([+t.toFixed(3), +app.omega.toFixed(3), +app.angle.toFixed(3), app.state, +app.zoom.toFixed(2)]);
    watch(t, dt, hands);
    drawOverlays(t, dt, hands);
  }

  async function ready() {
    await document.fonts.ready;
    // let card images decode
    await Promise.all(inter.list.map((it) => new Promise((r) => { const im = new Image(); im.onload = im.onerror = r; im.src = it.def.card.image; })));
    S.renderer.compile(scene, camera);
    return true;
  }

  console.info('[film] director ready', { frames: Math.round(DURATION * FPS) });
  const sync = async () => { S.renderer.getContext().finish(); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); };
  return { frame, ready, sync, trace, FPS, DURATION, events, frames: Math.round(DURATION * FPS), lines: LINES, subAt: SUB_AT };
}
