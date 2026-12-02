import * as THREE from 'three';
import { TREE, treeRadiusAt, QUALITY } from '../config.js';
import { mulberry32, lerp, clamp } from '../util.js';
import { U } from './uniforms.js';

/*
 * A procedurally grown fir.
 *
 *  trunk ─┬─ primary branches (whorls, drooping, up-turned tips)
 *         │     └─ secondary branchlets (flat fronds, alternating)
 *         │            └─ sprigs: instanced twigs carrying ~30 real needle blades each
 *         └─ leader with a crown of upward sprigs
 *
 * Needles are actual geometry (diamond-shaped blades with rounded normals), so the
 * tree holds up from any angle and close up. Light from fairy lights is baked per sprig
 * (colour + twinkle phase) and animated in the shader, so the foliage glows around each bulb.
 */

const UP = new THREE.Vector3(0, 1, 0);
const DEG = Math.PI / 180;

/* ───────────────────────── sprig geometry ───────────────────────── */
function buildSprigGeometry() {
  const rng = mulberry32(77);
  const SL = 0.21;          // sprig length (local units)
  const NN = 32;            // needles per sprig
  const pos = [], nor = [], nd = [];
  const v = (p) => pos.push(p.x, p.y, p.z);
  const n = (q) => nor.push(q.x, q.y, q.z);
  const d = (a, b, c) => nd.push(a, b, c);

  const dir = new THREE.Vector3(), side = new THREE.Vector3(), n0 = new THREE.Vector3();
  const base = new THREE.Vector3(), mid = new THREE.Vector3(), tip = new THREE.Vector3();
  const mL = new THREE.Vector3(), mR = new THREE.Vector3();
  const nL = new THREE.Vector3(), nR = new THREE.Vector3();
  const Y = new THREE.Vector3(0, 1, 0);

  for (let k = 0; k < NN; k++) {
    const z = ((k + 0.6) / NN) * SL;
    const phi = k * 2.39996 + (rng() - 0.5) * 0.6;
    let dx = Math.cos(phi), dy = Math.sin(phi) * 0.6;      // flattened into a frond
    if (dy < -0.3) dy *= 0.45;                               // few needles hang downward
    const beta = (50 + rng() * 18) * DEG;                    // angle away from the twig
    dir.set(dx * Math.sin(beta), dy * Math.sin(beta) + 0.08, Math.cos(beta)).normalize();
    const taper = 1 - 0.5 * Math.pow(z / SL, 3);
    const nl = 0.085 * (0.82 + rng() * 0.32) * taper;
    const w = 0.0095 * (0.9 + rng() * 0.2);
    base.set(Math.cos(phi) * 0.004, Math.sin(phi) * 0.004, z);
    side.crossVectors(dir, Y);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    n0.crossVectors(side, dir).normalize();
    if (n0.y < 0) { n0.negate(); side.negate(); }
    mid.copy(base).addScaledVector(dir, nl * 0.33);
    tip.copy(base).addScaledVector(dir, nl).addScaledVector(n0, nl * 0.07); // slight upward curl
    mL.copy(mid).addScaledVector(side, w * 0.5);
    mR.copy(mid).addScaledVector(side, -w * 0.5);
    nL.copy(n0).addScaledVector(side, 0.85).normalize();
    nR.copy(n0).addScaledVector(side, -0.85).normalize();
    const r = rng();
    // tri 1: base, mL, tip
    v(base); n(n0); d(0, r, 0);
    v(mL); n(nL); d(0.33, r, 0);
    v(tip); n(n0); d(1, r, 0);
    // tri 2: base, tip, mR
    v(base); n(n0); d(0, r, 0);
    v(tip); n(n0); d(1, r, 0);
    v(mR); n(nR); d(0.33, r, 0);
  }
  // twig: a thin triangular prism along the axis
  const tw = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    return [Math.cos(a), Math.sin(a)];
  });
  for (let i = 0; i < 3; i++) {
    const [ax, ay] = tw[i], [bx, by] = tw[(i + 1) % 3];
    const r0 = 0.0055, r1 = 0.0022, z0 = -0.012, z1 = SL;
    const nx = (ax + bx) / 2, ny = (ay + by) / 2;
    const q = [
      [ax * r0, ay * r0, z0], [bx * r0, by * r0, z0], [bx * r1, by * r1, z1],
      [ax * r0, ay * r0, z0], [bx * r1, by * r1, z1], [ax * r1, ay * r1, z1],
    ];
    for (const p of q) { pos.push(...p); nor.push(nx, ny, 0); nd.push(0.5, 0.5, 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aNeedle', new THREE.Float32BufferAttribute(nd, 3));
  return g;
}

/* ───────────────────────── needle material ───────────────────────── */
function needleMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: U.uTime, uSpinVel: U.uSpinVel, uReveal: U.uReveal, uRevealTop: U.uRevealTop, uLightsOn: U.uLightsOn,
      uWaveY: U.uWaveY, uWaveI: U.uWaveI, uStarPos: U.uStarPos, uStarI: U.uStarI, uFinale: U.uFinale,
      uKeyDir: { value: new THREE.Vector3(0.42, 0.72, 0.55).normalize() },
      uKeyCol: { value: new THREE.Color(1.0, 0.78, 0.52).multiplyScalar(1.0) },
      uFillDir: { value: new THREE.Vector3(-0.6, 0.35, -0.7).normalize() },
      uFillCol: { value: new THREE.Color(0.3, 0.45, 1.0) },
      uAmb: { value: new THREE.Color(0.07, 0.1, 0.2) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aNeedle;
      attribute vec4 aInfo;   // x depth-in-crown, y height 0..1, z tip-ness, w phase
      attribute vec4 aGlow;   // baked fairy light: rgb, twinkle phase
      uniform float uTime, uSpinVel;
      varying vec3 vN, vW, vNd;
      varying vec4 vInfo, vGlow;
      void main(){
        mat4 m = modelMatrix * instanceMatrix;
        vec4 w = m * vec4(position, 1.0);
        float sway = aInfo.z * aInfo.z;
        float ph = aInfo.w * 6.2831;
        vec3 wind = vec3(sin(uTime*.83 + ph + w.y*.3), .35*sin(uTime*1.21 + ph*1.7), cos(uTime*.67 + ph*1.3 + w.x*.25)) * .02 * sway;
        wind += vec3(sin(uTime*2.6 + aNeedle.y*37.), 0., cos(uTime*2.2 + aNeedle.y*23.)) * .002 * aNeedle.x;
        float rl = length(w.xz) + 1e-4;
        vec3 tang = vec3(-w.z/rl, 0., w.x/rl);
        w.xyz += wind + tang * clamp(uSpinVel, -3., 3.) * .05 * sway * min(rl, 4.) / 4.;
        vW = w.xyz;
        vN = normalize(mat3(m) * normal);
        vNd = aNeedle; vInfo = aInfo; vGlow = aGlow;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uReveal, uRevealTop, uLightsOn, uWaveY, uWaveI, uStarI, uFinale;
      uniform vec3 uKeyDir, uKeyCol, uFillDir, uFillCol, uAmb, uStarPos;
      varying vec3 vN, vW, vNd;
      varying vec4 vInfo, vGlow;
      void main(){
        vec3 N = normalize(vN);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vW);
        float along = vNd.x, rnd = vNd.y, wood = vNd.z;
        float depth = vInfo.x;

        // albedo: deep blue-green at the base of each needle, fresh yellow-green toward outer tips
        vec3 deep = vec3(.012, .04, .026);
        vec3 midc = vec3(.045, .13, .06);
        vec3 tipc = vec3(.2, .32, .095);
        vec3 alb = mix(deep, midc, smoothstep(0., .45, along));
        alb = mix(alb, tipc, smoothstep(.4, 1., along) * (.25 + .75 * smoothstep(.75, 1.05, depth)));
        alb *= .78 + .44 * rnd;
        alb.r *= .85 + .3 * fract(rnd * 7.13);
        alb = mix(alb, vec3(.055, .035, .022), wood);

        // crown occlusion — the interior of a real fir is dark
        float ao = mix(.07, 1., smoothstep(.42, 1.02, depth));
        ao *= .75 + .25 * smoothstep(0., .7, along + wood);

        float wrap = max(dot(N, uKeyDir) * .6 + .4, 0.);
        vec3 col = alb * (uKeyCol * wrap * .9 + uAmb + vec3(1., .62, .3) * .35 * uLightsOn) * ao;

        // cool cosmic rim + translucency
        float ndv = max(dot(N, V), 0.);
        float rim = pow(1. - ndv, 3.);
        col += uFillCol * rim * .1 * ao * (.4 + along);
        float trans = pow(max(dot(-V, uFillDir), 0.), 4.) * along;
        col += alb * uFillCol * trans * 1.6 * ao;

        // waxy highlight
        vec3 H = normalize(uKeyDir + V);
        col += uKeyCol * pow(max(dot(N, H), 0.), 48.) * .16 * ao * (1. - wood);

        // starlight from the summit
        vec3 Ls = uStarPos - vW; float ds = length(Ls);
        float st = uStarI / (1. + ds * ds * 1.1) * (max(dot(N, Ls / ds), 0.) * .7 + .3);
        col += alb * vec3(1., .78, .45) * st * 2.2;

        // baked fairy-light glow with twinkle
        float tw = .72 + .28 * sin(uTime * 2.1 + vGlow.w * 6.2831);
        vec3 glow = vGlow.rgb * tw * uLightsOn;
        col += glow * (alb * 6.0 + .004) * (.35 + .65 * ao + .4 * along);

        // a whisper of frost on upward-facing outer tips
        float frost = smoothstep(.62, 1., along) * smoothstep(.35, .95, N.y) * smoothstep(.85, 1.05, depth);
        col += vec3(.45, .55, .75) * frost * .05 * (wrap + .3);

        // finale: golden light rising through the branches
        float band = exp(-pow((vW.y - uWaveY) / .75, 2.)) * uWaveI;
        col += vec3(1., .66, .26) * band * (.04 + along * .2) * (.2 + ao);
        col += alb * vec3(1., .8, .5) * uFinale * .45;

        // intro: lit from the ground upward, with a golden front
        float rv = vW.y - uReveal;
        float lit = 1. - smoothstep(-.7, .35, rv);
        float rt = vW.y - uRevealTop;
        lit *= smoothstep(-.35, .7, rt);
        col *= lit;
        col += vec3(1., .7, .32) * exp(-rv * rv * 3.) * (.2 + along) * 1.3 * step(uReveal, 50.);
        col += vec3(1., .74, .38) * exp(-rt * rt * 2.2) * (.25 + along) * .9 * step(-50., uRevealTop);

        gl_FragColor = vec4(col, 1.);
      }`,
  });
}

/* ───────────────────────── wood (tubes) ───────────────────────── */
class TubeBuilder {
  constructor() { this.pos = []; this.nor = []; this.idx = []; this.v = 0; }
  add(pts, r0, r1, sides) {
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3();
    const start = this.v;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      T.subVectors(b, a).normalize();
      A.crossVectors(T, Math.abs(T.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
      B.crossVectors(T, A).normalize();
      const r = lerp(r0, r1, i / (pts.length - 1));
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        const c = Math.cos(ang), sn = Math.sin(ang);
        P.copy(A).multiplyScalar(c).addScaledVector(B, sn);
        this.nor.push(P.x, P.y, P.z);
        this.pos.push(pts[i].x + P.x * r, pts[i].y + P.y * r, pts[i].z + P.z * r);
        this.v++;
      }
    }
    for (let i = 0; i < pts.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const a = start + i * sides + s, b = start + i * sides + ((s + 1) % sides);
        const c = a + sides, d = b + sides;
        this.idx.push(a, c, b, b, c, d);
      }
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setIndex(this.idx);
    return g;
  }
}

/* ───────────────────────── the tree ───────────────────────── */
export function createTree() {
  const rng = mulberry32(1225);
  const density = QUALITY.density;
  const sprigs = [];        // flat records
  const tips = [];          // outer branch points for hanging ornaments
  const wood = new TubeBuilder();

  const P = new THREE.Vector3(), Q = new THREE.Vector3(), T = new THREE.Vector3();
  const S = new THREE.Vector3(), Uv = new THREE.Vector3(), D = new THREE.Vector3();

  const addSprig = (p, axis, scale, phase, tip) => {
    const R = Math.max(treeRadiusAt(p.y), 0.05);
    const depth = Math.min(1.3, Math.hypot(p.x, p.z) / R);
    sprigs.push(p.x, p.y, p.z, axis.x, axis.y, axis.z, scale, depth, clamp((p.y - TREE.baseY) / TREE.H), tip, phase);
  };

  const sprigStep = 0.082 / Math.sqrt(density);
  const secStep = 0.09 / Math.sqrt(density);

  function primary(t, y0, az, opts = {}) {
    const a = opts.a ?? lerp(0.1, 0.62, t), b = opts.b ?? lerp(0.66, 0.3, t), c = opts.c ?? lerp(0.5, 0.14, t);
    const rise = a - b + c;
    const f = 0.86 + rng() * 0.26 + (rng() < 0.12 ? 0.12 : 0);
    let L = treeRadiusAt(y0) * f;
    L = treeRadiusAt(y0 + L * rise * 0.6) * f;
    L = Math.max(L * (opts.scale ?? 1), 0.22);
    const curl = (rng() - 0.5) * 0.45;
    const r0 = 0.1 * (1 - t * 0.7);
    const phase = rng();
    const pt = (s, out) => {
      const r = r0 + L * s;
      const az2 = az + curl * s * s;
      return out.set(Math.cos(az2) * r, y0 + L * (a * s - b * s * s + c * s * s * s), Math.sin(az2) * r);
    };
    // wood
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push(pt(i / 8, new THREE.Vector3()));
    wood.add(pts, 0.05 * Math.sqrt(L) * (1 - t * 0.5), 0.006, 5);

    const sStart = clamp(0.34 - t * 0.2, 0.1, 0.34);
    let side = rng() < 0.5 ? 1 : -1;
    const droop = lerp(0.34, 0.04, t);
    for (let s = sStart; s < 0.99; s += secStep / L) {
      pt(s, P);
      pt(Math.min(1, s + 0.01), Q); pt(Math.max(0, s - 0.01), T);
      T.subVectors(Q, T).normalize();
      S.crossVectors(T, UP).normalize();
      Uv.crossVectors(S, T).normalize();
      side = -side;
      const ls = (0.14 + 0.6 * Math.pow(1 - s, 0.8)) * lerp(1, 0.5, t) * (0.72 + rng() * 0.56) * Math.min(1, L / 1.1 + 0.25);
      const ang = (46 + rng() * 22) * DEG;
      const lift = (rng() - 0.5) * 0.4 - droop * 0.35 + (rng() < 0.18 ? 0.55 : 0);
      D.copy(T).multiplyScalar(Math.cos(ang)).addScaledVector(S, side * Math.sin(ang)).addScaledVector(Uv, lift).normalize();
      const sec = [P.clone()];
      const c1 = new THREE.Vector3();
      for (let i = 1; i <= 3; i++) {
        const u = i / 3;
        c1.copy(P).addScaledVector(D, ls * u).addScaledVector(T, ls * u * u * 0.18);
        c1.y -= ls * u * u * droop * 0.45;
        sec.push(c1.clone());
      }
      wood.add(sec, 0.011, 0.0025, 3);
      // sprigs along the secondary
      const A = new THREE.Vector3();
      for (let u = 0.1 + rng() * 0.05; u <= 1.0; u += sprigStep / ls) {
        A.copy(P).addScaledVector(D, ls * u).addScaledVector(T, ls * u * u * 0.18);
        A.y -= ls * u * u * droop * 0.45;
        const ax = D.clone().addScaledVector(T, u * 0.36).add(new THREE.Vector3(0, -u * droop * 0.9, 0));
        ax.x += (rng() - 0.5) * 0.5; ax.y += (rng() - 0.5) * 0.5; ax.z += (rng() - 0.5) * 0.5;
        ax.normalize();
        const sc = (0.88 + rng() * 0.3) * lerp(1.05, 0.8, t) * (1 - 0.22 * u);
        addSprig(A, ax, sc, phase, Math.pow(s, 1.4) * (0.7 + 0.3 * u));
      }
      // terminal sprig of the secondary
      const end = sec[sec.length - 1];
      addSprig(end, D.clone().addScaledVector(T, 0.4).normalize(), 0.85 * lerp(1, 0.8, t), phase, Math.pow(s, 1.4));
    }
    // sprigs along the primary axis itself
    for (let s = sStart + 0.05; s <= 1.0; s += (sprigStep * 1.4) / L) {
      pt(s, P);
      pt(Math.min(1, s + 0.01), Q); pt(Math.max(0, s - 0.01), T);
      T.subVectors(Q, T).normalize();
      const ax = T.clone();
      ax.x += (rng() - 0.5) * 0.9; ax.y += (rng() - 0.2) * 0.8; ax.z += (rng() - 0.5) * 0.9;
      addSprig(P.clone(), ax.normalize(), (0.95 + rng() * 0.3) * lerp(1.05, 0.85, t), phase, Math.pow(s, 1.4));
    }
    // fan of sprigs at the tip
    pt(1, P); pt(0.98, Q); T.subVectors(P, Q).normalize();
    for (let k = 0; k < 3; k++) {
      const ax = T.clone(); ax.x += (rng() - 0.5) * 0.7; ax.y += (rng() - 0.3) * 0.6; ax.z += (rng() - 0.5) * 0.7;
      addSprig(P.clone(), ax.normalize(), 0.95 * lerp(1, 0.8, t), phase, 1);
    }
    // hanging points for ornaments
    if (!opts.noTip) {
      for (const s of [0.8, 0.9]) {
        pt(s, P);
        tips.push({ p: P.clone(), t, az, L, s });
      }
    }
  }

  // whorls
  const whorls = 38;
  for (let w = 0; w < whorls; w++) {
    const t = clamp((w + 0.15 + rng() * 0.5) / whorls) * 0.935;
    const y0 = TREE.baseY + t * TREE.H;
    const n = Math.max(3, Math.round(lerp(7.2, 3.4, t) + rng() * 1.6));
    const off = w * 2.39996 + rng() * 0.8;
    for (let i = 0; i < n; i++) {
      const az = off + (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.6;
      primary(t, y0, az);
    }
  }
  // crown: short, steep branches near the top
  for (let w = 0; w < 5; w++) {
    const t = 0.935 + w * 0.012;
    const y0 = TREE.baseY + t * TREE.H;
    for (let i = 0; i < 4; i++) {
      const az = w * 1.9 + (i / 4) * Math.PI * 2 + (rng() - 0.5) * 0.5;
      primary(t, y0, az, { a: 1.05, b: 0.35, c: 0.1, scale: 1.0, noTip: true });
    }
  }
  // leader with upward sprigs
  {
    const y0 = TREE.baseY + 0.93 * TREE.H;
    for (let y = y0; y < TREE.topY - 0.06; y += 0.035 / Math.sqrt(density)) {
      const az = rng() * Math.PI * 2;
      const out = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const k = (y - y0) / (TREE.topY - y0);
      const ax = out.clone().multiplyScalar(lerp(0.75, 0.3, k)).add(new THREE.Vector3(0, 1, 0)).normalize();
      addSprig(new THREE.Vector3(out.x * 0.02, y, out.z * 0.02), ax, lerp(1.0, 0.7, k), 0.3, 0.6);
    }
    addSprig(new THREE.Vector3(0, TREE.topY - 0.12, 0), new THREE.Vector3(0, 1, 0), 0.9, 0.3, 0.6);
  }
  // filler: sprigs scattered through the outer shell so no daylight shows between whorls
  {
    const N = Math.round(9000 * density);
    for (let i = 0; i < N; i++) {
      const y = TREE.baseY + 0.1 + Math.pow(rng(), 1.25) * (TREE.H * 0.93);
      const R = treeRadiusAt(y);
      const a = rng() * Math.PI * 2;
      const r = R * (0.6 + 0.27 * Math.sqrt(rng()));
      const p = new THREE.Vector3(Math.cos(a) * r, y - 0.12 * (r / Math.max(R, 0.1)), Math.sin(a) * r);
      const ax = new THREE.Vector3(Math.cos(a), 0.15 + (rng() - 0.5) * 0.6, Math.sin(a));
      ax.x += (rng() - 0.5) * 0.9; ax.z += (rng() - 0.5) * 0.9;
      addSprig(p, ax.normalize(), (1.0 + rng() * 0.3) * lerp(1.05, 0.8, (y - TREE.baseY) / TREE.H), rng(), 0.5 + 0.5 * (r / R));
    }
  }
  // trunk & leader wood
  {
    const pts = [];
    for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(0, lerp(-0.2, TREE.topY, i / 10), 0));
    wood.add(pts, 0.2, 0.012, 8);
  }

  /* ── build the instanced needles ── */
  const count = sprigs.length / 11;
  const sprigGeo = buildSprigGeometry();
  const mat = needleMaterial();
  const mesh = new THREE.InstancedMesh(sprigGeo, mat, count);
  mesh.frustumCulled = false;
  const info = new Float32Array(count * 4);
  const glow = new Float32Array(count * 4);
  const m = new THREE.Matrix4();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const rr = mulberry32(5);
  for (let i = 0; i < count; i++) {
    const o = i * 11;
    Z.set(sprigs[o + 3], sprigs[o + 4], sprigs[o + 5]);
    // keep fronds roughly level, with a little roll
    Y.set((rr() - 0.5) * 0.5, 1, (rr() - 0.5) * 0.5).normalize();
    Y.addScaledVector(Z, -Y.dot(Z));
    if (Y.lengthSq() < 1e-4) Y.set(1, 0, 0);
    Y.normalize();
    X.crossVectors(Y, Z).normalize();
    const s = sprigs[o + 6];
    m.makeBasis(X.multiplyScalar(s), Y.multiplyScalar(s), Z.multiplyScalar(s));
    m.setPosition(sprigs[o], sprigs[o + 1], sprigs[o + 2]);
    mesh.setMatrixAt(i, m);
    info[i * 4] = sprigs[o + 7];
    info[i * 4 + 1] = sprigs[o + 8];
    info[i * 4 + 2] = sprigs[o + 9];
    info[i * 4 + 3] = sprigs[o + 10];
  }
  sprigGeo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4));
  const glowAttr = new THREE.InstancedBufferAttribute(glow, 4);
  sprigGeo.setAttribute('aGlow', glowAttr);
  mesh.instanceMatrix.needsUpdate = true;

  const woodMesh = new THREE.Mesh(
    wood.geometry(),
    new THREE.MeshStandardMaterial({ color: 0x1d130c, roughness: 0.95, metalness: 0 })
  );

  // dark inner volume — keeps the crown from looking see-through
  const corePts = [];
  for (let i = 0; i <= 24; i++) {
    const y = lerp(TREE.baseY + 0.15, TREE.topY - 0.5, i / 24);
    corePts.push(new THREE.Vector2(Math.max(0.02, treeRadiusAt(y) * 0.55), y));
  }
  corePts.unshift(new THREE.Vector2(0.01, TREE.baseY + 0.1));
  const core = new THREE.Mesh(
    new THREE.LatheGeometry(corePts, 48),
    new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uReveal: U.uReveal, uRevealTop: U.uRevealTop, uLightsOn: U.uLightsOn, uFinale: U.uFinale },
      vertexShader: `varying vec3 vW; varying vec3 vL; void main(){ vL = position; vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uTime, uReveal, uRevealTop, uLightsOn, uFinale; varying vec3 vW; varying vec3 vL;
        float h(vec3 p){ p = fract(p*vec3(.1031,.103,.0973)); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
        float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
          return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){
          float n = n3(vL * 7.) * .6 + n3(vL * 19.) * .4;
          vec3 col = vec3(.006, .02, .011) * (.4 + n * 1.2);
          // warm light deep inside the crown
          float g = smoothstep(.62, .9, n3(vL * 2.6 + vec3(0., uTime * .05, 0.)));
          float tw = .7 + .3 * sin(uTime * 1.7 + n * 20.);
          col += vec3(1., .55, .2) * g * tw * .1 * uLightsOn * (1. + uFinale * 2.);
          col *= (1. - smoothstep(-.6, .3, vW.y - uReveal)) * smoothstep(-.3, .6, vW.y - uRevealTop);
          gl_FragColor = vec4(col, 1.);
        }`,
    })
  );

  // invisible occluder used for picking (hidden ornaments cannot be selected)
  const occPts = [];
  for (let i = 0; i <= 24; i++) {
    const y = lerp(TREE.baseY, TREE.topY - 0.3, i / 24);
    occPts.push(new THREE.Vector2(Math.max(0.02, treeRadiusAt(y) * 0.8), y));
  }
  const occluder = new THREE.Mesh(new THREE.LatheGeometry(occPts, 32), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  occluder.visible = false;

  const group = new THREE.Group();
  group.add(mesh, woodMesh, core, occluder);

  /** Bake fairy-light colour into nearby sprigs. lights: [{p, color, intensity, phase}] (tree-local) */
  function bakeGlow(lights) {
    const cell = 0.8;
    const grid = new Map();
    const key = (x, y, z) => `${x},${y},${z}`;
    lights.forEach((L, i) => {
      const k = key(Math.floor(L.p.x / cell), Math.floor(L.p.y / cell), Math.floor(L.p.z / cell));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    for (let i = 0; i < count; i++) {
      const o = i * 11;
      const x = sprigs[o], y = sprigs[o + 1], z = sprigs[o + 2];
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
      let r = 0, g = 0, b = 0, best = 0, phase = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const list = grid.get(key(cx + dx, cy + dy, cz + dz));
        if (!list) continue;
        for (const li of list) {
          const L = lights[li];
          const d2 = (L.p.x - x) ** 2 + (L.p.y - y) ** 2 + (L.p.z - z) ** 2;
          if (d2 > cell * cell) continue;
          const w = (L.intensity / (1 + d2 / 0.012)) * (1 - d2 / (cell * cell));
          r += L.color.r * w; g += L.color.g * w; b += L.color.b * w;
          if (w > best) { best = w; phase = L.phase; }
        }
      }
      glow[i * 4] = r; glow[i * 4 + 1] = g; glow[i * 4 + 2] = b; glow[i * 4 + 3] = phase;
    }
    glowAttr.needsUpdate = true;
  }

  console.info(`[starfall] tree: ${count} sprigs, ~${((count * sprigGeo.attributes.position.count) / 3 / 1e6).toFixed(2)}M needle triangles`);

  return { group, needles: mesh, occluder, core, tips, bakeGlow, sprigCount: count };
}
