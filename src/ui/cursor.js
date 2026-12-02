/*
 * The spatial cursor: a small golden ring that follows the index finger, trailing
 * a few motes of light. It widens over something selectable, fills an arc while
 * dwelling, contracts on a pinch, and whispers a teaser for the hovered ornament.
 */
export class Cursor {
  constructor(canvas) {
    this.c = canvas;
    this.g = canvas.getContext('2d');
    this.x = 0.5; this.y = 0.5;          // smoothed, 0..1
    this.tx = 0.5; this.ty = 0.5;
    this.visible = 0; this.wantVisible = false;
    this.hover = 0; this.hoverTarget = 0;
    this.dwell = 0;
    this.pinch = 0;
    this.trail = [];
    this.label = ''; this.labelA = 0; this.labelPos = null;
    this.ghost = false;                   // demo mode: drawn a little softer
    this.resize();
    addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    this.dpr = dpr;
    this.c.width = innerWidth * dpr; this.c.height = innerHeight * dpr;
  }
  set(x, y) { this.tx = x; this.ty = y; this.wantVisible = true; }
  hide() { this.wantVisible = false; }
  draw(dt, time) {
    const g = this.g, W = this.c.width, H = this.c.height, dpr = this.dpr;
    g.clearRect(0, 0, W, H);
    this.visible += ((this.wantVisible ? 1 : 0) - this.visible) * Math.min(1, dt * 6);
    const k = Math.min(1, dt * 22);
    this.x += (this.tx - this.x) * k; this.y += (this.ty - this.y) * k;
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 10);
    const px = this.x * W, py = this.y * H;
    if (this.wantVisible && !this.palm) {
      this.trail.push({ x: px, y: py, a: 1 });
      if (this.trail.length > 18) this.trail.shift();
    }
    for (const p of this.trail) p.a *= Math.pow(0.02, dt);
    const A = this.visible * (this.ghost ? 0.75 : 1) * (this.palm ? 0.45 : 1);
    if (A < 0.01) { this.drawLabel(g, dt, dpr); return; }

    g.save();
    g.globalCompositeOperation = 'lighter';
    // trail motes
    this.trail.forEach((p, i) => {
      const r = (1 + (i / this.trail.length) * 1.8) * dpr;
      g.fillStyle = `rgba(255, 214, 150, ${0.35 * p.a * A * (i / this.trail.length)})`;
      g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    });
    // glow
    const R = (this.palm ? 30 : 13 + this.hover * 10 - this.pinch * 6) * dpr;
    const gr = g.createRadialGradient(px, py, 0, px, py, R * 2.4);
    gr.addColorStop(0, `rgba(255, 220, 160, ${0.28 * A})`);
    gr.addColorStop(1, 'rgba(255, 200, 120, 0)');
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, R * 2.4, 0, Math.PI * 2); g.fill();
    // ring
    g.strokeStyle = `rgba(255, 228, 180, ${0.75 * A})`;
    g.lineWidth = 1.2 * dpr;
    g.beginPath(); g.arc(px, py, R, 0, Math.PI * 2); g.stroke();
    // four tiny ticks that rotate while hovering
    if (this.hover > 0.02) {
      g.strokeStyle = `rgba(255, 236, 200, ${0.8 * A * this.hover})`;
      for (let i = 0; i < 4; i++) {
        const a = time * 1.2 + (i * Math.PI) / 2;
        g.beginPath();
        g.moveTo(px + Math.cos(a) * (R + 4 * dpr), py + Math.sin(a) * (R + 4 * dpr));
        g.lineTo(px + Math.cos(a) * (R + 9 * dpr), py + Math.sin(a) * (R + 9 * dpr));
        g.stroke();
      }
    }
    // dwell arc
    if (this.dwell > 0.01) {
      g.strokeStyle = `rgba(255, 210, 130, ${A})`;
      g.lineWidth = 2.2 * dpr;
      g.beginPath(); g.arc(px, py, R + 5 * dpr, -Math.PI / 2, -Math.PI / 2 + this.dwell * Math.PI * 2); g.stroke();
    }
    // centre point
    if (!this.palm) g.fillStyle = `rgba(255, 246, 226, ${A})`;
    if (!this.palm) { g.beginPath(); g.arc(px, py, (2.2 + this.pinch * 1.5) * dpr, 0, Math.PI * 2); g.fill(); }
    g.restore();
    this.drawLabel(g, dt, dpr);
  }
  /** teaser text beside a hovered ornament (screen px position given in CSS px) */
  showLabel(text, pos) { this.label = text; this.labelPos = pos; this.labelWant = !!text; }
  drawLabel(g, dt, dpr) {
    this.labelA += ((this.labelWant ? 1 : 0) - this.labelA) * Math.min(1, dt * 5);
    if (this.labelA < 0.01 || !this.labelPos) return;
    const x = this.labelPos.x * dpr, y = this.labelPos.y * dpr;
    g.save();
    g.font = `italic 500 ${23 * dpr}px "Cormorant Garamond", "Songti SC", "STSong", Georgia, serif`;
    g.textAlign = this.labelPos.align || 'left';
    g.textBaseline = 'middle';
    // a soft pool of darkness keeps the line legible over bright foliage
    const tw = g.measureText(this.label).width;
    const cx = this.labelPos.align === 'right' ? x - tw / 2 : x + tw / 2;
    const bg = g.createRadialGradient(cx, y, 0, cx, y, tw * 0.75);
    bg.addColorStop(0, `rgba(2, 5, 16, ${0.55 * this.labelA})`);
    bg.addColorStop(1, 'rgba(2, 5, 16, 0)');
    g.fillStyle = bg;
    g.save(); g.translate(cx, y); g.scale(1, 0.28); g.translate(-cx, -y);
    g.beginPath(); g.arc(cx, y, tw * 0.75, 0, Math.PI * 2); g.fill();
    g.restore();
    g.shadowColor = 'rgba(0,0,0,1)'; g.shadowBlur = 10 * dpr;
    g.fillStyle = `rgba(250, 236, 206, ${0.92 * this.labelA})`;
    g.fillText(this.label, x, y);
    g.shadowBlur = 0;
    const w = g.measureText(this.label).width;
    g.strokeStyle = `rgba(227, 192, 124, ${0.5 * this.labelA})`;
    g.lineWidth = 1 * dpr;
    const lx = this.labelPos.align === 'right' ? x - w : x;
    g.beginPath(); g.moveTo(lx, y + 15 * dpr); g.lineTo(lx + Math.min(w, 60 * dpr) * this.labelA, y + 15 * dpr); g.stroke();
    g.restore();
  }
}
