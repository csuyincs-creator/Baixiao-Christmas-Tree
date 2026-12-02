/*
 * Synthetic hands for testing the gesture pipeline without a webcam.
 * Produces MediaPipe-shaped results ({landmarks, worldLandmarks}) for a pose at a
 * screen position, so the recogniser and interaction logic can be exercised end-to-end:
 *
 *   starfall.sim.play([{ pose:'point', x:.5, y:.4 }, ...], { frameMs: 33 })
 */
const OPEN = [
  [0, 0, 0],
  [-0.025, 0.02, -0.005], [-0.045, 0.042, -0.01], [-0.06, 0.062, -0.012], [-0.07, 0.08, -0.014],
  [-0.025, 0.09, 0], [-0.028, 0.125, 0], [-0.03, 0.15, 0], [-0.031, 0.172, 0],
  [0, 0.095, 0], [0, 0.135, 0], [0, 0.16, 0], [0, 0.183, 0],
  [0.022, 0.09, 0], [0.024, 0.125, 0], [0.025, 0.148, 0], [0.026, 0.167, 0],
  [0.042, 0.08, 0], [0.048, 0.105, 0], [0.051, 0.121, 0], [0.053, 0.136, 0],
];

function curl(h, mcp) {
  const [x, y] = h[mcp];
  h[mcp + 1] = [x, y + 0.022, -0.026];
  h[mcp + 2] = [x, y + 0.006, -0.034];
  h[mcp + 3] = [x, y - 0.014, -0.02];
}

export function handPose(pose) {
  const h = OPEN.map((p) => p.slice());
  if (pose === 'point') { curl(h, 9); curl(h, 13); curl(h, 17); h[4] = [-0.012, 0.07, -0.03]; h[3] = [-0.03, 0.06, -0.02]; }
  if (pose === 'fist') { curl(h, 5); curl(h, 9); curl(h, 13); curl(h, 17); h[4] = [0.006, 0.07, -0.042]; h[3] = [-0.02, 0.055, -0.03]; }
  if (pose === 'pinch') {
    curl(h, 9); curl(h, 13); curl(h, 17);
    h[6] = [-0.03, 0.118, -0.012]; h[7] = [-0.036, 0.122, -0.03]; h[8] = [-0.04, 0.112, -0.04];
    h[4] = [-0.042, 0.108, -0.038]; h[3] = [-0.05, 0.085, -0.025];
  }
  return h;
}

/** Build one hand at screen position (sx, sy in 0..1, as seen by the viewer). */
export function synthHand(pose, sx, sy, scale = 2.0) {
  const h = handPose(pose);
  // put the index tip at (sx, sy) for pointing poses, otherwise the palm centre
  const anchor = pose === 'point' || pose === 'pinch' ? h[8] : [0, 0.09, 0];
  // screen → camera-frame coordinates (REGION in recogniser: x .14–.86, y .10–.72)
  const fx = 0.14 + sx * 0.72, fy = 0.1 + sy * 0.62;
  const img = h.map(([x, y, z]) => ({
    x: 1 - (fx + (x - anchor[0]) * scale), // camera image is mirrored
    y: fy - (y - anchor[1]) * scale,
    z: z * scale,
  }));
  const world = h.map(([x, y, z]) => ({ x, y: -y, z }));
  return { img, world };
}

export function synthResult(hands) {
  return {
    landmarks: hands.map((h) => h.img),
    worldLandmarks: hands.map((h) => h.world),
  };
}
