import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { TREE, treeRadiusAt } from '../config.js';
import { GLSL_NOISE, mulberry32, TAU, makeCanvas } from '../util.js';
import { U } from './uniforms.js';
import { addGlowHooks, makeStarCharmGeometry } from './decorations.js';

/*
 * Discoverable decorations. Three families, each with its own reveal:
 *   orb   — hand-blown glass with a tiny living world inside; spins, kindles, shatters to stardust
 *   gift  — wrapped box; the bow unties, ribbons slip away, the lid lifts and light pours out
 *   charm — golden star charm; whirls, flashes, and unfolds into a constellation
 */

/* ───────────────────────── shared textures ───────────────────────── */
function sparkleTexture() {
  const c = makeCanvas(256), g = c.getContext('2d');
  g.translate(128, 128);
  const ray = (len, w, rot) => {
    g.save(); g.rotate(rot);
    const gr = g.createLinearGradient(0, -len, 0, len);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-w, 0); g.lineTo(0, -len); g.lineTo(w, 0); g.lineTo(0, len); g.closePath(); g.fill();
    g.restore();
  };
  ray(126, 5, 0); ray(126, 5, Math.PI / 2); ray(60, 3, Math.PI / 4); ray(60, 3, -Math.PI / 4);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(-40, -40, 80, 80);
  return new THREE.CanvasTexture(c);
}
function auraTexture() {
  const c = makeCanvas(128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
let TEX = null;
const tex = () => (TEX ||= { sparkle: sparkleTexture(), aura: auraTexture() });

/* ───────────────────────── wrapping paper ───────────────────────── */
function star5(g, x, y, r, rot = 0) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.42 : r, a = rot + (i / 10) * TAU - Math.PI / 2;
    i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}
function noise(g, s, alpha, rng) {
  const img = g.getImageData(0, 0, s, s), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (rng() - 0.5) * alpha; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
  g.putImageData(img, 0, 0);
}
function paperTexture(kind) {
  const s = 512, c = makeCanvas(s), g = c.getContext('2d');
  const rng = mulberry32(kind.length * 97);
  if (kind === 'navy-stars') {
    g.fillStyle = '#0f1a40'; g.fillRect(0, 0, s, s); noise(g, s, 14, rng);
    g.fillStyle = '#d9b46a';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const ox = (x + (y % 2) * 0.5) * 64 + 32, oy = y * 64 + 32;
      star5(g, ox % s, oy, 9 + rng() * 3, rng());
    }
    g.fillStyle = 'rgba(230,200,140,.55)';
    for (let i = 0; i < 260; i++) { g.beginPath(); g.arc(rng() * s, rng() * s, rng() * 1.6 + 0.4, 0, TAU); g.fill(); }
  } else if (kind === 'ivory-stripes') {
    g.fillStyle = '#efe4cc'; g.fillRect(0, 0, s, s); noise(g, s, 10, rng);
    g.save(); g.translate(s / 2, s / 2); g.rotate(Math.PI / 4); g.translate(-s, -s);
    for (let x = 0; x < s * 2; x += 46) {
      g.fillStyle = '#c69d52'; g.fillRect(x, 0, 7, s * 2);
      g.fillStyle = '#8a1a2a'; g.fillRect(x + 15, 0, 2.5, s * 2);
      g.fillStyle = 'rgba(198,157,82,.6)'; g.fillRect(x + 22, 0, 1.2, s * 2);
    }
    g.restore();
  } else if (kind === 'velvet') {
    g.fillStyle = '#5c0814'; g.fillRect(0, 0, s, s); noise(g, s, 22, rng);
    g.strokeStyle = 'rgba(220,170,100,.38)'; g.lineWidth = 2;
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      const cx = x * 128 + (y % 2) * 64, cy = y * 128;
      for (let k = 0; k < 4; k++) {
        g.beginPath(); g.ellipse(cx + Math.cos(k * Math.PI / 2) * 18, cy + Math.sin(k * Math.PI / 2) * 18, 16, 9, k * Math.PI / 2, 0, TAU); g.stroke();
      }
      g.beginPath(); g.arc(cx, cy, 4, 0, TAU); g.stroke();
    }
  } else { // emerald-lattice
    g.fillStyle = '#0c4532'; g.fillRect(0, 0, s, s); noise(g, s, 16, rng);
    g.strokeStyle = '#cfa75a'; g.lineWidth = 2.2;
    for (let i = -s; i < s * 2; i += 64) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke();
      g.beginPath(); g.moveTo(i, s); g.lineTo(i + s, 0); g.stroke();
    }
    g.fillStyle = '#f1d79a';
    for (let y = 0; y <= 8; y++) for (let x = 0; x <= 8; x++) { g.beginPath(); g.arc(x * 64, y * 64 + 32 * (x % 2), 3, 0, TAU); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ───────────────────────── orb interiors ───────────────────────── */
function interiorMaterial(kind, tint) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: { uTime: U.uTime, uI: { value: 1 }, uAlpha: { value: 1 }, uTint: { value: new THREE.Color(tint) } },
    vertexShader: /* glsl */ `
      varying vec3 vP; varying vec3 vCam;
      void main(){
        vP = position;
        vCam = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uI, uAlpha; uniform vec3 uTint;
      varying vec3 vP; varying vec3 vCam;
      ${GLSL_NOISE}
      #define KIND_${kind.toUpperCase()}
      void main(){
        float R = length(vP);
        vec3 ro = vP, rd = normalize(vP - vCam);
        float span = 2. * R * max(dot(-rd, normalize(vP)), .1);
        vec3 acc = vec3(0.); float T = 1.;
        const int STEPS = 14;
        for (int i = 0; i < STEPS; i++){
          float t = (float(i) + .5) / float(STEPS) * span;
          vec3 p = (ro + rd * t) / R;   // unit sphere
          if (dot(p, p) > 1.) continue;
          vec3 c = vec3(0.); float dens = 0.;
          #ifdef KIND_NEBULA
            vec3 q = p * 2.2 + vec3(0., uTime * .05, 0.);
            float n = fbm(q + fbm(q * 1.5 + uTime * .03) * 1.4);
            dens = smoothstep(.38, .8, n) * (1. - dot(p, p) * .6);
            c = mix(vec3(1., .14, .3), vec3(.3, .45, 1.), smoothstep(.5, .75, fbm(q * 2. + 4.))) * 2.2;
            float st = step(.975, hash31(floor(p * 18.))) * smoothstep(.22, 0., length(fract(p * 18.) - .5)) * 6.;
            c += vec3(1., .9, .8) * st; dens += st * .05;
          #endif
          #ifdef KIND_AURORA
            float curtain = sin(p.x * 5. + fbm(p * 2. + uTime * .08) * 4. + uTime * .2);
            dens = exp(-curtain * curtain * 6.) * smoothstep(-.6, .3, p.y) * smoothstep(1., .2, p.y);
            c = mix(vec3(.2, 1., .55), vec3(.7, .3, 1.), smoothstep(.2, .8, p.y)) * 2.;
            c += vec3(.7, .85, 1.) * step(.985, hash31(floor(p * 22.))) * smoothstep(.22, 0., length(fract(p * 22.) - .5)) * 5.;
          #endif
          #ifdef KIND_SNOW
            vec3 sp = p; sp.y += uTime * .08;
            vec3 cell = floor(sp * 7.);
            vec3 f = fract(sp * 7.) - .5 - (hash33(cell) - .5) * .5;
            float flake = smoothstep(.13, 0., length(f)) * step(.6, hash31(cell));
            c = vec3(.85, .93, 1.) * flake * 3.;
            float ang = atan(p.y, p.x); float rr = length(p.xy);
            float arm = abs(sin(ang * 3.));
            float glyph = smoothstep(.04, 0., abs(arm * rr - .0) * (1. - smoothstep(.0, .55, rr))) * smoothstep(.12, 0., abs(p.z));
            float branch = smoothstep(.025, 0., abs(fract(rr * 6.) - .5) * .1) * step(arm, .15) * step(rr, .55);
            c += vec3(.75, .9, 1.) * (glyph + branch) * 2.5 * smoothstep(.12, 0., abs(p.z));
            dens = flake * .5 + (glyph + branch) * .3 + .03;
            c += vec3(.1, .2, .5) * .5;
          #endif
          #ifdef KIND_SILVER
            float n = fbm(p * 3. + vec3(uTime * .04));
            vec3 film = .5 + .5 * cos(6.2831 * (n * 1.6 + vec3(0., .33, .67)));
            c = mix(vec3(1., .82, .5), film, .55) * 1.4;
            dens = smoothstep(.6, .95, length(p)) * .9;
            float swirl = sin(atan(p.z, p.x) * 6. + p.y * 8. + n * 4.);
            c += vec3(1., .85, .55) * smoothstep(.92, 1., swirl) * 2.;
          #endif
          float a = clamp(dens * .35, 0., 1.);
          acc += T * c * a;
          T *= 1. - a;
        }
        vec3 base = uTint * .03;
        gl_FragColor = vec4((acc * .42 + base) * uI * uAlpha, uAlpha);
      }`,
  });
}

