import * as THREE from 'three';
import { GLSL_NOISE, mulberry32, TAU, lerp } from '../util.js';
import { U } from './uniforms.js';
import { QUALITY } from '../config.js';

/*
 * The living galaxy around the tree:
 *  sky dome with evolving nebulae and a procedural star field,
 *  a spiral galaxy of ~30k particles, a near star layer for parallax,
 *  a glittering dark floor with a warm pool of light, drifting low mist.
 */

const skyFrag = /* glsl */ `
  uniform float uTime, uFinale, uDim;
  varying vec3 vDir;
  ${GLSL_NOISE}
  float starLayer(vec3 d, float scale, float thresh, float tw){
    vec3 p = d * scale;
    vec3 i = floor(p), f = fract(p);
    vec3 r = hash33(i);
    vec3 c = r * .8 + .1;
    float dist = length(f - c);
    float on = step(thresh, hash31(i + 17.));
    float b = pow(hash31(i + 3.), 6.);
    float twinkle = .65 + .35 * sin(uTime * (1. + r.x * 3.) * tw + r.y * 40.);
    return on * smoothstep(.06 + b * .05, 0., dist) * (.35 + b * 2.4) * twinkle;
  }
  void main(){
    vec3 d = normalize(vDir);
    float h = d.y;
    // base gradient — deep navy, a touch lighter toward the horizon
    vec3 col = mix(vec3(.004, .008, .03), vec3(.012, .026, .085), smoothstep(-.25, .25, h));
    col = mix(col, vec3(.006, .012, .045), smoothstep(.35, .95, h));
    // nebulae: domain-warped fbm, slowly evolving
    vec3 q = d * 2.2 + vec3(uTime * .004, 0., uTime * .003);
    vec3 w = vec3(fbm(q + 3.1), fbm(q + 7.7), fbm(q + 11.3));
    float n = fbm(q * 1.4 + w * 1.6);
    float n2 = fbm(q * 3.1 - w * 1.2 + 5.);
    float sideMask = smoothstep(.04, .5, abs(d.x)) * .9 + .2 + smoothstep(.2, .6, d.y) * .3;
    float cloud = smoothstep(.38, .8, n) * sideMask * (.6 + .8 * fbm(d * .9 + 13.));
    vec3 blue = vec3(.06, .16, .55), cyan = vec3(.08, .32, .7), violet = vec3(.28, .12, .5), rose = vec3(.45, .14, .38);
    vec3 neb = mix(blue, cyan, smoothstep(.4, .8, n2));
    neb = mix(neb, violet, smoothstep(.55, .9, w.x) * .8);
    neb = mix(neb, rose, smoothstep(.72, .95, w.y) * (.35 + uFinale * .6));
    col += neb * cloud * (.55 + uFinale * .7);
    // dark dust lanes
    col *= 1. - smoothstep(.55, .8, fbm(q * 2.3 + 20.)) * .45 * cloud;
    // milky band
    float band = exp(-pow(dot(d, normalize(vec3(.35, .9, -.25))) / .22, 2.));
    col += vec3(.05, .07, .16) * band * smoothstep(.3, .8, fbm(d * 6. + 2.)) * 1.2;
    // stars
    float s = starLayer(d, 180., .55, 1.) + starLayer(d, 420., .45, 1.7) * .6 + starLayer(d, 70., .86, .6) * 1.6;
    vec3 starCol = mix(vec3(.75, .85, 1.), vec3(1., .88, .7), hash31(floor(d * 180.)));
    col += starCol * s * (1. + uFinale);
    col *= 1. - uDim * .35;
    gl_FragColor = vec4(col, 1.);
  }`;

function createSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTime: U.uTime, uFinale: U.uFinale, uDim: U.uDim },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_Position = p.xyww; }`,
    fragmentShader: skyFrag,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(400, 64, 32), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

/* spiral galaxy, as in the concept art's upper right */
function createGalaxy() {
  const rng = mulberry32(31);
  const N = Math.round(32000 * (QUALITY.sky ? 1 : 0.5));
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const core = new THREE.Color(1.0, 0.86, 0.7), arm = new THREE.Color(0.45, 0.55, 1.0), pink = new THREE.Color(0.85, 0.45, 0.95), dust = new THREE.Color(0.3, 0.38, 0.9);
  const c = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const r = Math.pow(rng(), 1.6);
    const armIdx = Math.floor(rng() * 2);
    const theta = armIdx * Math.PI + r * 9.0 + (rng() - 0.5) * (0.5 + (1 - r) * 0.8);
    const scatter = (rng() - 0.5) * 0.12 * (0.3 + r);
    const x = Math.cos(theta) * (r + scatter), z = Math.sin(theta) * (r + scatter);
    const y = (rng() - 0.5) * 0.06 * (1 - r * 0.7);
    pos.set([x, y, z], i * 3);
    c.copy(core).lerp(arm, Math.min(1, r * 1.6));
    if (rng() < 0.08) c.copy(pink);
    if (rng() < 0.1) c.copy(dust);
    const b = (1 - r) * 1.2 + 0.25;
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
    size[i] = rng() < 0.015 ? 3.2 : 0.6 + rng() * 1.2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPixel: U.uPixel, uFinale: U.uFinale, uDim: U.uDim },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uTime, uPixel, uFinale; varying vec3 vC;
      void main(){
        vC = color * (1. + uFinale * 1.4);
        float r = length(position.xz);
        float a = uTime * (.02 + uFinale * .12) / (.2 + r);
        vec3 p = vec3(position.x * cos(a) - position.z * sin(a), position.y, position.x * sin(a) + position.z * cos(a));
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = aSize * uPixel * 2.4;
      }`,
    fragmentShader: `uniform float uDim; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = exp(-d*d*4.); gl_FragColor = vec4(vC * a * .16 * (1. - uDim * .4), 1.); }`,
    vertexColors: true,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  // a soft glow behind the galaxy core
  const glowTex = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const gg = cv.getContext('2d');
    const gr = gg.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,235,220,.9)'); gr.addColorStop(0.15, 'rgba(190,170,255,.35)'); gr.addColorStop(0.5, 'rgba(80,90,220,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    gg.fillStyle = gr; gg.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 }));
  glow.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group();
  grp.add(glow, pts);
  grp.position.set(52, 46, -150);
  grp.scale.setScalar(26);
  grp.rotation.set(1.05, 0.3, -0.5);
  return { group: grp, glow };
}

/* near stars: true 3D points for parallax when the camera moves */
function createNearStars() {
  const rng = mulberry32(9);
  const N = 2600;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = rng() * 2 - 1, a = rng() * TAU, r = lerp(60, 160, rng());
    const s = Math.sqrt(1 - u * u);
    pos.set([Math.cos(a) * s * r, u * r * 0.8 + 10, Math.sin(a) * s * r], i * 3);
    const warm = rng();
    col.set(warm < 0.3 ? [1, 0.85, 0.65] : warm < 0.7 ? [0.8, 0.88, 1] : [0.65, 0.75, 1], i * 3);
    sz[i] = Math.pow(rng(), 4) * 4 + 0.8;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    uniforms: { uTime: U.uTime, uPixel: U.uPixel, uFinale: U.uFinale },
    vertexShader: /* glsl */ `
      attribute float aSize; uniform float uTime, uPixel, uFinale; varying vec3 vC; varying float vT;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        float tw = .6 + .4 * sin(uTime * (1.3 + fract(position.x) * 2.) + position.z);
        vC = color * tw * (1. + uFinale);
        gl_PointSize = aSize * uPixel * 1.6;
      }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p)*2.; float a = exp(-d*d*9.) + (exp(-abs(p.x)*40.) + exp(-abs(p.y)*40.)) * exp(-d*3.) * .25; gl_FragColor = vec4(vC * a, 1.); }`,
  });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return p;
}

