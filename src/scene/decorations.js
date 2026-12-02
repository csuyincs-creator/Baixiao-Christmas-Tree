import * as THREE from 'three';
import { TREE, treeRadiusAt, QUALITY } from '../config.js';
import { mulberry32, lerp, clamp, TAU } from '../util.js';
import { U } from './uniforms.js';

/*
 * Everything that hangs on the tree but is not interactive:
 *  - fairy-light strands (draped spirals) + lights glowing deep inside the crown
 *  - baubles in seven materials, star charms and crystal icicles, all on swinging threads
 *  - gold & pearl bead garlands in loose swags
 * Hangers are real pendulums: they sway softly at rest and swing outward / lag behind
 * when the tree is spun.
 */

/** Inject finale/intro light into a standard/physical material. */
export function addGlowHooks(material, { tint = new THREE.Color(1, 0.7, 0.35), base = 0 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWaveY = U.uWaveY;
    shader.uniforms.uWaveI = U.uWaveI;
    shader.uniforms.uFinale = U.uFinale;
    shader.uniforms.uReveal = U.uReveal;
    shader.uniforms.uRevealTop = U.uRevealTop;
    shader.uniforms.uGlowTint = { value: tint };
    shader.uniforms.uGlowBase = { value: base };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSfW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 sfW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          sfW = instanceMatrix * sfW;
        #endif
        vSfW = (modelMatrix * sfW).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSfW;
        uniform float uWaveY, uWaveI, uFinale, uReveal, uRevealTop, uGlowBase;
        uniform vec3 uGlowTint;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float sfBand = exp(-pow((vSfW.y - uWaveY) / .6, 2.)) * uWaveI;
        totalEmissiveRadiance += uGlowTint * (sfBand * .7 + uFinale * .12 + uGlowBase);`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        gl_FragColor.rgb *= (1. - smoothstep(-.6, .3, vSfW.y - uReveal)) * smoothstep(-.3, .6, vSfW.y - uRevealTop);`);
  };
  return material;
}

function glowSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.35)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ───────────────────────── fairy lights ───────────────────────── */
const WARM = [
  [new THREE.Color(1.0, 0.66, 0.3), 0.5],
  [new THREE.Color(1.0, 0.8, 0.5), 0.32],
  [new THREE.Color(1.0, 0.9, 0.72), 0.06],
];
const ACCENT = [
  new THREE.Color(1.0, 0.32, 0.38),
  new THREE.Color(0.35, 0.85, 0.8),
  new THREE.Color(0.62, 0.45, 1.0),
  new THREE.Color(1.0, 0.45, 0.2),
  new THREE.Color(0.5, 0.7, 1.0),
];

function pickWarm(r) {
  let acc = 0;
  for (const [c, w] of WARM) { acc += w; if (r < acc / 0.88) return c; }
  return WARM[0][0];
}

function buildFairyLights(rng) {
  const lights = [];
  const wire = [];
  const strands = 5;
  for (let s = 0; s < strands; s++) {
    const a0 = (s / strands) * TAU + rng() * 0.3;
    const turns = 3.1 + rng() * 0.5;
    const yA = 0.55 + rng() * 0.2, yB = 9.75 - rng() * 0.25;
    const hook = 0.5 + rng() * 0.12;
    const path = [];
    const N = 2400;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const y0 = lerp(yA, yB, Math.pow(u, 0.92));
      const th = a0 + u * turns * TAU;
      const frac = (((th - a0) / hook) % 1 + 1) % 1;
      const R0 = treeRadiusAt(y0);
      const sag = Math.sin(Math.PI * frac) * 0.13 * (R0 / 4 + 0.35);
      const y = y0 - sag;
      const R = treeRadiusAt(y) * 1.02 + 0.06 - sag * 0.15;
      path.push(new THREE.Vector3(Math.cos(th) * R, y, Math.sin(th) * R));
    }
    // even spacing along arc length
    const spacing = 0.21;
    let acc = 0;
    for (let i = 1; i < path.length; i++) {
      acc += path[i].distanceTo(path[i - 1]);
      if (i % 6 === 0) wire.push(path[i - 6] ?? path[0], path[i]);
      if (acc >= spacing) {
        acc = 0;
        const accent = rng() < 0.12;
        const color = accent ? ACCENT[Math.floor(rng() * ACCENT.length)] : pickWarm(rng());
        lights.push({ p: path[i].clone(), color, intensity: accent ? 0.85 : 1.0, phase: rng(), inner: 0 });
      }
    }
  }
  // scattered twinkle lights nestled in the outer needles
  for (let i = 0; i < 420; i++) {
    const y = lerp(0.6, 9.7, Math.pow(rng(), 1.2));
    const R = treeRadiusAt(y) * lerp(0.9, 1.04, rng()) + 0.03;
    const a = rng() * TAU;
    const accent = rng() < 0.1;
    lights.push({ p: new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R), color: accent ? ACCENT[Math.floor(rng() * ACCENT.length)] : pickWarm(rng()), intensity: 0.75, phase: rng(), inner: 0 });
  }
  // lights glowing from within the crown
  const inner = 170;
  for (let i = 0; i < inner; i++) {
    const y = lerp(0.7, 9.2, Math.pow(rng(), 1.15));
    const R = treeRadiusAt(y) * lerp(0.62, 0.9, rng());
    const a = rng() * TAU;
    lights.push({ p: new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R), color: pickWarm(rng()), intensity: 0.8, phase: rng(), inner: 1 });
  }
  return { lights, wire };
}

