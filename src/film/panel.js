/*
 * Gesture visualisation panel (upper right of the film).
 * Draws the live hand skeleton(s) inside a miniature "camera frame", fingertip /
 * palm trajectories, pinch contact bursts, hold-progress arcs and the current
 * gesture's Chinese label, with a strip showing where we are in the vocabulary.
 */
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const TIPS = [4, 8, 12, 16, 20];
const STEPS = ['摘星', '挥手', '张合', '指向', '捏合', '握拳', '托举'];

export class GesturePanel {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.W = 560; this.H = 452;
    const dpr = 2;
    canvas.width = this.W * dpr; canvas.height = this.H * dpr;
    canvas.style.width = this.W + 'px'; canvas.style.height = this.H + 'px';
    this.g.scale(dpr, dpr);
    this.trails = [[], []];
    this.label = { main: '', sub: '' }; this.prevLabel = null; this.labelT = 1;
    this.bursts = [];
    this.alpha = 0;
  }

  /** frame area inside the panel */
  get area() { return { x: 22, y: 58, w: this.W - 44, h: 286 }; }

  setLabel(main, sub) {
    if (main === this.label.main && sub === this.label.sub) return;
    this.prevLabel = this.label;
    this.label = { main, sub };
    this.labelT = 0;
  }

  burst(x, y, color = '255, 226, 160') { this.bursts.push({ x, y, t: 0, color }); }

  draw(st, dt, time) {
    const g = this.g, W = this.W, H = this.H, A = this.area;
    this.alpha += ((st.visible ? 1 : 0) - this.alpha) * Math.min(1, dt * 4);
    g.clearRect(0, 0, W, H);
    if (this.alpha < 0.01) return;
    g.save();
    g.globalAlpha = this.alpha;

    // panel body
    const r = 18;
    g.beginPath(); g.roundRect(0.5, 0.5, W - 1, H - 1, r);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(10, 16, 38, 0.72)'); bg.addColorStop(1, 'rgba(4, 7, 20, 0.78)');
    g.fillStyle = bg; g.fill();
    g.strokeStyle = 'rgba(232, 198, 128, 0.42)'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.roundRect(6.5, 6.5, W - 13, H - 13, r - 6); g.strokeStyle = 'rgba(232, 198, 128, 0.1)'; g.stroke();

    // header
    g.font = '500 15px "PingFang SC", sans-serif'; g.fillStyle = 'rgba(246, 226, 186, 0.95)'; g.textBaseline = 'middle';
    g.fillText('手势感应', 26, 31);
    g.font = '400 10.5px "Jost", sans-serif'; g.fillStyle = 'rgba(232, 198, 128, 0.6)';
    g.fillText('G E S T U R E', 100, 32);
    const live = 0.5 + 0.5 * Math.sin(time * 4);
    g.beginPath(); g.arc(W - 104, 31, 4, 0, Math.PI * 2); g.fillStyle = `rgba(255, 120, 110, ${0.55 + live * 0.45})`; g.fill();
    g.font = '400 13px "PingFang SC", sans-serif'; g.fillStyle = 'rgba(220, 226, 240, 0.75)';
    g.fillText('实时识别', W - 92, 31);

    // camera frame
    g.save();
    g.beginPath(); g.roundRect(A.x, A.y, A.w, A.h, 10); g.clip();
    const fb = g.createRadialGradient(A.x + A.w / 2, A.y + A.h / 2, 10, A.x + A.w / 2, A.y + A.h / 2, A.w * 0.7);
    fb.addColorStop(0, 'rgba(40, 60, 120, 0.22)'); fb.addColorStop(1, 'rgba(5, 8, 20, 0.2)');
    g.fillStyle = fb; g.fillRect(A.x, A.y, A.w, A.h);
    // faint dotted grid
    g.fillStyle = 'rgba(180, 200, 255, 0.10)';
    for (let gx = A.x + 18; gx < A.x + A.w; gx += 26) for (let gy = A.y + 16; gy < A.y + A.h; gy += 26) g.fillRect(gx, gy, 1.2, 1.2);
    // scan line
    const sy = A.y + ((time * 0.35) % 1) * A.h;
    const sl = g.createLinearGradient(0, sy - 30, 0, sy);
    sl.addColorStop(0, 'rgba(120, 170, 255, 0)'); sl.addColorStop(1, 'rgba(120, 170, 255, 0.07)');
    g.fillStyle = sl; g.fillRect(A.x, sy - 30, A.w, 30);

    const map = (q) => ({ x: A.x + q.x * A.w, y: A.y + q.y * A.h, z: q.z });

    // trails
    (st.hands || []).forEach((h, hi) => {
      const key = st.trailKey?.[hi] ?? 8;
      const src = key === 'palm' ? { x: (h[0].x + h[9].x) / 2, y: (h[0].y + h[9].y) / 2 } : h[key];
      const tr = this.trails[hi];
      tr.push({ ...map(src), t: time });
    });
    for (let hi = 0; hi < 2; hi++) {
      const tr = this.trails[hi];
      while (tr.length && time - tr[0].t > 0.9) tr.shift();
      if (!st.hands || !st.hands[hi]) { tr.length = 0; continue; }
      for (let i = 1; i < tr.length; i++) {
        const k = i / tr.length;
        g.strokeStyle = `rgba(255, 214, 140, ${0.55 * k})`;
        g.lineWidth = 1 + k * 3.5;
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(tr[i - 1].x, tr[i - 1].y); g.lineTo(tr[i].x, tr[i].y); g.stroke();
      }
    }

    // motion arrows (swipe / lift / spread)
    if (st.arrow) this.drawArrow(g, A, st.arrow, time);

    // hands
    (st.hands || []).forEach((h) => this.drawHand(g, h.map(map), st));

    // pinch / event bursts
    this.bursts = this.bursts.filter((b) => (b.t += dt) < 0.9);
    for (const b of this.bursts) {
      const p = map(b);
      const k = b.t / 0.9;
      g.strokeStyle = `rgba(${b.color}, ${1 - k})`; g.lineWidth = 2 * (1 - k) + 0.5;
      g.beginPath(); g.arc(p.x, p.y, 6 + k * 46, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(p.x, p.y, 3 + k * 24, 0, Math.PI * 2); g.stroke();
    }

    // hold progress ring around a point
    if (st.progress && st.progress.v > 0.01) {
      const p = map(st.progress);
      g.strokeStyle = 'rgba(255, 220, 150, 0.95)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.arc(p.x, p.y, 30, -Math.PI / 2, -Math.PI / 2 + st.progress.v * Math.PI * 2); g.stroke();
    }
    g.restore();
    // frame border & corner ticks
    g.strokeStyle = 'rgba(232, 198, 128, 0.22)'; g.lineWidth = 1;
    g.beginPath(); g.roundRect(A.x + 0.5, A.y + 0.5, A.w - 1, A.h - 1, 10); g.stroke();
    g.strokeStyle = 'rgba(255, 226, 170, 0.75)'; g.lineWidth = 1.6;
    const tk = 14;
    [[A.x, A.y, 1, 1], [A.x + A.w, A.y, -1, 1], [A.x, A.y + A.h, 1, -1], [A.x + A.w, A.y + A.h, -1, -1]].forEach(([x, y, sx, sy2]) => {
      g.beginPath(); g.moveTo(x + sx * 4, y + sy2 * (4 + tk)); g.lineTo(x + sx * 4, y + sy2 * 4); g.lineTo(x + sx * (4 + tk), y + sy2 * 4); g.stroke();
    });

    // label (cross-fade)
    this.labelT = Math.min(1, this.labelT + dt * 3.2);
    const ly = A.y + A.h + 40;
    const drawLabel = (lab, a, dy) => {
      if (!lab || !lab.main) return;
      g.globalAlpha = this.alpha * a;
      g.textBaseline = 'middle';
      g.font = '600 30px "PingFang SC", sans-serif';
      const mw = g.measureText(lab.main).width;
      g.font = '400 21px "PingFang SC", sans-serif';
      const sw = g.measureText(lab.sub).width;
      const total = mw + 34 + sw;
      let x0 = (W - total) / 2;
      const grd = g.createLinearGradient(x0, 0, x0 + mw, 0);
      grd.addColorStop(0, '#fff3d6'); grd.addColorStop(1, '#f0c979');
      g.font = '600 30px "PingFang SC", sans-serif'; g.fillStyle = grd;
      g.shadowColor = 'rgba(255, 190, 90, 0.55)'; g.shadowBlur = 16;
      g.fillText(lab.main, x0, ly + dy);
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(232, 198, 128, 0.8)';
      g.beginPath(); g.arc(x0 + mw + 17, ly + dy, 2.6, 0, Math.PI * 2); g.fill();
      g.font = '400 21px "PingFang SC", sans-serif'; g.fillStyle = 'rgba(228, 232, 244, 0.92)';
      g.fillText(lab.sub, x0 + mw + 34, ly + dy + 1);
    };
    const k = this.labelT * this.labelT * (3 - 2 * this.labelT);
    drawLabel(this.prevLabel, 1 - k, -10 * k);
    drawLabel(this.label, k, 10 * (1 - k));
    g.globalAlpha = this.alpha;

    // vocabulary strip
    const sy2 = H - 26;
    const n = STEPS.length, gap = (W - 80) / (n - 1);
    g.font = '400 12.5px "PingFang SC", sans-serif'; g.textAlign = 'center';
    for (let i = 0; i < n; i++) {
      const x = 40 + i * gap;
      const on = i === st.step, done = i < st.step;
      g.fillStyle = on ? 'rgba(255, 226, 170, 1)' : done ? 'rgba(232, 198, 128, 0.55)' : 'rgba(200, 206, 226, 0.3)';
      g.beginPath(); g.arc(x, sy2 - 12, on ? 3.6 : 2.4, 0, Math.PI * 2); g.fill();
      if (i < n - 1) { g.fillStyle = 'rgba(232, 198, 128, 0.18)'; g.fillRect(x + 8, sy2 - 12.5, gap - 16, 1); }
      g.fillStyle = on ? 'rgba(255, 238, 205, 1)' : 'rgba(200, 206, 226, 0.45)';
      g.fillText(STEPS[i], x, sy2 + 6);
    }
    g.textAlign = 'left';
    g.restore();
  }

  drawHand(g, P, st) {
    // palm fill
    g.beginPath();
    [0, 1, 5, 9, 13, 17].forEach((i, k) => (k ? g.lineTo(P[i].x, P[i].y) : g.moveTo(P[i].x, P[i].y)));
    g.closePath();
    g.fillStyle = 'rgba(255, 210, 140, 0.07)'; g.fill();
    // bones, far ones first
    const bones = BONES.map(([a, b]) => ({ a, b, z: (P[a].z + P[b].z) / 2 })).sort((m, n) => n.z - m.z);
    for (const { a, b, z } of bones) {
      const near = Math.max(0, Math.min(1, 0.5 - z * 6));
      g.lineCap = 'round';
      g.strokeStyle = `rgba(255, 196, 110, ${0.22 + near * 0.15})`; g.lineWidth = 9 + near * 3;
      g.beginPath(); g.moveTo(P[a].x, P[a].y); g.lineTo(P[b].x, P[b].y); g.stroke();
      g.strokeStyle = `rgba(255, 240, 214, ${0.75 + near * 0.25})`; g.lineWidth = 2.4 + near * 1.2;
      g.beginPath(); g.moveTo(P[a].x, P[a].y); g.lineTo(P[b].x, P[b].y); g.stroke();
    }
    // joints
    P.forEach((p, i) => {
      const tip = TIPS.includes(i);
      const near = Math.max(0, Math.min(1, 0.5 - p.z * 6));
      const hot = (i === 8 && st.focusIndex) || ((i === 4 || i === 8) && st.pinchGlow > 0.3);
      const rr = (tip ? 5.2 : 3.4) + near * 1.4 + (hot ? 2 : 0);
      if (tip || hot) {
        const gl = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr * 4);
        gl.addColorStop(0, hot ? 'rgba(255, 220, 140, .85)' : 'rgba(255, 220, 160, .45)'); gl.addColorStop(1, 'rgba(255, 200, 120, 0)');
        g.fillStyle = gl; g.beginPath(); g.arc(p.x, p.y, rr * 4, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = tip ? '#fff6e2' : 'rgba(255, 232, 196, 0.95)';
      g.beginPath(); g.arc(p.x, p.y, rr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(30, 20, 10, 0.5)'; g.lineWidth = 0.8; g.stroke();
    });
    if (st.pinchGlow > 0.05) {
      g.strokeStyle = `rgba(255, 236, 190, ${st.pinchGlow})`; g.lineWidth = 1.5; g.setLineDash([3, 4]);
      g.beginPath(); g.moveTo(P[4].x, P[4].y); g.lineTo(P[8].x, P[8].y); g.stroke(); g.setLineDash([]);
    }
  }

  drawArrow(g, A, ar, time) {
    const a = ar.alpha ?? 1;
    if (a < 0.01) return;
    g.save();
    g.globalAlpha *= a;
    g.strokeStyle = 'rgba(255, 226, 170, 0.75)'; g.fillStyle = 'rgba(255, 226, 170, 0.85)';
    g.lineWidth = 2; g.setLineDash([6, 6]); g.lineDashOffset = -time * 30;
    const pts = ar.kind === 'h' ? [[0.22, 0.88], [0.78, 0.88]]
      : ar.kind === 'up' ? [[0.5, 0.92], [0.5, 0.12]]
      : ar.kind === 'down' ? [[0.5, 0.1], [0.5, 0.86]]
      : ar.kind === 'spread' ? null : null;
    const head = (x, y, ang) => {
      g.setLineDash([]);
      g.beginPath(); g.moveTo(x, y);
      g.lineTo(x - Math.cos(ang - 0.45) * 12, y - Math.sin(ang - 0.45) * 12);
      g.lineTo(x - Math.cos(ang + 0.45) * 12, y - Math.sin(ang + 0.45) * 12); g.closePath(); g.fill();
      g.setLineDash([6, 6]);
    };
    if (pts) {
      const [p0, p1] = pts.map(([x, y]) => [A.x + x * A.w, A.y + y * A.h]);
      g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke();
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
      head(p1[0], p1[1], ang);
      if (ar.kind === 'h') head(p0[0], p0[1], ang + Math.PI);
    } else if (ar.kind === 'spread') {
      const cy = A.y + A.h * 0.9, cx = A.x + A.w / 2;
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(cx + s * 30, cy); g.lineTo(cx + s * A.w * 0.4, cy); g.stroke();
        head(cx + s * A.w * 0.4, cy, s > 0 ? 0 : Math.PI);
      }
    }
    g.restore();
  }
}
