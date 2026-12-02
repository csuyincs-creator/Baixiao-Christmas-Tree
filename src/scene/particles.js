import * as THREE from 'three';
import { GLSL_TREE, QUALITY } from '../config.js';
import { mulberry32, TAU, lerp } from '../util.js';
import { U } from './uniforms.js';

/*
 * GPU particle systems:
 *  - golden stardust streaming upward in spiral ribbons around the tree
 *    (drags along when the tree spins; gathers from the void in the opening)
 *  - floating motes with bokeh when near the lens
 *  - snowfall that turns to golden glitter in the finale
 *  - shooting stars ("starfall") crossing the sky
 *  - a CPU burst system for reveals and celebrations
 */

const bokehFrag = /* glsl */ `
  varying vec3 vCol; varying float vA, vBlur;
  void main(){
    vec2 p = gl_PointCoord - .5;
    float d = length(p) * 2.;
    float sharp = exp(-d * d * 10.) + (exp(-abs(p.x) * 60.) + exp(-abs(p.y) * 60.)) * exp(-d * 2.5) * .35;
    float disc = smoothstep(1., .85, d) * (.75 + .25 * smoothstep(.5, .95, d));
    float a = mix(sharp, disc * .22, vBlur);
    gl_FragColor = vec4(vCol * a * vA, 1.);
  }`;

