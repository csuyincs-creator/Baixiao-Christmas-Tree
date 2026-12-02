/*
 * Gesture recognition on top of MediaPipe hand landmarks.
 *
 * Per hand, per frame:
 *   - finger extension from 3D world landmarks (rotation- and foreshortening-robust),
 *     with hysteresis so a finger on the edge does not flicker
 *   - pinch from thumb–index distance normalised by palm size, with hysteresis
 *   - pose = open | point | fist | relaxed, accepted only after it persists (debounce)
 *   - palm & index positions mirrored to screen space, smoothed with One-Euro filters
 *
 * Gesture vocabulary (emitted through on(type, fn)):
 *   rotate      {vx}            open palm stroke speed (gated, return strokes suppressed)
 *   cursor      {x, y, hand}    index-finger pointer while pointing / pinching
 *   pinchstart  {x, y}          cursor position from just before the pinch closed
 *   pinchend
 *   fist        {}              closed hand held ≥ 0.3 s (fires once)
 *   swipe       {dir}           fast flick of an open hand (card dismissal)
 *   flickup     {}              quick upward flick of an open palm (wakes the star)
 *   zoom        {ratio}         two open hands spreading / closing
 *   raise       {progress}      both hands held high; finale fires at 1
 *   finale      {}
 *   presence    {count}
 */

export class OneEuro {
  constructor(minCutoff = 1.0, beta = 0.0, dCutoff = 1.0) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = null; this.dx = 0; this.t = null;
  }
  alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }
  filter(x, t) {
    if (this.x === null) { this.x = x; this.t = t; return x; }
    const dt = Math.max(1e-3, (t - this.t) / 1000);
    this.t = t;
    const dx = (x - this.x) / dt;
    this.dx += this.alpha(this.dCutoff, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += this.alpha(cutoff, dt) * (x - this.x);
    return this.x;
  }
  reset() { this.x = null; this.dx = 0; this.t = null; }
}

const FINGERS = [
  { name: 'index', mcp: 5, pip: 6, tip: 8, on: 1.62, off: 1.38 },
  { name: 'middle', mcp: 9, pip: 10, tip: 12, on: 1.62, off: 1.38 },
  { name: 'ring', mcp: 13, pip: 14, tip: 16, on: 1.55, off: 1.32 },
  { name: 'pinky', mcp: 17, pip: 18, tip: 20, on: 1.45, off: 1.25 },
];

const d3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// map the comfortable central region of the camera frame to the whole screen
const REGION = { x0: 0.14, x1: 0.86, y0: 0.1, y1: 0.72 };
const toScreen = (p) => ({
  x: Math.min(1, Math.max(0, (p.x - REGION.x0) / (REGION.x1 - REGION.x0))),
  y: Math.min(1, Math.max(0, (p.y - REGION.y0) / (REGION.y1 - REGION.y0))),
});

class Hand {
  constructor(id) {
    this.id = id;
    this.ext = { index: false, middle: false, ring: false, pinky: false };
    this.pinch = false;
    this.pose = 'none';
    this.cand = 'none';
    this.candSince = 0;
    this.poseSince = 0;
    this.palm = { x: 0.5, y: 0.5 };
    this.wrist = { x: 0.5, y: 0.5 };
    this.cursor = { x: 0.5, y: 0.5 };
    this.vx = 0; this.vy = 0;
    this.fx = new OneEuro(1.4, 0.9); this.fy = new OneEuro(1.4, 0.9);       // cursor
    this.px = new OneEuro(2.5, 0.5); this.py = new OneEuro(2.5, 0.5);       // palm
    this.hist = [];
    this.lastT = 0;
    this.stroking = false; this.strokeDir = 0; this.suppressDir = 0; this.suppressUntil = 0;
    this.fistFired = false;
    this.swipeCooldown = 0;
    this.seen = 0;
  }
}

export class GestureRecognizer {
  constructor() {
    this.hands = [];
    this.listeners = {};
    this.nextId = 1;
    this.flickCooldown = 0;
    this.finaleCooldown = 0;
    this.raiseT = 0;
    this.zoom = null;
    this.presence = 0;
    this.debug = { poses: [] };
  }

