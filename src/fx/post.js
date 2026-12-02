import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { QUALITY } from '../config.js';
import { U } from '../scene/uniforms.js';
import { FILM } from '../film/vtime.js';

/*
 * HDR pipeline: MSAA scene → bloom → cinematic grade (focus blur for cards,
 * vignette, gentle chromatic fringe, grain) → ACES tone mapping & sRGB.
 */
const CinemaShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: U.uTime,
    uFocus: { value: 0 },     // 0 = sharp, 1 = card open (blur + dim)
    uExposure: { value: 1 },
    uVignette: { value: 1 },
    tDepth: { value: null },
    uDof: { value: 0 },        // aperture: 0 = off
    uDofFocus: { value: 18 },  // focus distance (world units)
    uDofMax: { value: 26 },    // max blur radius in pixels (at 1080p)
    uDofN: { value: 64 },      // samples (scaled with resolution)
    uNear: { value: 0.1 }, uFar: { value: 1200 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTime, uFocus, uExposure, uVignette;
    uniform sampler2D tDepth; uniform float uDof, uDofFocus, uDofMax, uNear, uFar; uniform int uDofN;
    float linZ(vec2 uv){ float d = texture2D(tDepth, uv).x; float z = d * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
    float cocAt(float z){ return clamp(uDof * abs(z - uDofFocus) / max(z, .1) * uRes.y / 1080. * 40., 0., uDofMax * uRes.y / 1080.); }
    varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv;
      vec2 c = uv - .5;
      float r2 = dot(c, c);
      // chromatic fringe toward the edges
      vec2 off = c * r2 * .006;
      vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
      if (any(isnan(col)) || any(isinf(col))) col = vec3(0.);
      col = min(col, vec3(24.));
      // depth of field (film): gather with per-sample circles of confusion
      if (uDof > .0001) {
        float zc = linZ(uv);
        float cc = cocAt(zc);
        vec3 acc = col; float wsum = 1.;
        float rot = h(uv * uRes) * 6.2831;
        float R = uDofMax * uRes.y / 1080.;
        float NF = float(uDofN);
        for (int i = 1; i < uDofN; i++) {
          float fi = float(i);
          float rr = sqrt(fi / NF) * R;
          float a = fi * 2.39996 + rot;
          vec2 o = vec2(cos(a), sin(a)) * rr / uRes;
          vec2 su = uv + o;
          float zs = linZ(su);
          float cs = cocAt(zs);
          float eff = zs > zc ? min(cs, cc * 1.5 + 1.) : cs;   // background cannot bleed over a sharp foreground
          float w = clamp(eff - rr + 1., 0., 1.);
          vec3 sc = texture2D(tDiffuse, su).rgb;
          if (any(isnan(sc)) || any(isinf(sc))) sc = vec3(0.);
          sc = min(sc, vec3(6.));
          w *= 1. + min(dot(sc, vec3(.3, .5, .2)), 3.) * .12;      // bright points bloom gently into bokeh discs
          acc += sc * w; wsum += w;
        }
        col = acc / wsum;
      }
      // focus blur (card open): rotated golden-angle disc
      if (uFocus > .001) {
        vec3 acc = col; float wsum = 1.;
        float rad = uFocus * 14. / uRes.y;
        float rot = h(uv * uRes) * 6.2831;
        for (int i = 1; i < 28; i++) {
          float fi = float(i);
          float a = fi * 2.39996 + rot;
          float rr = sqrt(fi / 28.) * rad;
          vec2 o = vec2(cos(a), sin(a)) * rr * vec2(uRes.y / uRes.x, 1.);
          acc += texture2D(tDiffuse, uv + o).rgb; wsum += 1.;
        }
        col = mix(col, acc / wsum, smoothstep(0., .4, uFocus));
        col *= 1. - uFocus * .45;
      }
      // vignette
      col *= mix(1., smoothstep(.95, .18, r2 * 1.6), .55 * uVignette);
      col *= uExposure;
      // film grain (subtle, luminance-weighted)
      float g = h(uv * uRes + fract(uTime) * 100.) - .5;
      col += g * .012 * (.3 + col);
      gl_FragColor = vec4(max(col, 0.), 1.);
    }`,
};

export function createPost(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: QUALITY.samples });
  if (FILM) rt.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.FloatType);
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  const sanitize = new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tDiffuse, vUv); if (any(isnan(c)) || any(isinf(c))) c = vec4(0.); gl_FragColor = vec4(clamp(c.rgb, 0., 40.), 1.); }`,
  });
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.7, 0.42, 1.0);
  const cinema = new ShaderPass(CinemaShader);
  const output = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(sanitize);
  composer.addPass(bloom);
  composer.addPass(cinema);
  composer.addPass(output);
  if (FILM) {
    let sceneRT = null;
    const rp = renderPass.render.bind(renderPass);
    renderPass.render = (r, w, rb, dt, mask) => { sceneRT = rb; rp(r, w, rb, dt, mask); };
    const base = cinema.render.bind(cinema);
    cinema.render = (r, w, rb, dt, mask) => {
      cinema.uniforms.tDepth.value = sceneRT ? sceneRT.depthTexture : rb.depthTexture;
      cinema.uniforms.uNear.value = camera.near;
      cinema.uniforms.uFar.value = camera.far;
      cinema.uniforms.uDofN.value = Math.round(64 * Math.max(1, Math.pow(cinema.uniforms.uRes.value.y / 1620, 2)) * 1.6);
      base(r, w, rb, dt, mask);
    };
  }

  function setSize(w, h, dpr) {
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    cinema.uniforms.uRes.value.set(w * dpr, h * dpr);
  }
  return { composer, bloom, cinema, setSize, render: (dt) => composer.render(dt) };
}