function fairyLightPoints(lights) {
  const n = lights.length;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), ph = new Float32Array(n * 2);
  lights.forEach((L, i) => {
    pos.set([L.p.x, L.p.y, L.p.z], i * 3);
    col.set([L.color.r, L.color.g, L.color.b, L.intensity], i * 4);
    ph.set([L.phase, L.inner], i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  g.setAttribute('aPh', new THREE.BufferAttribute(ph, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: U.uTime, uLightsOn: U.uLightsOn, uReveal: U.uReveal, uRevealTop: U.uRevealTop, uWaveY: U.uWaveY, uWaveI: U.uWaveI,
      uPixel: U.uPixel, uFinale: U.uFinale, uChase: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; attribute vec2 aPh;
      uniform float uTime, uLightsOn, uReveal, uRevealTop, uWaveY, uWaveI, uPixel, uFinale, uChase;
      varying vec3 vCol; varying float vI, vInner;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.);
        float tw = .72 + .28 * sin(uTime * 2.1 + aPh.x * 6.2831);
        float glint = pow(max(sin(uTime * .9 + aPh.x * 91.), 0.), 60.) * 2.5;
        float on = (1. - smoothstep(-.4, .2, w.y - uReveal)) * smoothstep(-.2, .4, w.y - uRevealTop);
        float band = exp(-pow((w.y - uWaveY) / .8, 2.)) * uWaveI;
        float chase = uChase * (.5 + .5 * sin(w.y * 2.2 - uTime * 7. + atan(w.z, w.x) * 2.));
        vI = aCol.a * (tw + glint + band * 1.2 + chase * .9 + uFinale * .4) * on * uLightsOn * (1. - aPh.y * .45);
        vInner = aPh.y;
        vCol = mix(aCol.rgb, vec3(1., .78, .45), clamp(band * .6 + uFinale * .3, 0., 1.));
        vec4 mv = viewMatrix * w;
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (aPh.y > .5 ? 170. : 150.) * uPixel / -mv.z * (.75 + .25 * min(vI, 2.));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vI, vInner;
      void main(){
        vec2 p = gl_PointCoord - .5;
        float d = length(p) * 2.;
        float core = exp(-d * d * 34.);
        float halo = exp(-d * d * 6.) * .2;
        float rays = exp(-abs(p.x) * 70.) * exp(-abs(p.y) * 6.) + exp(-abs(p.y) * 70.) * exp(-abs(p.x) * 6.);
        float a = (core * (vInner > .5 ? 1.2 : 5.5) + halo * (vInner > .5 ? 1.6 : 1.) + rays * .16 * (1. - vInner)) * vI;
        vec3 c = mix(vCol, vec3(1.), core * .6);
        gl_FragColor = vec4(c * a, 1.);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  return pts;
}

/* ───────────────────────── materials ───────────────────────── */
function makeMaterials() {
  const P = (o) => addGlowHooks(new THREE.MeshPhysicalMaterial(o));
  return {
    gold: P({ color: 0xd6a54b, metalness: 1, roughness: 0.16, clearcoat: 0.6, clearcoatRoughness: 0.08 }),
    champagne: P({ color: 0xe9cf9c, metalness: 1, roughness: 0.38 }),
    burgundy: P({ color: 0x6d0a1c, metalness: 0.55, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.15 }),
    midnight: P({ color: 0x1a2b66, metalness: 0.85, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }),
    pearl: P({ color: 0xf0e8da, metalness: 0.05, roughness: 0.28, sheen: 1, sheenColor: new THREE.Color(0xffe6cc), sheenRoughness: 0.4, iridescence: 0.75, iridescenceIOR: 1.5, clearcoat: 1 }),
    frost: P({ color: 0xdfe9f4, metalness: 0.15, roughness: 0.62, sheen: 0.8, sheenColor: new THREE.Color(0xbfd8ff) }),
    silver: P({ color: 0xdde3ea, metalness: 1, roughness: 0.08 }),
    emerald: P({ color: 0x0c5a3c, metalness: 0.7, roughness: 0.14, clearcoat: 1 }),
    capGold: P({ color: 0xc89a48, metalness: 1, roughness: 0.3 }),
    thread: new THREE.MeshBasicMaterial({ color: 0x6b5a35 }),
    charm: P({ color: 0xf0c56a, metalness: 1, roughness: 0.22, emissive: 0x2a1600, emissiveIntensity: 1 }),
    icicle: addGlowHooks(new THREE.MeshPhysicalMaterial({
      color: 0xd8e6ff, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.32,
      clearcoat: 1, iridescence: 0.4, envMapIntensity: 2.2, flatShading: true,
    })),
  };
}

const BAUBLE_MIX = [
  ['gold', 0.26], ['champagne', 0.13], ['burgundy', 0.16], ['midnight', 0.13],
  ['pearl', 0.12], ['silver', 0.08], ['frost', 0.07], ['emerald', 0.05],
];

/* ───────────────────────── geometry helpers ───────────────────────── */
function starShape(points, outer, inner) {
  const s = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i === 0 ? s.moveTo(x, y) : s.lineTo(x, y);
  }
  s.closePath();
  return s;
}

export function makeStarCharmGeometry() {
  const g = new THREE.ExtrudeGeometry(starShape(5, 1, 0.46), {
    depth: 0.22, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 3, steps: 1, curveSegments: 4,
  });
  g.center();
  g.translate(0, -1.0, 0); // top point at the origin
  g.computeVertexNormals();
  return g;
}

function icicleGeometry() {
  const pts = [
    [0.0, 0], [0.2, -0.015], [0.26, -0.07], [0.22, -0.2], [0.15, -0.42], [0.085, -0.66], [0.03, -0.9], [0.0, -1.0],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 7);
  // a gentle twist for a hand-made crystal look
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
    const a = y * 1.6;
    p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a));
  }
  g.computeVertexNormals();
  return g;
}