  on(type, fn) { (this.listeners[type] ||= []).push(fn); return this; }
  emit(type, data = {}) { (this.listeners[type] || []).forEach((f) => f(data)); }

  /** Feed one MediaPipe result. t in ms. */
  process(res, t) {
    const raw = (res.landmarks || []).map((lm, i) => ({
      img: lm.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })), // mirrored
      world: (res.worldLandmarks && res.worldLandmarks[i]) || lm,
    }));

    // associate detections with tracked hands by wrist proximity
    const used = new Set();
    const next = [];
    for (const r of raw) {
      let best = null, bd = 0.25;
      for (const h of this.hands) {
        if (used.has(h)) continue;
        const d = d2(h.wrist, r.img[0]);
        if (d < bd) { bd = d; best = h; }
      }
      if (!best) best = new Hand(this.nextId++);
      used.add(best);
      this.update(best, r, t);
      next.push(best);
    }
    // hands that vanished end their gestures
    for (const h of this.hands) if (!used.has(h)) {
      if (h.pinch) this.emit('pinchend', { hand: h.id });
    }
    this.hands = next;
    if (next.length !== this.presence) {
      this.presence = next.length;
      this.emit('presence', { count: next.length });
    }
    this.twoHands(t);
    this.debug.poses = next.map((h) => `${h.pose}${h.pinch ? '+pinch' : ''}`);
  }

  update(h, r, t) {
    const dt = h.lastT ? Math.min(0.1, (t - h.lastT) / 1000) : 1 / 30;
    h.lastT = t;
    h.seen += dt;
    const W = r.world, I = r.img;
    const palmSize = d3(W[0], W[9]) || 1e-3;

    // finger extension (ratio of wrist→tip to wrist→mcp, in 3D)
    for (const f of FINGERS) {
      const ratio = d3(W[0], W[f.tip]) / Math.max(1e-4, d3(W[0], W[f.mcp]));
      // straightness at the PIP joint helps when the finger points at the camera
      const ax = W[f.pip].x - W[f.mcp].x, ay = W[f.pip].y - W[f.mcp].y, az = (W[f.pip].z ?? 0) - (W[f.mcp].z ?? 0);
      const bx = W[f.tip].x - W[f.pip].x, by = W[f.tip].y - W[f.pip].y, bz = (W[f.tip].z ?? 0) - (W[f.pip].z ?? 0);
      const cos = (ax * bx + ay * by + az * bz) / Math.max(1e-6, Math.hypot(ax, ay, az) * Math.hypot(bx, by, bz));
      const score = ratio + (cos - 0.5) * 0.35;
      if (h.ext[f.name] ? score < f.off : score > f.on) h.ext[f.name] = !h.ext[f.name];
    }
    // pinch
    const pr = d3(W[4], W[8]) / palmSize;
    if (h.pinch ? pr > 0.52 : pr < 0.3) {
      h.pinch = !h.pinch;
      if (h.pinch) {
        // use where the cursor was ~130 ms ago — before the finger moved to pinch
        const past = h.hist.find((s) => t - s.t <= 160) || h.hist[h.hist.length - 1] || { x: h.cursor.x, y: h.cursor.y };
        this.emit('pinchstart', { x: past.x, y: past.y, hand: h.id });
      } else this.emit('pinchend', { hand: h.id });
    }
    h.pinchRatio = pr;

    // pose with debounce
    const e = h.ext;
    const n = (e.index ? 1 : 0) + (e.middle ? 1 : 0) + (e.ring ? 1 : 0) + (e.pinky ? 1 : 0);
    let cand = 'relaxed';
    if (n >= 4 || (n === 3 && e.index && e.middle && e.ring)) cand = 'open';
    else if (e.index && !e.middle && !e.ring && !e.pinky) cand = 'point';
    else if (n === 0 && !h.pinch) cand = 'fist';
    if (cand !== h.cand) { h.cand = cand; h.candSince = t; }
    const need = cand === 'fist' ? 140 : cand === 'open' ? 110 : 80;
    if (h.pose !== h.cand && t - h.candSince >= need) {
      h.pose = h.cand; h.poseSince = t; h.fistFired = false;
      h.stroking = false;
    }

    // palm centre + velocity
    const palmRaw = [0, 5, 9, 13, 17].reduce((a, i) => ({ x: a.x + I[i].x / 5, y: a.y + I[i].y / 5 }), { x: 0, y: 0 });
    const px = h.px.filter(palmRaw.x, t), py = h.py.filter(palmRaw.y, t);
    if (h.seen > dt * 1.5) {
      const vx = (px - h.palm.x) / dt, vy = (py - h.palm.y) / dt;
      h.vx += (vx - h.vx) * 0.55;
      h.vy += (vy - h.vy) * 0.55;
    }
    h.palm = { x: px, y: py };
    h.wrist = { x: I[0].x, y: I[0].y };

    // cursor from the index fingertip
    const sc = toScreen(I[8]);
    h.cursor = { x: h.fx.filter(sc.x, t), y: h.fy.filter(sc.y, t) };
    h.hist.push({ x: h.cursor.x, y: h.cursor.y, t });
    while (h.hist.length && t - h.hist[0].t > 400) h.hist.shift();
    if (h.pose === 'point' || h.pinch) this.emit('cursor', { x: h.cursor.x, y: h.cursor.y, hand: h.id, pinch: h.pinch });

    const twoOpen = this.hands.length >= 2;
    // open palm: rotation strokes, swipes, upward flick
    if (h.pose === 'open' && t - h.poseSince > 150 && !twoOpen) {
      const sp = Math.abs(h.vx);
      const dir = Math.sign(h.vx);
      // a reversal ends the current stroke; the hand travelling back is not a new swipe
      if (h.stroking && dir !== h.strokeDir && sp > 0.15) {
        h.stroking = false;
        h.suppressDir = dir;
        h.suppressUntil = t + 650;
      }
      if (sp > 0.42 && Math.abs(h.vx) > Math.abs(h.vy) * 0.8) {
        const suppressed = dir === h.suppressDir && t < h.suppressUntil && sp < 1.6;
        if (suppressed) h.suppressUntil = Math.max(h.suppressUntil, t + 200); // stay quiet for the whole return
        if (!suppressed) {
          h.stroking = true; h.strokeDir = dir;
          this.emit('rotate', { vx: h.vx, hand: h.id });
        }
      } else if (h.stroking && sp < 0.22) {
        h.stroking = false;
        h.suppressDir = -h.strokeDir;
        h.suppressUntil = t + 650;
      }
      h.swipeCooldown -= dt;
      if (sp > 1.35 && h.swipeCooldown <= 0 && Math.abs(h.vx) > Math.abs(h.vy) * 1.4) {
        h.swipeCooldown = 0.9;
        this.emit('swipe', { dir, hand: h.id });
      }
      if (h.vy < -1.35 && Math.abs(h.vy) > Math.abs(h.vx) * 1.8 && t > this.flickCooldown) {
        this.flickCooldown = t + 2600;
        this.emit('flickup', { hand: h.id });
      }
    }
    // fist held
    if (h.pose === 'fist' && !h.fistFired && t - h.poseSince > 300) {
      h.fistFired = true;
      this.emit('fist', { hand: h.id });
    }
    if (h.pose === 'fist') this.emit('brake', { hand: h.id });
  }

  twoHands(t) {
    const [a, b] = this.hands;
    const both = this.hands.length >= 2 && a.pose === 'open' && b.pose === 'open';
    const high = both && a.palm.y < 0.34 && b.palm.y < 0.34;
    if (high) {
      if (!this.raiseStart) this.raiseStart = t;
      const p = Math.min(1, (t - this.raiseStart) / 1300);
      this.emit('raise', { progress: p });
      if (p >= 1 && t > this.finaleCooldown) {
        this.finaleCooldown = t + 16000;
        this.emit('finale');
        this.raiseStart = t + 99999;
      }
    } else if (this.raiseStart) {
      this.raiseStart = 0;
      this.emit('raise', { progress: 0 });
    }
    if (both && !high) {
      const d = d2(a.palm, b.palm);
      if (!this.zoom) this.zoom = { ref: d, since: t };
      if (t - this.zoom.since > 180) this.emit('zoom', { ratio: d / Math.max(0.05, this.zoom.ref), start: t - this.zoom.since < 220 });
    } else if (this.zoom) {
      this.zoom = null;
      this.emit('zoomend');
    }
  }
}
