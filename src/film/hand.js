/*
 * A parametric hand for the film: forward kinematics from a handful of
 * continuous parameters, producing MediaPipe-compatible 21-point landmarks.
 *
 *  params = {
 *    x, y        position in the camera frame as the viewer sees it (0..1)
 *    anchor      'palm' | 'index'   which point (x, y) refers to
 *    size        hand size in frame units (≈ 2 = a hand at arm's length)
 *    curl        [thumb, index, middle, ring, pinky]  0 straight … 1 closed
 *    spread      0 fingers together … 1 splayed
 *    pinch       0 … 1 thumb tip travels to the index tip
 *    roll, yaw, pitch   wrist rotation (radians)
 *  }
 */
const FINGERS = [
  { base: [-0.024, 0.088, 0], len: [0.040, 0.025, 0.021], spread: 0.13 },
  { base: [0.0, 0.092, 0], len: [0.044, 0.028, 0.022], spread: 0.02 },
  { base: [0.021, 0.086, 0], len: [0.041, 0.026, 0.022], spread: -0.11 },
  { base: [0.040, 0.076, 0], len: [0.033, 0.019, 0.019], spread: -0.24 },
];
const BEND = [1.3, 1.62, 1.05]; // MCP, PIP, DIP at full curl (rad)

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export const POSES = {
  open:  { curl: [0, 0, 0, 0, 0], spread: 0.85, pinch: 0 },
  relax: { curl: [0.25, 0.22, 0.28, 0.34, 0.4], spread: 0.35, pinch: 0 },
  point: { curl: [0.85, 0, 1, 1, 1], spread: 0.2, pinch: 0 },
  pinch: { curl: [0.2, 0.42, 1, 1, 1], spread: 0.15, pinch: 1 },
  fist:  { curl: [1, 1, 1, 1, 1], spread: 0, pinch: 0 },
  lift:  { curl: [0.05, 0, 0, 0, 0.05], spread: 0.6, pinch: 0 },
};

export function handPoints(p) {
  const pts = new Array(21);
  pts[0] = [0, 0, 0];
  const spread = p.spread ?? 0.5;
  // four fingers
  FINGERS.forEach((f, i) => {
    const curl = p.curl[i + 1] ?? 0;
    const s = f.spread * (0.35 + spread * 0.9);
    let pos = f.base.slice();
    const idx = 5 + i * 4;
    pts[idx] = pos;
    let b = 0;
    for (let j = 0; j < 3; j++) {
      b += BEND[j] * Math.pow(curl, j === 0 ? 1.15 : 0.9);
      const d = [-Math.sin(s) * Math.cos(b), Math.cos(s) * Math.cos(b), -Math.sin(b)];
      pos = add(pos, d, f.len[j]);
      pts[idx + 1 + j] = pos;
    }
  });
  // thumb
  {
    const c = p.curl[0] ?? 0;
    const cmc = [-0.022, 0.022, -0.006];
    pts[1] = cmc;
    const a0 = 0.95 - c * 0.75;              // swing from out to across the palm
    const tilt = 0.35 + c * 0.55;            // toward the camera
    const lens = [0.038, 0.031, 0.026];
    let pos = cmc, b = 0;
    for (let j = 0; j < 3; j++) {
      b += j === 0 ? 0 : c * 0.55;
      const ang = a0 - b * 0.9;
      const d = [-Math.sin(ang) * Math.cos(tilt), Math.cos(ang) * Math.cos(tilt), -Math.sin(tilt)];
      pos = add(pos, d, lens[j]);
      pts[2 + j] = pos;
    }
    const k = p.pinch ?? 0;
    if (k > 0) {
      const T = add(pts[8], [-0.003, -0.004, -0.004]);
      const mcp = pts[2];
      const ip = add(mix(mcp, T, 0.5), [-0.009, -0.004, -0.012]);
      pts[3] = mix(pts[3], ip, k);
      pts[4] = mix(pts[4], T, k);
    }
  }
  // wrist rotation (pitch → yaw → roll) about the wrist
  const { roll = 0, yaw = 0, pitch = -0.2 } = p;
  const cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return pts.map(([x, y, z]) => {
    let y1 = y * cp - z * sp, z1 = y * sp + z * cp;
    let x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    return [x2 * cr - y1 * sr, x2 * sr + y1 * cr, z2];
  });
}

/** Landmarks for both the recogniser (mirrored camera image) and drawing (viewer view).
 *  (x, y) places the palm centre; use `aimIndex` to put the fingertip on a target instead. */
export function handLandmarks(p) {
  const pts = handPoints(p);
  const S = p.size ?? 2.0;
  const anchor = [(pts[0][0] + pts[9][0]) / 2, (pts[0][1] + pts[9][1]) / 2, (pts[0][2] + pts[9][2]) / 2];
  const screen = pts.map(([x, y, z]) => {
    const persp = 1 - z * 2.2;
    return { x: p.x + (x - anchor[0]) * S * persp, y: p.y - (y - anchor[1]) * S * persp, z: z * S };
  });
  return {
    screen,
    image: screen.map((q) => ({ x: 1 - q.x, y: q.y, z: q.z })),
    world: pts.map(([x, y, z]) => ({ x, y: -y, z })),
  };
}

/** Palm position that puts the index fingertip at (tx, ty). */
export function aimIndex(p, tx, ty) {
  const L = handLandmarks({ ...p, x: 0, y: 0 });
  return { ...p, x: tx - L.screen[8].x, y: ty - L.screen[8].y };
}

/** Blend two parameter sets. */
export function blendParams(a, b, k) {
  const out = { ...a };
  for (const key of ['x', 'y', 'size', 'spread', 'pinch', 'roll', 'yaw', 'pitch']) {
    const va = a[key] ?? (key === 'size' ? 2 : key === 'pitch' ? -0.2 : 0);
    const vb = b[key] ?? (key === 'size' ? 2 : key === 'pitch' ? -0.2 : 0);
    out[key] = va + (vb - va) * k;
  }
  out.curl = a.curl.map((c, i) => c + (b.curl[i] - c) * k);
  return out;
}
