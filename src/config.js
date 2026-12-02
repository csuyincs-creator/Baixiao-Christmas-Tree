/** Global dimensions and quality tiers for Starfall. */
export const TREE = {
  baseY: 0.42,     // lowest foliage
  topY: 10.05,     // tip of the leader
  radius: 4.15,    // skirt radius
  starY: 10.5,
};
TREE.H = TREE.topY - TREE.baseY;

export function treeRadiusAt(y) {
  const t = (y - TREE.baseY) / TREE.H;
  if (t <= 0) return TREE.radius;
  if (t >= 1) return 0;
  return TREE.radius * Math.pow(1 - t, 1.06) * (1 + 0.035 * Math.sin(t * 9.0));
}

export const GLSL_TREE = /* glsl */ `
float treeR(float y){
  float t = clamp((y - ${TREE.baseY.toFixed(3)}) / ${TREE.H.toFixed(3)}, 0., 1.);
  return ${TREE.radius.toFixed(3)} * pow(1. - t, 1.06);
}`;

const params = new URLSearchParams(location.search);
const TIERS = {
  high:   { name: 'high',   density: 1.0,  dpr: 1.6,  samples: 4, snow: 2400, dust: 9000, beads: 1, sky: 1 },
  medium: { name: 'medium', density: 0.72, dpr: 1.25, samples: 4, snow: 1700, dust: 6000, beads: 0.7, sky: 1 },
  low:    { name: 'low',    density: 0.48, dpr: 1.0,  samples: 0, snow: 1000, dust: 3500, beads: 0.45, sky: 0 },
};
function pickTier() {
  const q = params.get('q');
  if (q && TIERS[q]) return q;
  const cores = navigator.hardwareConcurrency || 4;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (mobile) return 'low';
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    gpu = (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { /* ignore */ }
  if (/SwiftShader|llvmpipe|Software/i.test(gpu)) return 'low';
  if (/Intel|Mali|Adreno|PowerVR/i.test(gpu)) return 'medium';
  return cores >= 8 ? 'high' : 'medium';
}
export const QUALITY = TIERS[pickTier()];
export const DEBUG = params.has('debug');
export const SKIP_INTRO = params.has('skipintro');
