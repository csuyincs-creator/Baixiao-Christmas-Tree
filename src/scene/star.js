import * as THREE from 'three';
import { TREE } from '../config.js';
import { TAU } from '../util.js';
import { U } from './uniforms.js';

/*
 * The topper: a faceted eight-point crystal-gold star with layered light —
 * hot core, anamorphic spikes, slowly turning secondary rays, a soft halo,
 * light shafts falling from above, and a real point light on the crown.
 */

function facetedStar(points = 8) {
  const ring = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU + Math.PI / 2;
    const major = i % 4 === 0; // long N/E/S/W points
    const r = i % 2 === 1 ? 0.2 : major ? 1.0 : 0.56;
    ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
  }
  const F = new THREE.Vector3(0, 0, 0.26), B = new THREE.Vector3(0, 0, -0.26);
  const pos = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    pos.push(F.x, F.y, F.z, a.x, a.y, a.z, b.x, b.y, b.z);
    pos.push(B.x, B.y, B.z, b.x, b.y, b.z, a.x, a.y, a.z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

function spriteTex(draw, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const radial = (stops) => (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
};

function spikes(g, s, count, len, width) {
  g.translate(s / 2, s / 2);
  for (let i = 0; i < count; i++) {
    g.save();
    g.rotate((i / count) * TAU);
    const gr = g.createLinearGradient(0, 0, 0, -s / 2 * len);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(-width, 0); g.lineTo(0, -s / 2 * len); g.lineTo(width, 0); g.closePath();
    g.fill();
    g.restore();
  }
}

function additiveSprite(tex, color, scale) {
  const m = new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: true });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(scale);
  return s;
}

