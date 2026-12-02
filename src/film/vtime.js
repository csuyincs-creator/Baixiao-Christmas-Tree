/*
 * Film mode (?film): a virtual clock for deterministic frame-by-frame rendering.
 * Must be imported before anything else so timers and randomness are captured.
 *  - setTimeout / clearTimeout run on film time
 *  - Math.random is seeded
 */
export const FILM = new URLSearchParams(location.search).has('film');

const queue = [];
let vnow = 0;
let nextId = 1;

if (FILM) {
  let a = 20241224 >>> 0;
  Math.random = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__realSetTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms = 0, ...args) => {
    const id = nextId++;
    queue.push({ id, at: vnow + (ms || 0) / 1000, fn, args });
    return id;
  };
  window.clearTimeout = (id) => {
    const i = queue.findIndex((q) => q.id === id);
    if (i >= 0) queue.splice(i, 1);
  };
}

/** Advance film time to t (seconds), firing due timers in order. */
export function advanceTo(t) {
  vnow = t;
  for (;;) {
    let best = -1;
    for (let i = 0; i < queue.length; i++) if (queue[i].at <= t && (best < 0 || queue[i].at < queue[best].at)) best = i;
    if (best < 0) break;
    const q = queue.splice(best, 1)[0];
    try { typeof q.fn === 'function' && q.fn(...q.args); } catch (e) { console.error(e); }
  }
}
export const filmNow = () => vnow;