/* ───────────────────────── decorations ───────────────────────── */
export function createDecorations(tree, reserved = []) {
  const rng = mulberry32(2412);
  const group = new THREE.Group();
  const M = makeMaterials();

  // fairy lights
  const { lights, wire } = buildFairyLights(rng);
  const lightPoints = fairyLightPoints(lights);
  group.add(lightPoints);
  const wireGeo = new THREE.BufferGeometry().setFromPoints(wire);
  const wireMesh = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(0.32, 0.24, 0.1), transparent: true, opacity: 0.55 }));
  group.add(wireMesh);
  tree.bakeGlow(lights.map((L) => ({ ...L, intensity: L.intensity * (L.inner ? 1.4 : 1) })));

  // ── hangers: choose positions from branch tips
  const tips = tree.tips.slice().sort(() => rng() - 0.5);
  const taken = reserved.map((p) => ({ p, r: 0.75 }));
  const free = (p, r) => taken.every((o) => o.p.distanceTo(p) > o.r + r);
  const hangers = [];
  const targetBaubles = Math.round(150 * Math.max(0.75, QUALITY.density));
  const want = { bauble: targetBaubles, charm: 30, icicle: 22 };
  const have = { bauble: 0, charm: 0, icicle: 0 };
  const kinds = ['bauble', 'bauble', 'bauble', 'charm', 'icicle', 'bauble'];
  for (const tip of tips) {
    const kind = kinds[Math.floor(rng() * kinds.length)];
    if (have[kind] >= want[kind]) continue;
    const t = tip.t;
    if (t > 0.93) continue;
    let size;
    if (kind === 'bauble') size = lerp(0.2, 0.1, t) * (0.82 + rng() * 0.36);
    else if (kind === 'charm') size = lerp(0.13, 0.08, t);
    else size = lerp(0.3, 0.18, t);
    const len = 0.05 + rng() * 0.12;
    const H = tip.p.clone();
    // keep ornaments at the surface of the crown
    const extent = kind === 'bauble' ? size : size * 0.4;
    const cy = H.y - len - extent;
    const Rsurf = treeRadiusAt(cy) * 0.94 + extent * 0.4;
    const rad = Math.hypot(H.x, H.z);
    if (rad < Rsurf) { const k = Rsurf / Math.max(rad, 0.01); H.x *= k; H.z *= k; }
    const center = new THREE.Vector3(H.x, cy, H.z);
    if (!free(center, extent + 0.12)) continue;
    taken.push({ p: center, r: extent + 0.1 });
    let material = kind;
    if (kind === 'bauble') {
      let r = rng(), acc = 0;
      for (const [name, w] of BAUBLE_MIX) { acc += w; if (r <= acc) { material = name; break; } }
      if (material === 'bauble') material = 'gold';
    }
    hangers.push({
      kind, material, H, len, size,
      az: Math.atan2(H.z, H.x), rho: Math.hypot(H.x, H.z),
      thR: 0, thT: 0, vR: 0, vT: 0, phase: rng() * TAU, spin: (rng() - 0.5) * 0.6, reveal: 0,
    });
    have[kind]++;
  }

  // ── instanced meshes per material
  const sphere = new THREE.SphereGeometry(1, 40, 26);
  const cap = new THREE.CylinderGeometry(1, 0.82, 1, 18, 1).translate(0, -0.5, 0);
  const thread = new THREE.CylinderGeometry(1, 1, 1, 4, 1).translate(0, -0.5, 0);
  const charmGeo = makeStarCharmGeometry();
  const icGeo = icicleGeometry();
  const meshes = {};
  const byMat = {};
  for (const h of hangers) (byMat[h.material] ||= []).push(h);
  for (const [name, list] of Object.entries(byMat)) {
    const geo = name === 'charm' ? charmGeo : name === 'icicle' ? icGeo : sphere;
    const mesh = new THREE.InstancedMesh(geo, M[name], list.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    list.forEach((h, i) => { h.mesh = mesh; h.index = i; });
    meshes[name] = mesh;
    group.add(mesh);
  }
  const baubleList = hangers.filter((h) => h.kind === 'bauble');
  const capMesh = new THREE.InstancedMesh(cap, M.capGold, baubleList.length);
  capMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  capMesh.frustumCulled = false;
  baubleList.forEach((h, i) => { h.capIndex = i; });
  const threadMesh = new THREE.InstancedMesh(thread, M.thread, hangers.length);
  threadMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  threadMesh.frustumCulled = false;
  hangers.forEach((h, i) => { h.threadIndex = i; });
  group.add(capMesh, threadMesh);

  // ── bead garlands
  const beadPos = [];
  const beadStrands = 3;
  for (let s = 0; s < beadStrands; s++) {
    const a0 = (s / beadStrands) * TAU + 0.7;
    const turns = 2.2 + rng() * 0.3;
    const yA = 1.2 + rng() * 0.3, yB = 8.6;
    const hook = 0.95 + rng() * 0.2;
    let prev = null, acc = 0;
    const N = 3000;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const y0 = lerp(yA, yB, u);
      const th = a0 - u * turns * TAU;
      const frac = (((a0 - th) / hook) % 1 + 1) % 1;
      const R0 = treeRadiusAt(y0);
      const sag = Math.sin(Math.PI * frac) * 0.32 * (R0 / 4 + 0.3);
      const y = y0 - sag;
      const R = treeRadiusAt(y) * 0.99 + 0.035;
      const p = new THREE.Vector3(Math.cos(th) * R, y, Math.sin(th) * R);
      if (prev) acc += p.distanceTo(prev);
      prev = p;
      if (acc > 0.04 / Math.sqrt(QUALITY.beads)) { acc = 0; beadPos.push(p); }
    }
  }
  const beadGeo = new THREE.IcosahedronGeometry(1, 1);
  const beadMesh = new THREE.InstancedMesh(beadGeo, M.champagne, beadPos.length);
  const pearlIdx = [];
  {
    const m = new THREE.Matrix4();
    beadPos.forEach((p, i) => {
      const pearl = i % 5 === 0;
      const r = pearl ? 0.019 : 0.012;
      m.makeScale(r, r, r).setPosition(p);
      beadMesh.setMatrixAt(i, m);
      if (pearl) pearlIdx.push(i);
    });
    beadMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(beadPos.length * 3).fill(1), 3);
    const pc = new THREE.Color(0xfff4e6);
    pearlIdx.forEach((i) => beadMesh.setColorAt(i, pc));
  }
  group.add(beadMesh);

  // ── a few warm point lights that live in the tree (for ornament highlights)
  const warmLights = [];
  for (let i = 0; i < 4; i++) {
    const L = new THREE.PointLight(0xffb060, 9, 5.5, 1.6);
    const y = lerp(2, 8, i / 3);
    const a = i * 2.1;
    const R = treeRadiusAt(y) * 0.75;
    L.position.set(Math.cos(a) * R, y, Math.sin(a) * R);
    group.add(L);
    warmLights.push(L);
  }

  /* ── per-frame pendulum update ── */
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const DOWN = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const Yaxis = new THREE.Vector3(0, 1, 0);
  const G = 44; // scene units / s²
  function update(dt, time, omega, alpha, revealY) {
    dt = Math.min(dt, 0.05);
    for (const h of hangers) {
      // equilibrium from rotation: centrifugal outward, Euler force against the acceleration
      const eqR = Math.atan((omega * omega * h.rho) / G) * 1.4;
      const eqT = clamp((-alpha * h.rho) / G, -0.6, 0.6) * 1.2 - clamp(omega * 0.05, -0.15, 0.15);
      const amb = 0.045 * Math.sin(time * 0.9 + h.phase) + 0.02 * Math.sin(time * 2.3 + h.phase * 3);
      const k = 38, c = 2.2;
      h.vR += (-(k) * (h.thR - eqR - amb * 0.5) - c * h.vR) * dt;
      h.vT += (-(k) * (h.thT - eqT - amb) - c * h.vT) * dt;
      h.thR += h.vR * dt; h.thT += h.vT * dt;
      const cr = Math.cos(h.az), sr = Math.sin(h.az);
      dir.set(cr * Math.tan(h.thR) - sr * Math.tan(h.thT), -1, sr * Math.tan(h.thR) + cr * Math.tan(h.thT)).normalize();
      q.setFromUnitVectors(DOWN, dir);
      // intro reveal: ornaments bloom in as the light passes them
      const target = h.H.y < revealY && h.H.y > U.uRevealTop.value ? 1 : 0;
      h.reveal += (target - h.reveal) * Math.min(1, dt * 5);
      const rv = h.reveal < 0.001 ? 0.0001 : h.reveal;
      const ext = h.kind === 'bauble' ? h.size : 0;
      // thread
      sc.set(0.0045, h.len + ext * 0.1, 0.0045);
      m4.compose(h.H, q, sc);
      threadMesh.setMatrixAt(h.threadIndex, m4);
      if (h.kind === 'bauble') {
        pos.copy(h.H).addScaledVector(dir, h.len + h.size);
        q2.setFromAxisAngle(Yaxis, h.phase).premultiply(q);
        sc.setScalar(h.size * rv);
        m4.compose(pos, q2, sc);
        h.mesh.setMatrixAt(h.index, m4);
        pos.copy(h.H).addScaledVector(dir, h.len - h.size * 0.08);
        sc.set(h.size * 0.27 * rv, h.size * 0.24 * rv, h.size * 0.27 * rv);
        m4.compose(pos, q, sc);
        capMesh.setMatrixAt(h.capIndex, m4);
      } else {
        pos.copy(h.H).addScaledVector(dir, h.len);
        q2.setFromAxisAngle(Yaxis, h.phase + time * h.spin).premultiply(q);
        sc.setScalar(h.size * rv);
        m4.compose(pos, q2, sc);
        h.mesh.setMatrixAt(h.index, m4);
      }
    }
    for (const mesh of Object.values(meshes)) mesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    threadMesh.instanceMatrix.needsUpdate = true;
    lightPoints.material.uniforms.uChase.value = U.uFinale.value;
  }

  console.info(`[starfall] decorations: ${lights.length} lights, ${hangers.length} hangers, ${beadPos.length} beads`);

  return { group, lights, hangers, update, materials: M, lightPoints, beadMesh, warmLights };
}
