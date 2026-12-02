import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';

/**
 * Webcam + MediaPipe Hand Landmarker. Runs detection on every new video frame
 * and hands raw landmarks to a callback. Everything is served locally
 * (/mediapipe/wasm, /models/hand_landmarker.task) so it works offline.
 */
export class HandTracker {
  constructor(video, onFrame) {
    this.video = video;
    this.onFrame = onFrame;
    this.running = false;
    this.landmarker = null;
    this.lastVideoTime = -1;
    this.fps = 0;
  }

  async start(onStatus = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-media');
    onStatus('st.perm');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user', frameRate: { ideal: 30 } },
      audio: false,
    });
    this.video.srcObject = stream;
    await this.video.play();
    onStatus('st.loading');
    const base = import.meta.env.BASE_URL;
    const vision = await FilesetResolver.forVisionTasks(`${base}mediapipe/wasm`);
    const opts = (delegate) => ({
      baseOptions: { modelAssetPath: `${base}models/hand_landmarker.task`, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.5,
    });
    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, opts('GPU'));
    } catch (e) {
      console.warn('[starfall] GPU delegate unavailable, using CPU', e);
      this.landmarker = await HandLandmarker.createFromOptions(vision, opts('CPU'));
    }
    this.running = true;
    this.loop();
  }

  loop = () => {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      const t = performance.now();
      try {
        const res = this.landmarker.detectForVideo(v, t);
        this.onFrame(res, t);
      } catch (e) {
        console.warn('[starfall] detection error', e);
      }
      const dt = performance.now() - t;
      this.fps = this.fps * 0.9 + (1000 / Math.max(dt, 1)) * 0.1;
    }
    if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(this.loop);
    else requestAnimationFrame(this.loop);
  };

  stop() {
    this.running = false;
    this.video.srcObject?.getTracks().forEach((t) => t.stop());
  }
}