/* the floor: dark, faintly reflective, glittering — a warm pool beneath the tree */
function createGround() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uFinale: U.uFinale, uSpin: U.uSpin, uLightsOn: U.uLightsOn },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uFinale, uSpin, uLightsOn; varying vec3 vW;
      ${GLSL_NOISE}
      void main(){
        float r = length(vW.xz);
        vec3 V = normalize(cameraPosition - vW);
        // base: deep blue-black with soft mist variation
        float mist = fbm(vec3(vW.xz * .12, uTime * .02));
        vec3 col = vec3(.004, .007, .022) + vec3(.01, .02, .055) * mist;
        // warm pool reflected from the tree
        float pool = exp(-r * r / 50.) + exp(-r * r / 12.) * .8;
        col += vec3(1., .6, .26) * pool * .2 * uLightsOn * (1. + uFinale * 1.2);
        col *= 1. - .55 * exp(-r * r / 7.);  // contact darkness beneath the skirt
        // glitter: tiny cells that flash as the view angle changes
        vec2 cell = floor(vW.xz * 22.);
        vec2 f = fract(vW.xz * 22.) - .5;
        float h = hash31(vec3(cell, 3.));
        float h2 = hash31(vec3(cell, 9.));
        float sparkle = smoothstep(.14, 0., length(f + (h2 - .5) * .5)) * step(.8, h);
        float flash = pow(max(sin(uTime * (1. + h2 * 2.) + h * 60. + V.x * 30. + V.z * 20. + uSpin * 6.), 0.), 18.);
        float near = exp(-r * r / 70.);
        vec3 gcol = mix(vec3(.7, .8, 1.), vec3(1., .78, .42), near);
        col += gcol * sparkle * flash * (near * 3.5 + .5) * (1. + uFinale * 2.);
        // reflected sky glow toward the horizon (fresnel)
        float fres = pow(1. - abs(V.y), 4.);
        col += vec3(.01, .018, .05) * fres;
        float alpha = smoothstep(38., 12., r);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(48, 96), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -5;
  return mesh;
}

/* low mist banks drifting near the floor */
function createMist() {
  const tex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const grp = new THREE.Group();
  const rng = mulberry32(4);
  const list = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(0.18, 0.26, 0.55), transparent: true, depthWrite: false, opacity: 0.045, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    const a = rng() * TAU, r = lerp(3, 14, rng());
    s.position.set(Math.cos(a) * r, 0.2 + rng() * 0.8, Math.sin(a) * r - 1);
    s.scale.set(lerp(6, 14, rng()), lerp(1.5, 3, rng()), 1);
    list.push({ s, a, r, sp: (rng() - 0.5) * 0.02 });
    grp.add(s);
  }
  return {
    group: grp,
    update(time) {
      for (const o of list) {
        const a = o.a + time * o.sp;
        o.s.position.x = Math.cos(a) * o.r;
        o.s.position.z = Math.sin(a) * o.r - 1;
      }
    },
  };
}

/** Environment map for reflections: nebula sky + warm bokeh of the tree's own lights. */
export function buildEnvMap(renderer) {
  const scene = new THREE.Scene();
  const sky = createSky();
  sky.scale.setScalar(0.1);
  scene.add(sky);
  const rng = mulberry32(12);
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.2, 1.4) });
  const cool = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.2, 1.6, 3.5) });
  const bead = new THREE.SphereGeometry(0.12, 8, 6);
  for (let i = 0; i < 260; i++) {
    const u = rng() * 2 - 1, a = rng() * TAU, r = 3 + rng() * 5;
    const s = Math.sqrt(1 - u * u);
    const m = new THREE.Mesh(bead, rng() < 0.85 ? warm : cool);
    m.position.set(Math.cos(a) * s * r, u * r * 0.7, Math.sin(a) * s * r);
    m.scale.setScalar(0.5 + rng() * 1.4);
    scene.add(m);
  }
  // star above, soft key light front-right, cool rim behind-left
  const pane = (color, pos, size) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    m.position.copy(pos); m.lookAt(0, 0, 0); scene.add(m);
  };
  pane(new THREE.Color(9, 7, 4.5), new THREE.Vector3(0, 9, 0), 3);
  pane(new THREE.Color(2.2, 1.6, 1.1), new THREE.Vector3(6, 5, 7), 6);
  pane(new THREE.Color(0.6, 0.9, 2.4), new THREE.Vector3(-7, 3, -6), 7);
  pane(new THREE.Color(0.2, 0.12, 0.06), new THREE.Vector3(0, -6, 0), 14);
  U.uTime.value = 30;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.02, 0.1, 100);
  pmrem.dispose();
  U.uTime.value = 0;
  return rt.texture;
}

export function createEnvironment() {
  const group = new THREE.Group();
  const sky = createSky();
  const galaxy = createGalaxy();
  const near = createNearStars();
  const ground = createGround();
  const mist = createMist();
  group.add(sky, galaxy.group, near, ground, mist.group);
  return {
    group, sky, galaxy, ground,
    update(dt, time) {
      mist.update(time);
      galaxy.glow.material.opacity = 0.28 + U.uFinale.value * 0.4;
    },
  };
}