export function createStar() {
  const group = new THREE.Group();
  group.position.set(0, TREE.starY, 0);

  // body
  const starMat = new THREE.MeshPhysicalMaterial({
    color: 0xffd27a, metalness: 1, roughness: 0.12, emissive: 0xffb347, emissiveIntensity: 2.2,
    clearcoat: 1, iridescence: 0.25, flatShading: true,
  });
  const body = new THREE.Mesh(facetedStar(8), starMat);
  body.scale.setScalar(0.62);
  group.add(body);
  // inner crystal heart
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 5, 3.5) }));
  heart.position.z = 0.12;
  group.add(heart);

  // light layers
  const texCore = spriteTex(radial([[0, 'rgba(255,255,255,1)'], [0.08, 'rgba(255,240,210,0.9)'], [0.25, 'rgba(255,200,120,0.28)'], [0.6, 'rgba(255,170,80,0.05)'], [1, 'rgba(0,0,0,0)']]));
  const texSpikes = spriteTex((g, s) => spikes(g, s, 4, 0.98, 3.2), 1024);
  const texRays = spriteTex((g, s) => spikes(g, s, 12, 0.7, 2.4), 512);
  const texHalo = spriteTex((g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.55, 'rgba(255,220,170,0.22)');
    gr.addColorStop(0.62, 'rgba(255,220,170,0.05)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const core = additiveSprite(texCore, new THREE.Color(1.3, 1.0, 0.62), 2.6);
  const spikeA = additiveSprite(texSpikes, new THREE.Color(1.5, 1.2, 0.85), 7.5);
  const spikeB = additiveSprite(texSpikes, new THREE.Color(0.9, 0.75, 0.6), 4.2);
  spikeB.material.rotation = Math.PI / 4;
  const rays = additiveSprite(texRays, new THREE.Color(0.55, 0.45, 0.32), 5);
  const halo = additiveSprite(texHalo, new THREE.Color(0.7, 0.62, 0.55), 5.5);
  [core, spikeA, spikeB, rays, halo].forEach((s) => { s.renderOrder = 10; group.add(s); });

  // shafts of light falling from above
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uI: { value: 1 }, uFinale: U.uFinale },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uI, uFinale; varying vec2 vUv;
      float h(float n){ return fract(sin(n)*43758.5453); }
      float n1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(h(i), h(i+1.), f); }
      void main(){
        float x = vUv.x - .5;
        float y = vUv.y;               // 0 at the star, 1 at the top
        float spread = mix(.04, .5, y);
        float beams = n1(x / spread * 9. + uTime * .05) * n1(x / spread * 23. - uTime * .07 + 7.);
        float mask = smoothstep(.5, 0., abs(x) / spread) * smoothstep(1., .25, y) * smoothstep(0., .12, y);
        float a = beams * mask * .2 * uI * (1. + uFinale * 1.5);
        gl_FragColor = vec4(vec3(1., .86, .62) * a, 1.);
      }`,
  });
  const shafts = new THREE.Mesh(new THREE.PlaneGeometry(9, 16), shaftMat);
  shafts.position.set(0, 7.7, -0.6);
  group.add(shafts);

  // point light on the crown
  const light = new THREE.PointLight(0xffc76a, 30, 9, 1.4);
  group.add(light);

  // shockwave ring (finale / activation)
  const ringMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uP: { value: 0 }, uI: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: /* glsl */ `
      uniform float uP, uI; varying vec2 vUv;
      void main(){
        float d = length(vUv - .5) * 2.;
        float r = uP;
        float ring = exp(-pow((d - r) / (.015 + .05 * r), 2.));
        gl_FragColor = vec4(vec3(1., .82, .55) * ring * uI * (1. - r) * (1. - r) * .32, 1.);
      }`,
  });
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), ringMat);
  ring.scale.setScalar(30);
  ring.renderOrder = 11;
  group.add(ring);

  let pulse = 0;        // activation flash 0..1
  let ringP = 1;
  const state = { ignite: 1 };

  function update(dt, time, camera) {
    // face the viewer, with a slow sway of its own
    group.quaternion.copy(camera.quaternion);
    body.rotation.y = Math.sin(time * 0.4) * 0.35;
    body.rotation.z = Math.sin(time * 0.23) * 0.05;
    pulse = Math.max(0, pulse - dt * 0.7);
    if (ringP < 1) ringP = Math.min(1, ringP + dt * 0.55);
    ringMat.uniforms.uP.value = ringP;
    ringMat.uniforms.uI.value = ringP < 1 ? 1 : 0;

    const ig = state.ignite;
    const I = U.uStarI.value * ig;
    const breathe = 1 + 0.06 * Math.sin(time * 1.3) + 0.03 * Math.sin(time * 3.7);
    const flash = pulse * pulse;
    const f = U.uFinale.value;
    core.scale.setScalar((2.5 + flash * 3.5 + f * 0.6) * breathe * Math.max(ig, 0.001));
    spikeA.scale.set((7.5 + flash * 10 + f * 2) * breathe * ig, (7.5 + flash * 10 + f * 2) * breathe * ig, 1);
    spikeB.scale.setScalar((4.2 + flash * 6) * breathe * ig);
    rays.scale.setScalar((5 + flash * 5 + f * 3) * ig);
    rays.material.rotation = time * 0.04;
    halo.scale.setScalar((5.5 + flash * 2) * ig);
    spikeA.material.opacity = Math.min(1, I);
    spikeB.material.opacity = Math.min(1, I) * 0.8;
    rays.material.opacity = Math.min(1, I) * 0.8;
    core.material.opacity = Math.min(1, I);
    halo.material.opacity = Math.min(1, I) * (0.28 + flash);
    starMat.emissiveIntensity = (1.6 + flash * 4 + f * 0.8) * ig;
    heart.material.color.setRGB(6, 5, 3.5).multiplyScalar(ig + flash * 2);
    light.intensity = (28 + flash * 80 + f * 30) * ig;
    shaftMat.uniforms.uI.value = ig * (1 + flash);
    body.visible = ig > 0.02;
    heart.visible = ig > 0.05;
  }

  function activate() {
    pulse = 1;
    ringP = 0;
  }

  return { group, update, activate, state, body };
}