/* ───────────────────────── builders ───────────────────────── */
function glassShellMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02,
    iridescence: 0.55, iridescenceIOR: 1.4, envMapIntensity: 2.4, specularIntensity: 1,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
}

function shardsMesh(r) {
  const src = new THREE.IcosahedronGeometry(r, 3);
  const p = src.attributes.position;
  const n = p.count;
  const center = new Float32Array(n * 3), axis = new Float32Array(n * 4);
  const rng = mulberry32(8);
  for (let i = 0; i < n; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    const ax = new THREE.Vector3(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
    const rr = rng();
    for (let k = 0; k < 3; k++) { center.set([cx, cy, cz], (i + k) * 3); axis.set([ax.x, ax.y, ax.z, rr], (i + k) * 4); }
  }
  src.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
  src.setAttribute('aAxis', new THREE.BufferAttribute(axis, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uP: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: /* glsl */ `
      attribute vec3 aCenter; attribute vec4 aAxis; uniform float uP;
      varying vec3 vN; varying vec3 vV; varying float vR;
      vec3 rot(vec3 v, vec3 k, float a){ return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
      void main(){
        float p = uP;
        vec3 local = rot(position - aCenter, aAxis.xyz, p * (4. + aAxis.w * 8.));
        vec3 c = aCenter * (1. + p * (1.1 + aAxis.w * 2.6)) + vec3(0., -p * p * .35, 0.);
        vec3 pos = c + local * (1. - p * .7);
        vN = normalize(normalMatrix * rot(normal, aAxis.xyz, p * 6.));
        vec4 mv = modelViewMatrix * vec4(pos, 1.);
        vV = normalize(-mv.xyz);
        vR = aAxis.w;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uP; uniform vec3 uTint; varying vec3 vN; varying vec3 vV; varying float vR;
      void main(){
        float f = pow(1. - abs(dot(normalize(vN), vV)), 2.);
        vec3 irid = .5 + .5 * cos(6.2831 * (f + vR + vec3(0., .33, .67)));
        vec3 c = mix(uTint, irid, .6) * (f * 1.8 + .06) * pow(1. - uP, 2.) * 1.2;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(src, mat);
  mesh.visible = false;
  return mesh;
}

function buildOrb(look) {
  const r = look.size;
  const obj = new THREE.Group();
  const inner = new THREE.Mesh(new THREE.SphereGeometry(r * 0.95, 48, 32), interiorMaterial(look.interior, look.tint));
  const shell = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 40), glassShellMaterial());
  shell.renderOrder = 3;
  const capMat = addGlowHooks(new THREE.MeshPhysicalMaterial({ color: 0xd3a755, metalness: 1, roughness: 0.25 }));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.2, r * 0.22, 24), capMat);
  cap.position.y = r * 0.98;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.09, r * 0.022, 8, 24), capMat);
  ring.position.y = r * 1.15;
  const shards = shardsMesh(r);
  shards.material.uniforms.uTint.value.set(look.tint);
  obj.add(inner, shell, cap, ring, shards);
  return { obj, parts: { inner, shell, cap, ring, shards }, extent: r, top: r * 1.2 };
}

function ribbonMaterial(color) {
  return addGlowHooks(new THREE.MeshPhysicalMaterial({
    color, metalness: 0.25, roughness: 0.34, sheen: 1, sheenRoughness: 0.35, sheenColor: new THREE.Color(0xffffff), clearcoat: 0.35,
  }));
}

function buildBow(w, mat) {
  const bow = new THREE.Group();
  const R = 0.17 * w;
  const loopGeo = new THREE.TorusGeometry(R, 0.012 * w, 10, 40);
  const loops = [];
  for (const s of [-1, 1]) {
    const loop = new THREE.Mesh(loopGeo, mat);
    loop.scale.set(1, 0.72, 3.6);
    loop.position.set(s * R * 0.92, R * 0.58, 0);
    loop.rotation.z = s * -0.42;
    bow.add(loop); loops.push(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055 * w, 16, 12), mat);
  knot.scale.set(1, 0.8, 1.3);
  knot.position.y = 0.03 * w;
  bow.add(knot);
  const tails = [];
  const tailGeo = new THREE.BoxGeometry(0.085 * w, 0.006 * w, 0.34 * w).translate(0, 0, 0.17 * w);
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(tailGeo, mat);
    tail.rotation.set(0.35, s * 0.55 + Math.PI * (s > 0 ? 0 : 1), 0);
    tail.position.y = 0.01 * w;
    bow.add(tail); tails.push(tail);
  }
  bow.rotation.y = Math.PI / 4;
  return { bow, loops, knot, tails };
}

function buildGift(look) {
  const [w, h, d] = look.size;
  const obj = new THREE.Group();
  const paper = paperTexture(look.paper);
  const paperMat = addGlowHooks(new THREE.MeshPhysicalMaterial({ map: paper, roughness: 0.55, metalness: 0.05, clearcoat: 0.25, clearcoatRoughness: 0.3, sheen: 0.4 }));
  const rib = ribbonMaterial(look.ribbon);
  const bodyH = h * 0.8, lidH = h * 0.22, rw = Math.min(w, d) * 0.13;
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, bodyH, d, 4, Math.min(w, h, d) * 0.03), paperMat);
  body.position.y = -h * 0.1;
  const lid = new THREE.Group();
  lid.position.y = h * 0.39;
  const lidBox = new THREE.Mesh(new RoundedBoxGeometry(w * 1.05, lidH, d * 1.05, 4, Math.min(w, h, d) * 0.03), paperMat);
  lid.add(lidBox);
  const bands = [];
  const bA = new THREE.Mesh(new THREE.BoxGeometry(w + 0.012, bodyH + 0.004, rw), rib);
  const bB = new THREE.Mesh(new THREE.BoxGeometry(rw, bodyH + 0.004, d + 0.012), rib);
  bA.position.y = bB.position.y = body.position.y;
  const lA = new THREE.Mesh(new THREE.BoxGeometry(w * 1.05 + 0.014, lidH + 0.014, rw), rib);
  const lB = new THREE.Mesh(new THREE.BoxGeometry(rw, lidH + 0.014, d * 1.05 + 0.014), rib);
  lid.add(lA, lB);
  bands.push(bA, bB);
  const bow = buildBow(Math.min(w, d) * 1.1, rib);
  bow.bow.position.y = lidH / 2 + 0.004;
  lid.add(bow.bow);
  // warm light that pours out when opened
  const glowLight = new THREE.PointLight(0xffc070, 0, 6, 1.5);
  glowLight.position.y = h * 0.2;
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(w * 0.32, w * 0.42, 1, 32, 1, true).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uI: { value: 0 }, uTime: U.uTime },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform float uI, uTime; varying vec2 vUv;
        void main(){ float a = (1. - vUv.y) * (1. - vUv.y) * uI * (.7 + .3 * sin(vUv.x * 40. + uTime * 3.)); gl_FragColor = vec4(vec3(1., .78, .45) * a * 1.5, 1.); }`,
    })
  );
  beam.position.y = h * 0.25;
  beam.scale.set(1, 0.001, 1);
  beam.visible = false;
  obj.add(body, bA, bB, lid, glowLight, beam);
  return { obj, parts: { body, lid, lidBox, bands, lidBands: [lA, lB], bow, glowLight, beam }, extent: Math.max(w, h, d) * 0.62, top: h * 0.5, dims: [w, h, d] };
}