function stardust() {
  const rng = mulberry32(88);
  const N = QUALITY.dust;
  const aU = new Float32Array(N), aO = new Float32Array(N * 3), aS = new Float32Array(N * 4), scatter = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    aU[i] = rng();
    const core = rng() < 0.55;
    // offset from the ribbon centreline: tight core, wide halo
    const spread = core ? 0.12 : 0.55;
    aO.set([(rng() - 0.5) * spread, (rng() - 0.5) * spread * 0.8, (rng() - 0.5) * spread], i * 3);
    aS.set([Math.floor(rng() * 3), rng(), core ? 1 : 0, rng()], i * 4);
    const a = rng() * TAU, r = lerp(25, 60, rng()), u = rng() * 2 - 1;
    scatter.set([Math.cos(a) * r * Math.sqrt(1 - u * u), u * 25 + 5, Math.sin(a) * r * Math.sqrt(1 - u * u)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(scatter, 3));
  g.setAttribute('aU', new THREE.BufferAttribute(aU, 1));
  g.setAttribute('aO', new THREE.BufferAttribute(aO, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: U.uTime, uPixel: U.uPixel, uSpin: U.uSpin, uGather: U.uGather, uFinale: U.uFinale,
      uDim: U.uDim, uFocusDist: U.uFocusDist,
    },
    vertexShader: /* glsl */ `
      attribute float aU; attribute vec3 aO; attribute vec4 aS;
      uniform float uTime, uPixel, uSpin, uGather, uFinale, uDim, uFocusDist;
      varying vec3 vCol; varying float vA, vBlur;
      ${GLSL_TREE}
      void main(){
        float stream = aS.x;
        float speed = .012 + aS.w * .006 + uFinale * .03;
        float u = fract(aU + uTime * speed);
        float y = mix(-.3, 12.5, u);
        float turns = 2.15 + stream * .25;
        float th = stream * 2.0944 + u * turns * 6.2831 + uSpin * .55 + sin(u * 9. + stream) * .12;
        float r = treeR(y) + 1.05 + .45 * sin(u * 6.2831 * 1.5 + stream * 2.) + uFinale * .6;
        vec3 p = vec3(cos(th) * r, y, sin(th) * r) + aO * (1. + u * .8);
        // opening: particles fly in from the void, each on its own delay
        float g = smoothstep(aS.y * .55, aS.y * .55 + .45, uGather);
        p = mix(position, p, g);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float fade = smoothstep(0., .08, u) * smoothstep(1., .82, u);
        float tw = .55 + .45 * sin(uTime * (2. + aS.w * 5.) + aS.y * 60.);
        vA = fade * tw * (aS.z > .5 ? 1.8 : .6) * (1. - uDim * .6) * (.2 + .8 * g) * (1. + uFinale * .8);
        vCol = mix(vec3(1., .72, .32), vec3(1., .9, .7), aS.w) * 1.6;
        float dist = -mv.z;
        float coc = max(uFocusDist / dist - 1., 0.) * 1.4 + max(1. - uFocusDist / dist, 0.) * .45;
        vBlur = clamp(coc - .15, 0., 1.);
        float s = (aS.z > .5 ? 3.8 : 2.4) * (1. + vBlur * 2.5);
        vA /= (1. + vBlur * 3.);
        gl_PointSize = min(s * uPixel * 18. / dist, 70. * uPixel);
      }`,
    fragmentShader: bokehFrag,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  return pts;
}

function motes() {
  const rng = mulberry32(21);
  const N = Math.round(QUALITY.dust * 0.12);
  const pos = new Float32Array(N * 3), aS = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const a = rng() * TAU, r = lerp(4.5, 16, Math.sqrt(rng()));
    pos.set([Math.cos(a) * r, lerp(-0.5, 14, rng()), Math.sin(a) * r], i * 3);
    aS.set([rng(), rng(), rng(), rng()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPixel: U.uPixel, uSpin: U.uSpin, uGather: U.uGather, uFinale: U.uFinale, uDim: U.uDim, uFocusDist: U.uFocusDist },
    vertexShader: /* glsl */ `
      attribute vec4 aS;
      uniform float uTime, uPixel, uSpin, uGather, uFinale, uDim, uFocusDist;
      varying vec3 vCol; varying float vA, vBlur;
      void main(){
        float r = length(position.xz);
        float a0 = atan(position.z, position.x);
        float a = a0 + uTime * (.03 + .1 / r) + uSpin * .15 * (6. / r);
        vec3 p = vec3(cos(a) * r, position.y + sin(uTime * .3 + aS.x * 30.) * .4, sin(a) * r);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float dist = -mv.z;
        float coc = max(uFocusDist / dist - 1., 0.) * 1.6 + max(1. - uFocusDist / dist, 0.) * .4;
        vBlur = clamp(coc - .2, 0., 1.);
        float tw = .4 + .6 * pow(.5 + .5 * sin(uTime * (.6 + aS.y * 2.) + aS.z * 50.), 3.);
        vCol = mix(vec3(1., .75, .4), vec3(.6, .75, 1.), step(.72, aS.w)) * 1.3;
        vA = tw * uGather * (1. - uDim * .5) * (1. + uFinale) / (1. + vBlur * 5.) * .55;
        gl_PointSize = min((1.6 + aS.y * 1.4) * (1. + min(coc, 3.) * 2.2) * uPixel * 18. / dist, 70. * uPixel);
      }`,
    fragmentShader: bokehFrag,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

function snow() {
  const rng = mulberry32(3);
  const N = QUALITY.snow;
  const pos = new Float32Array(N * 3), aS = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    pos.set([lerp(-22, 22, rng()), rng(), lerp(-16, 16, rng())], i * 3);
    aS.set([rng(), rng(), rng(), rng()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPixel: U.uPixel, uGlitter: U.uGlitter, uGather: U.uGather, uDim: U.uDim, uFocusDist: U.uFocusDist },
    vertexShader: /* glsl */ `
      attribute vec4 aS;
      uniform float uTime, uPixel, uGlitter, uGather, uDim, uFocusDist;
      varying vec3 vCol; varying float vA, vBlur;
      void main(){
        float fall = .18 + aS.x * .22;
        float y = 16. - mod(position.y * 16. + uTime * fall * (1. + uGlitter), 17.);
        vec3 p = vec3(position.x + sin(uTime * (.2 + aS.y * .3) + aS.z * 20.) * .8, y, position.z + cos(uTime * (.15 + aS.x * .2) + aS.w * 20.) * .8);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float dist = -mv.z;
        float coc = max(uFocusDist / dist - 1., 0.) * 1.5 + max(1. - uFocusDist / dist, 0.) * .4;
        vBlur = clamp(coc - .2, 0., 1.);
        vCol = mix(vec3(.75, .85, 1.), vec3(1.4, 1.0, .45), uGlitter);
        float glint = 1. + uGlitter * 2. * pow(max(sin(uTime * 4. + aS.w * 70.), 0.), 8.);
        vA = (.24 + aS.w * .26) * glint * smoothstep(0., 1., y) * uGather * (1. - uDim * .5) / (1. + vBlur * 4.);
        gl_PointSize = min((2. + aS.y * 1.8) * (1. + min(coc, 3.) * 2.) * uPixel * 18. / dist, 60. * uPixel);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol; varying float vA, vBlur;
      void main(){
        vec2 p = gl_PointCoord - .5; float d = length(p) * 2.;
        float sharp = exp(-d * d * 7.);
        float disc = smoothstep(1., .8, d) * .4;
        gl_FragColor = vec4(vCol * mix(sharp, disc, vBlur) * vA, 1.);
      }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

/* shooting stars: a small pool of streak quads in the far sky */
function shootingStars() {
  const pool = [];
  const group = new THREE.Group();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {},
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uLife; uniform vec3 uCol; varying vec2 vUv;
      void main(){
        float head = smoothstep(0., 1., vUv.x);
        float core = exp(-pow((vUv.y - .5) * 9., 2.));
        float a = pow(head, 2.5) * core * sin(3.1416 * uLife);
        a += exp(-pow((vUv.x - .99) * 40., 2.)) * exp(-pow((vUv.y - .5) * 6., 2.)) * sin(3.1416 * uLife) * 1.5;
        gl_FragColor = vec4(uCol * a, 1.);
      }`,
  });
  for (let i = 0; i < 40; i++) {
    const m = mat.clone();
    m.uniforms = { uLife: { value: 0 }, uCol: { value: new THREE.Color(2.2, 1.9, 1.5) } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    mesh.visible = false;
    group.add(mesh);
    pool.push({ mesh, life: 1, dur: 1, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 1 });
  }
  const rng = Math.random;
  let next = 3;
  const tmp = new THREE.Vector3();
  function spawn(camera, opts = {}) {
    const s = pool.find((p) => p.life >= 1);
    if (!s) return;
    const far = opts.near ? lerp(30, 50, rng()) : lerp(70, 120, rng());
    // start somewhere in the upper sky in front of the camera
    const x = opts.x ?? lerp(-1.2, 1.2, rng()), y = opts.y ?? lerp(0.25, 1.05, rng());
    tmp.set(x * far * 0.6, y * far * 0.5 + 8, camera.position.z - far);
    s.from.copy(tmp);
    const ang = opts.angle ?? (lerp(-0.35, 0.35, rng()) - Math.PI / 2 + (rng() < 0.5 ? 0.7 : -0.7));
    s.dir.set(Math.cos(ang), Math.sin(ang), 0).normalize();
    s.len = lerp(6, 14, rng()) * (far / 90);
    s.dur = lerp(0.7, 1.4, rng());
    s.speed = s.len * lerp(1.6, 2.6, rng());
    s.life = 0;
    s.mesh.visible = true;
    const warm = rng() < 0.6;
    s.mesh.material.uniforms.uCol.value.setRGB(warm ? 2.6 : 1.8, warm ? 2.1 : 2.0, warm ? 1.4 : 2.6);
  }
  function update(dt, camera, rate) {
    next -= dt * rate;
    if (next <= 0) { spawn(camera); next = lerp(3.5, 8, Math.random()); }
    for (const s of pool) {
      if (s.life >= 1) continue;
      s.life = Math.min(1, s.life + dt / s.dur);
      const head = tmp.copy(s.from).addScaledVector(s.dir, s.speed * s.life * s.dur);
      s.mesh.position.copy(head).addScaledVector(s.dir, -s.len / 2);
      s.mesh.rotation.set(0, 0, Math.atan2(s.dir.y, s.dir.x));
      s.mesh.scale.set(s.len, s.len * 0.03, 1);
      s.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(s.dir.y, s.dir.x));
      s.mesh.material.uniforms.uLife.value = s.life;
      if (s.life >= 1) s.mesh.visible = false;
    }
  }
  return { group, update, spawn };
}

/* CPU-driven bursts (reveals, star wake-up, finale fireworks of dust) */
function bursts() {
  const N = 4000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4);
  const vel = new Float32Array(N * 3), life = new Float32Array(N), dur = new Float32Array(N), drag = new Float32Array(N), grav = new Float32Array(N);
  const size = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, depthTest: true,
    uniforms: { uPixel: U.uPixel, uTime: U.uTime },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; attribute float aSize; uniform float uPixel, uTime; varying vec4 vC;
      void main(){
        vC = aCol;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        float dist = max(-mv.z, .05);
        vC.a *= smoothstep(.6, 1.6, dist);           // never flood the lens
        gl_PointSize = min(aSize * uPixel * 18. / dist, 42. * uPixel);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC;
      void main(){ vec2 p = gl_PointCoord - .5; float d = length(p) * 2.;
        float a = exp(-d * d * 8.) + (exp(-abs(p.x) * 50.) + exp(-abs(p.y) * 50.)) * exp(-d * 2.) * .4;
        gl_FragColor = vec4(vC.rgb * a * vC.a, 1.); }`,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 20;
  const base = new Float32Array(N * 3);
  let cursor = 0;
  const c = new THREE.Color();
  function emit(origin, n, o = {}) {
    for (let k = 0; k < n; k++) {
      const i = cursor; cursor = (cursor + 1) % N;
      const u = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - u * u);
      let dx = Math.cos(a) * s, dy = u, dz = Math.sin(a) * s;
      if (o.dir) { dx = dx * (o.spread ?? 0.5) + o.dir.x; dy = dy * (o.spread ?? 0.5) + o.dir.y; dz = dz * (o.spread ?? 0.5) + o.dir.z; }
      const sp = (o.speed ?? 2) * (0.35 + Math.random() * 0.65);
      const r0 = o.radius ?? 0;
      pos[i * 3] = origin.x + dx * r0; pos[i * 3 + 1] = origin.y + dy * r0; pos[i * 3 + 2] = origin.z + dz * r0;
      vel[i * 3] = dx * sp; vel[i * 3 + 1] = dy * sp; vel[i * 3 + 2] = dz * sp;
      life[i] = 0; dur[i] = (o.life ?? 2) * (0.5 + Math.random() * 0.8);
      drag[i] = o.drag ?? 1.2; grav[i] = o.gravity ?? -0.3;
      const palette = o.colors ?? ['#ffd28a', '#fff1d0', '#ffb35c'];
      c.set(palette[Math.floor(Math.random() * palette.length)]);
      const I = (o.intensity ?? 2.5) * (0.6 + Math.random() * 0.8);
      base[i * 3] = c.r * I; base[i * 3 + 1] = c.g * I; base[i * 3 + 2] = c.b * I;
      size[i] = (o.size ?? 2.2) * (0.5 + Math.random());
    }
  }
  function update(dt) {
    for (let i = 0; i < N; i++) {
      if (life[i] >= dur[i]) { col[i * 4 + 3] = 0; continue; }
      life[i] += dt;
      const k = Math.exp(-drag[i] * dt);
      vel[i * 3] *= k; vel[i * 3 + 1] = vel[i * 3 + 1] * k + grav[i] * dt; vel[i * 3 + 2] *= k;
      pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      const t = life[i] / dur[i];
      const tw = 0.6 + 0.4 * Math.sin(life[i] * 20 + i);
      col[i * 4] = base[i * 3]; col[i * 4 + 1] = base[i * 3 + 1]; col[i * 4 + 2] = base[i * 3 + 2];
      col[i * 4 + 3] = Math.pow(1 - t, 1.5) * Math.min(1, t * 6) * tw;
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.aCol.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
  for (let i = 0; i < N; i++) { dur[i] = 0; life[i] = 1; }
  return { points: pts, emit, update };
}

export function createParticles() {
  const group = new THREE.Group();
  const dust = stardust();
  const mote = motes();
  const flakes = snow();
  const shooting = shootingStars();
  const burst = bursts();
  group.add(dust, mote, flakes, shooting.group, burst.points);
  return { group, shooting, burst };
}
