// Copies the MediaPipe Tasks WASM runtime into /public so hand tracking works fully offline.
import { cpSync, existsSync, mkdirSync } from 'node:fs';
const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dst = 'public/mediapipe/wasm';
if (existsSync(src)) {
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true });
  console.log('[starfall] MediaPipe wasm copied to', dst);
}