let CHARM_GEO = null;
function buildCharm(look) {
  const obj = new THREE.Group();
  CHARM_GEO ||= makeStarCharmGeometry();
  const mat = addGlowHooks(new THREE.MeshPhysicalMaterial({
    color: 0xf2c766, metalness: 1, roughness: 0.18, emissive: 0x3a2000, emissiveIntensity: 1, clearcoat: 1, iridescence: 0.2,
  }));
  const star = new THREE.Mesh(CHARM_GEO, mat);
  star.scale.setScalar(look.size);
  star.position.y = look.size; // centre the star on the group's origin
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(look.size * 0.32, 0), new THREE.MeshPhysicalMaterial({
    color: look.glow, emissive: look.glow, emissiveIntensity: 1.6, metalness: 0, roughness: 0.05, clearcoat: 1, flatShading: true,
  }));
  gem.position.z = look.size * 0.26;
  obj.add(star, gem);
  return { obj, parts: { star, gem, mat }, extent: look.size, top: look.size };
}

/* ───────────────────────── constellations ───────────────────────── */
const CONSTELLATIONS = {
  gemini: {
    stars: [[-0.3, 0.95], [0.12, 0.88], [-0.36, 0.42], [0.0, 0.4], [-0.46, -0.05], [0.08, -0.02], [-0.6, -0.5], [0.16, -0.55], [-0.12, -0.62], [0.45, -0.4], [-0.75, 0.25], [0.42, 0.55]],
    lines: [[0, 2], [2, 4], [4, 6], [1, 3], [3, 5], [5, 7], [2, 3], [4, 8], [5, 9], [2, 10], [3, 11], [0, 1]],
  },
  bethlehem: (() => {
    const stars = [[0, 0]], lines = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 2, r = i % 2 ? 0.55 : 1.0;
      stars.push([Math.cos(a) * r, Math.sin(a) * r]);
      lines.push([0, i + 1]);
    }
    for (let i = 0; i < 8; i++) lines.push([i + 1, ((i + 1) % 8) + 1]);
    return { stars, lines };
  })(),
};

