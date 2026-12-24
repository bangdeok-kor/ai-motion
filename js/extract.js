// extract.js — 영상에서 관절 찾기(MediaPipe 자세 추정, 이 페이지와 같이 올린 파일만 읽음).
// 같은 영상이면 같은 결과가 나오게 한다:
//  · 분석할 때마다 자세 추정기를 새로 만든다(앞 영상의 기억이 섞이지 않게).
//  · 영상을 틀어 놓고 따라가며 찾지 않고, 1/15초 자리마다 그 장면으로 옮겨서 찾는다(기기 빠르기와 상관없이 같은 장).
//  · 장면 옮기기가 너무 느린 기기에서만 옛 방식(틀면서 찾기)으로 바꾸고, 결과에 그 사실을 남긴다.
import { PoseLandmarker, FilesetResolver } from '../mp/vision_bundle.js';
import { FPS } from './metrics.js?v=14';

export const ENGINE = 'v7.0';
const MODELS = ['pose_landmarker_full.task', 'pose_landmarker_lite.task'];   // 앞의 것이 없으면 뒤의 것
const base = new URL('../mp/', import.meta.url);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Stop extends Error {}
// 이 기기에서 분석을 켤 수 있는가 · 쓸 자료를 지금까지 몇 % 받았나(모르면 0). 한 파일판에서는 묶는 도구(tools/onefile.py)가 이 두 줄을 바꿔 끼운다
export const able = () => typeof WebAssembly === 'object';
export const arrived = () => 0;

let filesetP = null, modelP = null;
function loadModel() {
  if (!modelP) {
    modelP = (async () => {
      for (const name of MODELS) {
        try {
          const r = await fetch(new URL(name, base));
          if (r.ok) return { name, bytes: new Uint8Array(await r.arrayBuffer()) };
        } catch (e) { /* 다음 모델 */ }
      }
      throw new Error('download');   // 통신이 끊겨 못 받았다. 다음에 다시 받는다
    })();
    modelP.catch(() => { modelP = null; });
  }
  return modelP;
}
// 미리 받아 두기(영상을 고르는 동안)
export function warm() {
  if (!filesetP) { filesetP = FilesetResolver.forVisionTasks(new URL('wasm', base).href); filesetP.catch(() => { filesetP = null; }); }
  return Promise.all([filesetP, loadModel()]);
}
// 자료를 기다리는 사이 그만두면 바로 손을 뗀다. 안 그러면 다음 영상이 앞 영상의 기다림이 끝나기를 또 기다린다
const orStop = (p, stopped) => new Promise((ok, no) => {
  const id = stopped ? setInterval(() => { if (stopped()) { clearInterval(id); no(new Stop()); } }, 200) : 0;
  p.then(x => { clearInterval(id); ok(x); }, e => { clearInterval(id); no(e); });
});
// 새 자세 추정기. { pose, model, delegate }
export async function newPose(log = () => {}, stopped = null, more = {}) {   // more = 여러 사람 · 낱장으로 볼 때(follow.js)
  const [fs, m] = await orStop(warm(), stopped);
  const opt = d => ({ baseOptions: { modelAssetBuffer: m.bytes, delegate: d }, runningMode: 'VIDEO', numPoses: 1, ...more });
  try { const pose = await PoseLandmarker.createFromOptions(fs, opt('GPU')); return { pose, model: m.name, delegate: 'GPU' }; }
  catch (e) { log('pose GPU failed → CPU', e); return { pose: await PoseLandmarker.createFromOptions(fs, opt('CPU')), model: m.name, delegate: 'CPU' }; }
}

// 화면 밖으로 나간 점은 못 본 것으로 친다(모델이 짐작한 자리라 믿을 수 없다)
export const toP = r => {
  const lm = r && r.landmarks && r.landmarks[0];
  return lm ? lm.map(q => [q.x, q.y, q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1 ? 0 : (q.visibility == null ? 1 : q.visibility)]) : null;
};

// 관절의 3차원 어림(m, 골반 가운데 = 0). 앞뒤는 모델이 짐작한 값이라 각도에만 쓴다
export const toW = r => {
  const lm = r && r.worldLandmarks && r.worldLandmarks[0];
  return lm ? lm.map(q => [q.x, q.y, q.z]) : null;
};

export function seekTo(v, t) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); clearTimeout(to); res(); };
    const to = setTimeout(fin, 2500);
    v.addEventListener('seeked', fin);
    v.currentTime = clamp(t, 0, Math.max(0, v.duration - 0.02));
  });
}
export const shown = () => new Promise(r => {
  if (!document.hidden) return r();
  const on = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); } };
  document.addEventListener('visibilitychange', on);
});

