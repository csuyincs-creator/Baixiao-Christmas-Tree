import * as THREE from 'three';

/**
 * Uniforms shared by many materials. Directing code (intro, finale, reveals)
 * animates these values; every shader that references them follows along.
 */
export const U = {
  uTime: { value: 0 },
  uReveal: { value: 99 },        // intro: world-space height up to which the tree is lit
  uRevealTop: { value: -99 },    // film hook: lit only above this height (light cascading down)
  uLightsOn: { value: 1 },       // fairy-light master level
  uWaveY: { value: -20 },        // finale: travelling band of golden light (world Y)
  uWaveI: { value: 0 },          // finale band intensity
  uStarI: { value: 1 },          // topper-star intensity
  uStarPos: { value: new THREE.Vector3(0, 10.5, 0) },
  uSpinVel: { value: 0 },        // tree angular velocity (rad/s) — branches lag, dust drags
  uSpin: { value: 0 },           // tree angle
  uGather: { value: 1 },         // intro: stardust gathering 0 → 1
  uFinale: { value: 0 },         // 0..1 finale energy
  uDim: { value: 0 },            // card focus: dims competing activity
  uPixel: { value: 1 },          // drawing-buffer height / 1000 for point sizing
  uFocusDist: { value: 18 },     // camera focus distance for bokeh particles
  uGlitter: { value: 0 },        // snow → golden glitter during finale
};