function buildConstellation(kind, color) {
  const def = CONSTELLATIONS[kind];
  const n = def.stars.length;
  const pos = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const ptsMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uPixel: U.uPixel, uA: { value: 0 }, uCol: { value: new THREE.Color(color).multiplyScalar(3) } },
    vertexShader: `uniform float uPixel; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(20. * uPixel * 18. / max(-mv.z, .5), 90. * uPixel); }`,
    fragmentShader: `uniform float uA; uniform vec3 uCol; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p)*2.; float a = exp(-d*d*14.) + (exp(-abs(p.x)*40.) + exp(-abs(p.y)*40.)) * exp(-d*2.) * .5; gl_FragColor = vec4(uCol * a * uA, 1.); }`,
  });
  const points = new THREE.Points(g, ptsMat);
  points.renderOrder = 30;
  const lpos = new Float32Array(def.lines.length * 6);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false });
  const lines = new THREE.LineSegments(lg, lineMat);
  lines.renderOrder = 29;
  const group = new THREE.Group();
  group.add(lines, points);
  group.visible = false;
  return {
    group,
    set(spread, drawn, alpha) {
      def.stars.forEach(([x, y], i) => pos.set([x * spread, y * spread, 0], i * 3));
      g.attributes.position.needsUpdate = true;
      const nl = def.lines.length;
      def.lines.forEach(([a, b], i) => {
        const k = Math.min(1, Math.max(0, drawn * nl - i));
        const [ax, ay] = def.stars[a], [bx, by] = def.stars[b];
        lpos.set([ax * spread, ay * spread, 0, (ax + (bx - ax) * k) * spread, (ay + (by - ay) * k) * spread, 0], i * 6);
      });
      lg.attributes.position.needsUpdate = true;
      ptsMat.uniforms.uA.value = alpha;
      lineMat.opacity = alpha * 0.9;
    },
  };
}