// 1/15초 자리마다 옮겨서 찾기. h.onFrame(k, n, t, p) · h.stopped() · h.slow(ms) → true면 그만두고 SlowSeek를 던진다
export class SlowSeek extends Error {}
async function bySeek(v, pose, t0, t1, h) {
  const n = Math.max(2, Math.floor((t1 - t0) * FPS + 1e-6) + 1), raw = [];
  let tSeek = 0, tDet = 0;
  for (let k = 0; k < n; k++) {
    if (h.stopped && h.stopped()) throw new Stop();
    await shown();
    const t = t0 + k / FPS, a0 = performance.now();
    await seekTo(v, t);
    const a1 = performance.now();
    // 영상 요소를 그대로 넘기면 브라우저가 앞 장면을 줄 때가 있다. 옮긴 장면을 그림으로 떠서 넘긴다
    let src = v;
    if (h.via !== 'video' && typeof createImageBitmap === 'function') { try { src = await createImageBitmap(v); } catch (e) { src = v; } }
    const p = toP(pose.detectForVideo(src, Math.round((k + 1) * 1000 / FPS)));
    if (src !== v && src.close) src.close();
    tSeek += a1 - a0; tDet += performance.now() - a1;
    raw.push({ t, p });
    if (h.onFrame) h.onFrame(k, n, t, p);
    if (k === 11 && tSeek / 12 > 400) throw new SlowSeek(String(Math.round(tSeek / 12)));
  }
  return { raw, mode: 'seek', seekMs: tSeek / n, detMs: tDet / n };
}

// 옛 방식: 원래 속도로 틀면서 장이 바뀔 때마다 찾고 1/15초 표로 맞춘다(기기 빠르기에 따라 결과가 조금 달라진다)
async function byPlay(v, pose, t0, t1, h) {
  const S = [];
  let clock = 0;
  await seekTo(v, t0);
  v.playbackRate = 0.5;   // 장을 덜 놓치게 반 속도
  await new Promise((resolve, reject) => {
    let done = false;
    const end = err => { if (done) return; done = true; v.pause(); document.removeEventListener('visibilitychange', onVis); err ? reject(err) : resolve(); };
    const onFrame = (now, md) => {
      if (done) return;
      const t = md.mediaTime;
      if (t > t1 + 0.05) return end();
      if (t >= t0 - 0.02) {
        try {
          clock = Math.max(clock + 1, Math.round((t - t0) * 1000) + 1);
          const p = toP(pose.detectForVideo(v, clock));
          S.push([t, p]);
          if (h.onFrame) h.onFrame(S.length, 0, t, p);
        } catch (e) { return end(e); }
      }
      v.requestVideoFrameCallback(onFrame);
    };
    const tick = () => {
      if (done) return;
      if (h.stopped && h.stopped()) return end(new Stop());
      if (v.ended || v.currentTime >= t1 + 0.05) return end();
      setTimeout(tick, 100);
    };
    const onVis = () => { if (document.hidden) v.pause(); else if (!done) v.play().catch(end); };
    document.addEventListener('visibilitychange', onVis);
    v.requestVideoFrameCallback(onFrame);
    v.play().then(tick, end);
  });
  v.playbackRate = 1;
  if (S.length < (t1 - t0) * 4) throw new Error(`only ${S.length} frames`);
  const n = Math.max(2, Math.floor((t1 - t0) * FPS + 1e-6) + 1), raw = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const t = t0 + k / FPS;
    while (j + 1 < S.length && S[j + 1][0] <= t) j++;
    const a = S[j], b = S[j + 1];
    let p = null;
    if (a && b && a[0] <= t && a[1] && b[1] && b[0] - a[0] <= 0.25) {
      const f = (t - a[0]) / (b[0] - a[0]);
      p = a[1].map((q, m) => [q[0] + (b[1][m][0] - q[0]) * f, q[1] + (b[1][m][1] - q[1]) * f, Math.min(q[2], b[1][m][2])]);
    } else {
      const c = [a, b].filter(x => x && x[1] && Math.abs(x[0] - t) <= 1 / FPS).sort((x, y) => Math.abs(x[0] - t) - Math.abs(y[0] - t))[0];
      p = c ? c[1].map(q => q.slice()) : null;
    }
    raw.push({ t, p });
  }
  return { raw, mode: 'play', seekMs: 0, detMs: 0 };
}

// 영상 v의 [t0, t1]에서 관절을 찾는다 → { raw: [{t, p}], mode, model, delegate, engine }
export async function extract(v, t0, t1, h = {}) {
  const log = h.log || (() => {});
  let made = await newPose(log, h.stopped);
  try {
    let out;
    try { out = await bySeek(v, made.pose, t0, t1, h); }
    catch (e) {
      if (!(e instanceof SlowSeek) || typeof v.requestVideoFrameCallback !== 'function') throw e;
      log('seek too slow → play', e.message);
      try { made.pose.close(); } catch (e2) { /* 이미 닫힘 */ }
      made = await newPose(log, h.stopped);
      out = await byPlay(v, made.pose, t0, t1, h);
    }
    log(`extract ${out.mode} ${out.raw.length} frames · seek ${out.seekMs.toFixed(1)} ms · detect ${out.detMs.toFixed(1)} ms · ${made.model} ${made.delegate}`);
    return { ...out, model: made.model, delegate: made.delegate, engine: ENGINE };
  } finally {
    try { made.pose.close(); } catch (e) { /* 이미 닫힘 */ }
  }
}

// 한 장만 보기(찍기 전 · 구간 고를 때 촬영 상태 검사용). 따로 둔 추정기를 쓴다
let peekP = null, peekClock = 0;
export async function peek(source) {
  if (!peekP) { peekP = newPose(); peekP.catch(() => { peekP = null; }); }
  const { pose } = await peekP;
  peekClock += 100;
  return toP(pose.detectForVideo(source, peekClock));
}