/* ───────────────────────── the item class ───────────────────────── */
const _wp = new THREE.Vector3();
class Interactive {
  constructor(def, index) {
    this.def = def;
    this.id = def.id;
    this.kind = def.kind;
    this.index = index;
    this.hover = 0;          // 0..1 smoothed
    this.hoverTarget = 0;
    this.busy = false;
    this.visited = false;
    this.phase = index * 1.37;
    const b = def.kind === 'orb' ? buildOrb(def.look) : def.kind === 'gift' ? buildGift(def.look) : buildCharm(def.look);
    Object.assign(this, b);
    this.root = new THREE.Group();          // anchor (hang point or floor spot)
    this.root.add(this.obj);
    const glow = def.look.glow ?? '#ffd08a';
    this.aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex().aura, color: new THREE.Color(glow), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.2 }));
    this.aura.scale.setScalar(this.extent * 4);
    this.aura.renderOrder = 2;
    this.obj.add(this.aura);
    this.glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex().sparkle, color: new THREE.Color(2.5, 2.2, 1.7), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: false, opacity: 0 }));
    this.glint.renderOrder = 12;
    this.obj.add(this.glint);
    if (def.kind === 'charm') {
      this.constellation = buildConstellation(def.look.constellation, def.look.glow);
    }
  }

  /** Place on the tree (tree-local) or on the floor (world). */
  place(treeGroup, scene) {
    const p = this.def.place;
    if (p.on === 'tree') {
      const yC = TREE.baseY + p.t * TREE.H;
      const R = treeRadiusAt(yC);
      const len = 0.12;
      const out = R * 0.93 + this.extent * 0.55;
      const H = new THREE.Vector3(Math.cos(p.az) * out, yC + this.top + len, Math.sin(p.az) * out);
      this.root.position.copy(H);
      this.obj.position.set(0, -(this.top + len), 0);
      // thread up into the branches
      const tg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.25, 0), new THREE.Vector3(0, -len - 0.02, 0)]);
      this.thread = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0x9c8250 }));
      this.root.add(this.thread);
      treeGroup.add(this.root);
      this.parent = treeGroup;
      this.onTree = true;
    } else {
      const h = this.dims ? this.dims[1] : this.extent;
      this.root.position.set(Math.cos(p.az) * p.r, h / 2 + 0.005, Math.sin(p.az) * p.r);
      this.root.rotation.y = -p.az + Math.PI / 2 + (this.index % 2 ? 0.35 : -0.3);
      scene.add(this.root);
      this.parent = scene;
      this.onTree = false;
    }
    this.home = { pos: this.obj.position.clone(), quat: this.obj.quaternion.clone(), scale: this.obj.scale.clone() };
  }

  /** Centre of the object in world space. */
  worldCenter(out) {
    return this.obj.getWorldPosition(out);
  }

  update(dt, time) {
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 8);
    const h = this.hover;
    // opening sequence: appear only once the light has climbed past
    const wy = this.root.getWorldPosition(_wp).y - (this.onTree ? this.top : 0);
    this.revealK = (this.revealK ?? 0) + ((wy < U.uReveal.value && wy > U.uRevealTop.value ? 1 : 0) - (this.revealK ?? 0)) * Math.min(1, dt * 5);
    this.root.visible = this.revealK > 0.01 || this.busy;
    if (!this.busy) {
      // a soft pendulum for hanging items
      if (this.onTree) {
        this.obj.rotation.z = Math.sin(time * 0.8 + this.phase) * 0.06;
        this.obj.rotation.x = Math.sin(time * 0.6 + this.phase * 2) * 0.05;
        if (this.kind === 'charm') this.obj.rotation.y = Math.sin(time * 0.5 + this.phase) * 0.9;
        if (this.kind === 'orb') this.obj.rotation.y = time * 0.15 + this.phase;
      }
      this.obj.scale.setScalar((1 + h * 0.08) * Math.max(0.001, this.revealK));
    }
    // invitation: a sparkle every few seconds, brighter while hovered
    const cycle = (time * 0.18 + this.phase * 0.31) % 1;
    const glintA = Math.pow(Math.max(0, Math.sin(Math.min(1, cycle / 0.08) * Math.PI)), 2) * (this.busy ? 0 : 1);
    const hovGl = h * (0.6 + 0.4 * Math.sin(time * 5));
    this.glint.material.opacity = Math.max(glintA, hovGl * 0.8);
    const gs = this.extent * (1.2 + glintA * 1.4 + h * 1.6);
    this.glint.scale.setScalar(gs);
    this.glint.material.rotation = time * 0.6 + this.phase;
    this.glint.position.set(this.extent * 0.45, this.extent * 0.4, this.extent * 0.3);
    if (!this.busy) this.aura.material.opacity = 0.07 + h * 0.5 + 0.03 * Math.sin(time * 1.7 + this.phase);
    if (this.kind === 'orb' && !this.busy) this.parts.inner.material.uniforms.uI.value = 1 + h * 0.9;
    if (this.kind === 'charm' && !this.busy) this.parts.gem.material.emissiveIntensity = 1.6 + h * 3;
    if (this.kind === 'gift' && !this.busy) this.parts.glowLight.intensity = h * 3;
  }

  /** Restore every part to its wrapped / whole state. */
  resetParts() {
    const P = this.parts;
    if (this.kind === 'orb') {
      P.shell.visible = true; P.shards.visible = false; P.shards.material.uniforms.uP.value = 0;
      P.inner.scale.setScalar(1); P.inner.visible = true; P.cap.visible = P.ring.visible = true;
      P.inner.material.uniforms.uI.value = 1;
      P.inner.material.uniforms.uAlpha.value = 1;
      this.obj.rotation.set(0, 0, 0);
    } else if (this.kind === 'gift') {
      P.lid.position.set(0, this.dims[1] * 0.39, 0); P.lid.rotation.set(0, 0, 0); P.lid.visible = true;
      P.bands.forEach((b) => { b.visible = true; b.scale.set(1, 1, 1); });
      P.lidBands.forEach((b) => { b.visible = true; b.scale.set(1, 1, 1); });
      P.bow.bow.visible = true; P.bow.bow.scale.setScalar(1); P.bow.bow.rotation.set(0, Math.PI / 4, 0);
      P.bow.loops.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * -0.42; l.scale.set(1, 0.72, 3.6); });
      P.glowLight.intensity = 0; P.beam.visible = false; P.beam.scale.set(1, 0.001, 1); P.beam.material.uniforms.uI.value = 0;
    } else {
      P.star.visible = true; P.gem.visible = true; P.star.rotation.set(0, 0, 0);
      if (this.constellation) this.constellation.group.visible = false;
    }
    this.aura.visible = true;
    this.aura.material.opacity = 0;
  }
}

/* ───────────────────────── reveal choreography ───────────────────────── */
function bezier(a, b, c, t, out) {
  const u = 1 - t;
  return out.set(u * u * a.x + 2 * u * t * b.x + t * t * c.x, u * u * a.y + 2 * u * t * b.y + t * t * c.y, u * u * a.z + 2 * u * t * b.z + t * t * c.z);
}

export function createInteractives(scene, treeGroup, items, fx) {
  // a soft key light that rises while an item is presented to the viewer
  const stageLight = new THREE.PointLight(0xffe2b8, 0, 9, 1.2);
  const stageFill = new THREE.PointLight(0x9fb4ff, 0, 9, 1.4);
  scene.add(stageLight, stageFill);
  const list = items.map((def, i) => new Interactive(def, i));
  list.forEach((it) => it.place(treeGroup, scene));
  scene.updateMatrixWorld(true);

  /** Reserved positions (tree-local) so ordinary ornaments keep their distance. */
  const reserved = list.filter((i) => i.onTree).map((i) => i.root.position.clone().add(i.home.pos));

  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  /** Fly the item to the viewer and open it. Calls onOpen when the card should appear. */
  function reveal(item, camera, onOpen) {
    item.busy = true;
    item.hoverTarget = 0;
    const obj = item.obj;
    scene.attach(obj);
    if (item.thread) item.thread.visible = false;
    const start = obj.position.clone();
    const startQ = obj.quaternion.clone();
    const startS = obj.scale.x;
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const end = camera.position.clone().addScaledVector(fwd, 4.3);
    end.y -= 0.08;
    const ctrl = start.clone().lerp(end, 0.5);
    ctrl.y += 1.4;
    ctrl.addScaledVector(fwd, -1.2);
    const want = item.kind === 'gift' ? 0.46 : item.kind === 'orb' ? 0.48 : 0.42;
    const endS = want / item.extent;
    const endQ = camera.quaternion.clone();
    if (item.kind === 'gift') endQ.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, -0.55, 0)));
    const st = { t: 0 };
    const tl = gsap.timeline();
    item.timeline = tl;
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    stageLight.position.copy(end).addScaledVector(fwd, -2.2).addScaledVector(right, 1.6).addScaledVector(upv, 1.4);
    stageFill.position.copy(end).addScaledVector(fwd, -1.5).addScaledVector(right, -2).addScaledVector(upv, -0.4);
    tl.to(item.aura.material, { opacity: 0, duration: 0.5 }, 0)
      .to(item.glint.material, { opacity: 0, duration: 0.3 }, 0)
      .to(stageLight, { intensity: 14, duration: 1.2, ease: 'power1.inOut' }, 0.2)
      .to(stageFill, { intensity: 6, duration: 1.2, ease: 'power1.inOut' }, 0.2);
    const color = item.def.look.glow ?? '#ffd08a';
    tl.to(st, {
      t: 1, duration: 1.35, ease: 'power2.inOut',
      onUpdate: () => {
        bezier(start, ctrl, end, st.t, obj.position);
        obj.quaternion.slerpQuaternions(startQ, endQ, st.t);
        obj.scale.setScalar(startS + (endS - startS) * st.t);
        if (Math.random() < 0.9) fx.burst.emit(obj.position, 3, { speed: 0.4, life: 1.4, size: 1.6, colors: [color, '#ffe7b8'], gravity: 0.1, intensity: 1.8 });
      },
    });
    const P = item.parts;
    const at = 1.35;
    if (item.kind === 'gift') {
      const [w, h] = item.dims;
      tl.to(P.bow.bow.rotation, { y: Math.PI / 4 + 3.5, duration: 0.9, ease: 'power2.in' }, at)
        .to(P.bow.loops.map((l) => l.scale), { x: 0.05, y: 0.05, duration: 0.6, ease: 'power2.in' }, at + 0.25)
        .to(P.bow.bow.scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.5, ease: 'back.in(2)' }, at + 0.5)
        .to([...P.bands, ...P.lidBands].map((b) => b.scale), { x: 1.25, z: 1.25, y: 1.02, duration: 0.45, ease: 'power2.out' }, at + 0.55)
        .add(() => [...P.bands, ...P.lidBands].forEach((b) => (b.visible = false)), at + 0.98)
        .add(() => {
          fx.burst.emit(obj.localToWorld(tmp.set(0, h * 0.5, 0)), 60, { speed: 1.2, life: 1.2, size: 1.8, colors: [item.def.look.ribbon, '#ffe7b8'], intensity: 2 });
        }, at + 0.95)
        .to(P.lid.position, { y: h * 0.39 + h * 0.9, duration: 1.1, ease: 'power3.out' }, at + 1.0)
        .to(P.lid.rotation, { x: -0.9, z: 0.35, duration: 1.1, ease: 'power2.out' }, at + 1.0)
        .to(P.lid.position, { z: -h * 0.8, duration: 1.1, ease: 'power1.in' }, at + 1.0)
        .add(() => {
          P.beam.visible = true;
          const top = obj.localToWorld(tmp.set(0, h * 0.35, 0));
          const up = tmp2.set(0, 1, 0).applyQuaternion(obj.quaternion);
          fx.burst.emit(top, 360, { speed: 2.6, life: 2.4, size: 2.0, dir: up, spread: 0.55, drag: 1.4, gravity: -0.25, intensity: 1.2, radius: w * 0.15 });
          fx.burst.emit(top, 120, { speed: 0.6, life: 3, size: 3.2, radius: w * 0.3, gravity: 0.15, intensity: 1.2 });
        }, at + 1.05)
        .to(P.glowLight, { intensity: 16, duration: 0.6, ease: 'power2.out' }, at + 1.05)
        .to(P.beam.scale, { y: 4, duration: 1.2, ease: 'power2.out' }, at + 1.05)
        .to(P.beam.material.uniforms.uI, { value: 1.4, duration: 0.5 }, at + 1.05)
        .add(() => onOpen(), at + 1.55);
    } else if (item.kind === 'orb') {
      tl.to(obj.rotation, { y: '+=' + TAU * 1.5, duration: 1.4, ease: 'power2.in' }, at)
        .to(P.inner.material.uniforms.uI, { value: 2.4, duration: 1.2, ease: 'power2.in' }, at)
        .add(() => {
          P.shell.visible = false; P.cap.visible = false; P.ring.visible = false;
          P.shards.visible = true;
          const c = obj.position;
          fx.burst.emit(c, 480, { speed: 3.2, life: 2.6, size: 2.0, radius: item.extent * endS * 0.6, colors: [item.def.look.tint, item.def.look.glow, '#ffffff', '#ffe2a8'], drag: 1.3, gravity: -0.1, intensity: 1.2 });
          fx.burst.emit(c, 120, { speed: 0.5, life: 3.4, size: 2.8, radius: item.extent * endS, colors: [item.def.look.glow, '#ffffff'], gravity: 0.08, intensity: 1.6 });
        }, at + 1.25)
        .to(P.shards.material.uniforms.uP, { value: 1, duration: 1.8, ease: 'power2.out' }, at + 1.25)
        .to(P.inner.scale, { x: 1.18, y: 1.18, z: 1.18, duration: 0.5, ease: 'power2.out' }, at + 1.25)
        .to(P.inner.material.uniforms.uAlpha, { value: 0, duration: 0.6, ease: 'power2.in' }, at + 1.25)
        .to(item.aura.material, { opacity: 0, duration: 0.6 }, at + 1.3)
        .add(() => onOpen(), at + 1.6);
    } else {
      const C = item.constellation;
      const spread = { s: 0.05, d: 0, a: 0 };
      const SPREAD = 1.15;
      tl.to(obj.rotation, { y: '+=' + TAU * 2.5, duration: 1.3, ease: 'power3.in' }, at)
        .to(P.mat, { emissiveIntensity: 5, duration: 1.2, ease: 'power2.in' }, at)
        .add(() => {
          P.star.visible = false; P.gem.visible = false;
          scene.add(C.group);
          C.group.position.copy(obj.position);
          C.group.quaternion.copy(camera.quaternion);
          C.group.visible = true;
          fx.burst.emit(obj.position, 380, { speed: 3.6, life: 2.2, size: 2.0, colors: [item.def.look.glow, '#ffffff', '#ffe2a8'], drag: 1.6, intensity: 1.3, radius: 0.15 });
          if (item.def.look.constellation === 'gemini') {
            // meteors radiating from near Castor
            const rad = obj.localToWorld(tmp.set(0, 0, 0)).clone();
            for (let k = 0; k < 26; k++) {
              const a = Math.random() * TAU;
              const d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).applyQuaternion(camera.quaternion);
              fx.burst.emit(rad.clone().addScaledVector(d, 0.3 + Math.random()), 14, { speed: 5, life: 0.9, size: 1.4, dir: d.multiplyScalar(2), spread: 0.03, drag: 0.4, gravity: 0, colors: ['#cfe0ff', '#ffffff'], intensity: 1.6 });
            }
          }
        }, at + 1.3)
        .to(spread, { s: SPREAD, a: 1, duration: 0.9, ease: 'power3.out', onUpdate: () => C.set(spread.s, spread.d, spread.a) }, at + 1.3)
        .to(spread, { d: 1, duration: 1.1, ease: 'power1.inOut', onUpdate: () => C.set(spread.s, spread.d, spread.a) }, at + 1.75)
        .to(item.aura.material, { opacity: 0, duration: 0.6 }, at + 1.3)
        .add(() => onOpen(), at + 2.15);
    }
    return tl;
  }

  /** Fade the opened object away as the card takes over. */
  function settle(item) {
    const obj = item.obj;
    gsap.to([stageLight, stageFill], { intensity: 0, duration: 1.4, delay: 0.3 });
    const s0 = obj.scale.x;
    gsap.to(obj.scale, { x: s0 * 0.001, y: s0 * 0.001, z: s0 * 0.001, duration: 0.9, delay: 0.25, ease: 'power2.in' });
    if (item.constellation) {
      const C = item.constellation, st = { a: 1 };
      gsap.to(st, { a: 0, duration: 1.2, delay: 0.4, onUpdate: () => C.set(1.15, 1, st.a), onComplete: () => (C.group.visible = false) });
    }
  }

  /** Re-form the item before the viewer and send it home to its branch. */
  function giveBack(item, camera, onDone) {
    const obj = item.obj;
    item.resetParts();
    const fwd = camera.getWorldDirection(new THREE.Vector3());
    const startPos = camera.position.clone().addScaledVector(fwd, 4.3);
    obj.position.copy(startPos);
    obj.scale.setScalar(0.001);
    const homeWorld = new THREE.Vector3(), homeQuat = new THREE.Quaternion(), homeScale = new THREE.Vector3();
    const ghost = new THREE.Object3D();
    item.root.add(ghost);
    ghost.position.copy(item.home.pos); ghost.quaternion.copy(item.home.quat); ghost.scale.copy(item.home.scale);
    ghost.updateWorldMatrix(true, false);
    ghost.matrixWorld.decompose(homeWorld, homeQuat, homeScale);
    item.root.remove(ghost);
    const ctrl = startPos.clone().lerp(homeWorld, 0.5);
    ctrl.y += 1.0;
    const startQ = obj.quaternion.clone();
    const st = { t: 0, s: 0 };
    const color = item.def.look.glow ?? '#ffd08a';
    gsap.timeline({
      onComplete: () => {
        item.root.attach(obj);
        obj.position.copy(item.home.pos); obj.quaternion.copy(item.home.quat); obj.scale.copy(item.home.scale);
        if (item.thread) item.thread.visible = true;
        item.busy = false;
        item.visited = true;
        fx.burst.emit(obj.getWorldPosition(tmp), 40, { speed: 0.8, life: 1.2, size: 1.6, colors: [color, '#fff1d0'], intensity: 2 });
        onDone && onDone();
      },
    })
      .to(st, { s: 1, duration: 0.45, ease: 'back.out(2)', onUpdate: () => obj.scale.setScalar(Math.max(0.001, st.s * 0.5)) })
      .to(st, {
        t: 1, duration: 1.2, ease: 'power2.inOut',
        onUpdate: () => {
          bezier(startPos, ctrl, homeWorld, st.t, obj.position);
          obj.quaternion.slerpQuaternions(startQ, homeQuat, st.t);
          obj.scale.setScalar(0.5 + (homeScale.x - 0.5) * st.t);
          if (Math.random() < 0.6) fx.burst.emit(obj.position, 2, { speed: 0.3, life: 1, size: 1.3, colors: [color], intensity: 1.5 });
        },
      });
  }

  return {
    list, reserved, reveal, settle, giveBack,
    update(dt, time) { list.forEach((i) => i.update(dt, time)); },
  };
}
