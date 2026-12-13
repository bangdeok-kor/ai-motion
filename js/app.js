// app.js — 화면 흐름: 영상 고르기 → 구간 · 몸 정보 → 관절 찾기 → 힘 계산 → 분석 영상 녹화 → 저장 · 공유
// 영상은 이 기기 밖으로 나가지 않는다(서버 없음, index.html의 보안 규칙이 바깥 연결도 막는다).
import { PoseLandmarker, FilesetResolver } from '../mp/vision_bundle.js';
import { FPS, analyze, snapIndex } from './metrics.js';
import { Painter, OW, OH, CARD_S, SHEET_S, COACH_S } from './draw.js';
import { coach, EXERCISES } from './coach.js';
import { judge } from './game.js';
import { physics, repTable, toCSV } from './physics.js';
import { texts, pickLang, nf } from './i18n.js';

const MAX_LEN = 30, DEF_LEN = 20, MIN_LEN = 2;
const SOURCE_URL = 'https://github.com/bangdeok-kor/ai-motion';   // 소스 코드(공개 저장소)

const $ = id => document.getElementById(id);
const v = $('v'), cv = $('cv'), out = $('out'), fileIn = $('file');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const DEV = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 이 컴퓨터에서 시험할 때만
class Stop extends Error {}
// 시험 기록(이 컴퓨터에서만): 사파리 같은 다른 브라우저에서 돌린 결과 · 오류를 파일로 받아 본다
const devLog = [];
function dlog(...a) {
  if (!DEV) return;
  const s = a.map(x => (x instanceof Error ? `${x.name}: ${x.message}` : x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ');
  devLog.push(`${(performance.now() / 1000).toFixed(1)}s ${s}`);
  console.log(s);
}

let lang = pickLang(), tx = texts(lang);
let state = 'home';   // home · picked · scanning · rendering · done · error
let srcUrl = '', outUrl = '', cardUrl = '', sheetUrl = '', coachUrl = '', videoBlob = null, cardBlob = null, sheetBlob = null, coachBlob = null, mimeUsed = '';
let nat = null;   // 찾은 장 그대로(원래 시각) — 힘 계산은 1/15초 표 말고 이것으로 한다
let t0 = 0, t1 = 0, an = null, painter = null, aborted = false, wake = null, posePromise = null, clock = 0, stamp = '';
let msgKey = '', msgArgs = [], warn = '', devOpts = null, want = DEF_LEN, iabApp = '';

// ---------- 글 · 상태 ----------
function applyText() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(el => { const s = tx[el.dataset.t]; if (typeof s === 'string') el.textContent = s; });
  $('tips').replaceChildren(...tx.tips.map((s, i) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = String(i + 1); li.append(b, document.createTextNode(s));
    return li;
  }));
  document.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.l === lang)));
  if (iabApp) $('iabText').textContent = tx.inApp(tx.apps[iabApp]);
  updateTrimInfo();
  refreshMsg();
}
function setMsg(key, ...args) { msgKey = key; msgArgs = args; refreshMsg(); }
function refreshMsg() {
  const s = msgKey ? tx[msgKey] : '';
  $('msg').textContent = typeof s === 'function' ? s(...msgArgs) : (s || '');
  $('warn').textContent = warn ? tx[warn] : '';
}
function setBar(p) { $('bar').style.width = `${(clamp(p, 0, 1) * 100).toFixed(1)}%`; }
function setState(s) {
  state = s;
  const busy = s === 'scanning' || s === 'rendering';
  $('home').hidden = s !== 'home';
  $('work').hidden = s === 'home';
  $('trim').hidden = s !== 'picked';
  $('body').hidden = !(s === 'picked' || ((s === 'done' || s === 'error') && an));
  $('bodyHint').hidden = !(s === 'done' || s === 'error');
  $('work').classList.toggle('done', s === 'done');
  $('go').hidden = s !== 'picked';
  $('track').hidden = !busy;
  $('keep').hidden = !busy;
  $('result').hidden = s !== 'done';
  out.hidden = s !== 'done';
  cv.hidden = s === 'done';
  $('remake').hidden = !(an && (s === 'done' || s === 'error'));
  $('pickOther').hidden = busy;
}
function fail(key, m) {
  aborted = false;
  v.pause();
  setState('error'); setBar(0); setMsg(key, m);
  dlog('fail', key, m || '');
  if (DEV && devOpts?.save) devSave();
}

// ---------- AI(MediaPipe 자세 추정, 이 페이지와 같이 올린 파일에서 읽음) ----------
function loadPose() {
  if (!posePromise) {
    posePromise = (async () => {
      const base = new URL('../mp/', import.meta.url);
      const fs = await FilesetResolver.forVisionTasks(new URL('wasm', base).href);
      const opt = d => ({ baseOptions: { modelAssetPath: new URL('pose_landmarker_lite.task', base).href, delegate: d }, runningMode: 'VIDEO', numPoses: 1 });
      try { const p = await PoseLandmarker.createFromOptions(fs, opt('GPU')); dlog('pose GPU'); return p; }
      catch (e) { console.warn('GPU를 못 써서 CPU로 돌립니다', e); dlog('pose GPU failed → CPU', e); return await PoseLandmarker.createFromOptions(fs, opt('CPU')); }
    })();
    posePromise.catch(() => { posePromise = null; });   // 실패하면 다음에 다시 시도
  }
  return posePromise;
}

function seekTo(t) {
  return new Promise(res => {
    let done = false;
    const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); clearTimeout(to); res(); };
    const to = setTimeout(fin, 1500);
    v.addEventListener('seeked', fin);
    v.currentTime = clamp(t, 0, Math.max(0, v.duration - 0.02));
  });
}

// ---------- 1. 영상 고르기 · 구간 ----------
function useFile(f) {
  an = null; nat = null; videoBlob = cardBlob = sheetBlob = coachBlob = null; warn = '';
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = URL.createObjectURL(f);
  setState('picked'); setBar(0); setMsg('opening');
  $('go').disabled = true;
  v.onloadedmetadata = async () => {
    v.onloadedmetadata = null;
    const D = v.duration;
    if (!Number.isFinite(D) || !v.videoWidth) return fail('errOpen');
    if (D < MIN_LEN) return fail('errShort');
    t0 = clamp(devOpts?.t0 || 0, 0, D - MIN_LEN);
    t1 = Math.min(D, devOpts?.t1 || t0 + DEF_LEN, t0 + MAX_LEN);
    want = t1 - t0;
    for (const r of [$('rs'), $('re')]) { r.max = D.toFixed(2); r.step = '0.1'; }
    $('rs').value = t0; $('re').value = t1;
    updateTrimInfo();
    painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
    try { await v.play(); v.pause(); } catch (e) { /* 소리 없는 영상이라 대개 된다. 안 되면 넘어간다 */ }
    await seekTo(t0);
    painter.scan(v, null);
    $('go').disabled = false;
    setMsg('');
    loadPose().catch(() => {});   // 고르는 동안 AI를 미리 받아 둔다
    if (devOpts?.auto) run();
  };
  v.onerror = () => fail('errOpen');
  v.src = srcUrl;
  v.load();
}

const fmtT = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
function updateTrimInfo() {
  if (!(t1 > t0)) return;
  $('trimInfo').textContent = `${fmtT(t0)} – ${fmtT(t1)} · ${tx.secFmt(nf(lang, t1 - t0, 1))}`;
}
let pvBusy = false, pvWant = null;
async function preview(t) {
  pvWant = t;
  if (pvBusy) return;
  pvBusy = true;
  while (pvWant != null) { const x = pvWant; pvWant = null; await seekTo(x); if (state === 'picked') painter.scan(v, null); }
  pvBusy = false;
}
// 시작을 옮기면 길이는 그대로 따라온다(영상 끝에 닿으면 줄어듦). 길이는 끝을 옮겨서 정한다
$('rs').addEventListener('input', () => {
  const D = v.duration;
  t0 = clamp(+$('rs').value, 0, D - MIN_LEN);
  t1 = Math.min(D, t0 + want);
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t0);
});
$('re').addEventListener('input', () => {
  const D = v.duration;
  t1 = clamp(+$('re').value, MIN_LEN, D);
  if (t1 - t0 > MAX_LEN) t0 = t1 - MAX_LEN;
  if (t1 - t0 < MIN_LEN) t0 = Math.max(0, t1 - MIN_LEN);
  want = t1 - t0;
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t1);
});

// ---------- 몸 정보(선택): 키 · 몸무게 · 도구. 이 기기(localStorage)에만 남긴다 ----------
const BODY_KEY = 'aiMotionBody.v1', BODY_IDS = ['inH', 'inW', 'inTool', 'inTW', 'inEx'];
const numIn = (id, lo, hi) => { const x = parseFloat(String($(id).value).replace(',', '.')); return Number.isFinite(x) && x >= lo && x <= hi ? x : 0; };
function bodyNow() {
  const t = $('inTool').value, tool = t === 'near' || t === 'end' ? t : 'none';
  return { h: numIn('inH', 100, 230), w: numIn('inW', 20, 250), tool, tw: tool === 'none' ? 0 : numIn('inTW', 0.1, 200), ex: EXERCISES.includes($('inEx').value) ? $('inEx').value : 'none' };
}
function bodyUI() { $('twField').hidden = $('inTool').value === 'none'; }
function bodyLoad(over) {
  let b = null;
  try { b = JSON.parse(localStorage.getItem(BODY_KEY) || 'null'); } catch (e) { b = null; }
  b = { ...(b || {}), ...(over || {}) };
  if (b.h != null) $('inH').value = b.h;
  if (b.w != null) $('inW').value = b.w;
  if (b.tool === 'none' || b.tool === 'near' || b.tool === 'end') $('inTool').value = b.tool;
  if (b.tw != null) $('inTW').value = b.tw;
  if (EXERCISES.includes(b.ex)) $('inEx').value = b.ex;
  bodyUI();
}
function bodySave() {
  try { localStorage.setItem(BODY_KEY, JSON.stringify({ h: $('inH').value, w: $('inW').value, tool: $('inTool').value, tw: $('inTW').value, ex: $('inEx').value })); } catch (e) { /* 저장 못 해도 계산은 된다 */ }
}
BODY_IDS.forEach(id => $(id).addEventListener('change', () => { bodyUI(); bodySave(); }));

// 무게중심 · 땅을 누르는 힘 · 부위별 부하(physics.js). 몸 정보를 바꾸고 「다시 만들기」를 누르면 다시 계산한다
function computePhysics() {
  if (!an) return;
  const b = bodyNow(), grid = an.frames.map(f => f.t), ev = an.reps.ok ? an.reps.events : [];
  an.body = b;
  try {
    an.ph = physics(nat || [], { asp: an.asp, grid, heightM: b.h / 100, bodyKg: b.w, toolKg: b.tw, toolMode: b.tool, events: ev });
    an.ph.reps = repTable(an.ph, ev, grid);
  } catch (e) {
    console.error(e); dlog('physics error', e);
    an.ph = { ok: false, reason: 'few', reps: [] };
  }
  try { an.coach = coach(an, b.ex); } catch (e) { console.error(e); an.coach = null; }
  try { an.game = judge(an, b.ex); } catch (e) { console.error(e); an.game = null; }
  dlog('physics', { ok: an.ph.ok, reason: an.ph.reason, scale: an.ph.scale && an.ph.scale.src, cover: an.ph.cover, sigma: an.ph.sigma, body: b });
}

// ---------- 2. 관절 찾기 ----------
// 기본: 원래 속도로 틀면서 영상 장이 바뀔 때마다 관절을 찾는다(장면을 하나씩 찾아가는 것보다 몇 배 빠르다).
// 기기가 느려 건너뛴 장은 앞뒤 장을 이어 1/15초 간격 표로 맞춘다. 장 알림이 없는 브라우저는 1/15초씩 넘기며 찾는다.
let tSeek = 0, tDet = 0;
const toP = r => { const lm = r && r.landmarks && r.landmarks[0]; return lm ? lm.map(q => [q.x, q.y, q.visibility == null ? 1 : q.visibility]) : null; };

async function extractSeek(pose) {
  const n = Math.max(2, Math.floor((t1 - t0) * FPS + 1e-6) + 1), raw = [];
  for (let k = 0; k < n; k++) {
    if (aborted) throw new Stop();
    if (document.hidden) await new Promise(r => {   // 다른 화면에 가 있는 동안은 쉬었다가 돌아오면 이어서
      const on = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', on); r(); } };
      document.addEventListener('visibilitychange', on);
    });
    const t = t0 + k / FPS;
    const a0 = performance.now();
    await seekTo(t);
    const a1 = performance.now();
    clock += 1000 / FPS;
    const p = toP(pose.detectForVideo(v, clock));
    if (DEV) { tSeek += a1 - a0; tDet += performance.now() - a1; }
    raw.push({ t, p });
    painter.scan(v, p);
    const q = (k + 1) / n;
    setBar(q * 0.55); setMsg('scanning', Math.round(q * 100));
  }
  dlog(`extractSeek ${n} frames: seek ${(tSeek / n).toFixed(1)} ms · detect ${(tDet / n).toFixed(1)} ms`);
  return { raw, native: raw.filter(f => f.p) };
}

async function extractPlay(pose) {
  const S = [];   // [영상 시각, 관절]
  const base = clock;   // clock = 마지막으로 쓴 시각. 중간에 실패해도 다음 시각이 늘 더 크게
  await seekTo(t0);
  v.playbackRate = 1;
  await new Promise((resolve, reject) => {
    let done = false, slowChecked = false;
    const end = err => {
      if (done) return;
      done = true; v.pause();
      document.removeEventListener('visibilitychange', onVis);
      err ? reject(err) : resolve();
    };
    const onFrame = (now, md) => {
      if (done) return;
      const t = md.mediaTime;
      if (t > t1 + 0.05) return end();
      if (t >= t0 - 0.02) {
        try {
          clock = Math.max(clock + 1, base + (t - t0) * 1000);
          const a1 = performance.now(), p = toP(pose.detectForVideo(v, clock));
          if (DEV) tDet += performance.now() - a1;
          S.push([t, p]);
          painter.scan(v, p);
        } catch (e) { return end(e); }
        // 2초쯤 해 봐서 1초에 12장도 못 찾는 기기면 반 속도로 튼다(손이 빠른 동작을 놓치지 않게).
        // 4장도 못 찾으면 틀면서 찾기를 그만두고 한 장씩 찾는다
        if (!slowChecked && t - t0 > 2) {
          slowChecked = true;
          const rate = S.length / (t - t0);
          if (rate < 4) return end(new Error(`only ${rate.toFixed(1)} frames/s`));
          if (rate < 12) v.playbackRate = 0.5;
        }
      }
      v.requestVideoFrameCallback(onFrame);
    };
    const tick = () => {
      if (done) return;
      if (aborted) return end(new Stop());
      const q = clamp((v.currentTime - t0) / (t1 - t0), 0, 1);
      setBar(q * 0.55); setMsg('scanning', Math.round(q * 100));
      if (v.ended || v.currentTime >= t1 + 0.05) return end();
      requestAnimationFrame(tick);
    };
    const onVis = () => { if (document.hidden) v.pause(); else if (!done) v.play().catch(end); };
    document.addEventListener('visibilitychange', onVis);
    v.requestVideoFrameCallback(onFrame);
    v.play().then(() => requestAnimationFrame(tick), end);
  });
  v.playbackRate = 1;
  if (S.length < (t1 - t0) * 4) throw new Error(`only ${S.length} frames`);
  dlog(`extractPlay ${S.length} samples for ${(t1 - t0).toFixed(1)} s · detect ${(tDet / Math.max(1, S.length)).toFixed(1)} ms · rate ${v.playbackRate}`);
  // 1/15초 간격 표로 맞추기: 앞뒤 장이 0.25초 안이면 이어 메우고, 아니면 가까운 장(1/15초 안)을 쓴다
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
  return { raw, native: S.filter(x => x[1]).map(([t, p]) => ({ t, p })) };
}

async function extract(pose) {
  clock += 10000;   // MediaPipe는 시각이 늘 늘어나야 한다. 영상이 바뀌어도 겹치지 않게 띄운다
  tSeek = tDet = 0;
  if (typeof v.requestVideoFrameCallback === 'function' && !(DEV && devOpts && devOpts.seek)) {
    try { return await extractPlay(pose); }
    catch (e) { if (e instanceof Stop) throw e; console.warn('틀면서 찾기가 안 돼서 한 장씩 찾습니다', e); dlog('play failed → seek', e); clock += 10000; }
  }
  return extractSeek(pose);
}

async function run() {
  if (state !== 'picked') return;
  aborted = false; warn = '';
  dlog('run', { t0, t1, vw: v.videoWidth, vh: v.videoHeight, rvfc: typeof v.requestVideoFrameCallback === 'function' });
  setState('scanning'); setBar(0); setMsg('loadingAI');
  lock();
  try {
    let pose;
    try { pose = await loadPose(); } catch (e) { console.error(e); return fail('errAI'); }
    painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
    const { raw, native } = await extract(pose);
    nat = native;
    an = analyze(raw, v.videoWidth / v.videoHeight);
    if (DEV) { window.__an = an; window.__raw = { asp: v.videoWidth / v.videoHeight, vw: v.videoWidth, vh: v.videoHeight, raw, native }; }
    if (an.poseFrac < 0.2) { an = null; return fail('errNobody'); }
    if (an.poseFrac < 0.6) warn = 'warnPartial';
    computePhysics();
    await render();
  } catch (e) {
    console.error(e); dlog('error', e);
    fail(e instanceof Stop ? 'errHidden' : 'err', e && e.message);
  } finally { unlock(); }
}
$('go').addEventListener('click', run);

// ---------- 3. 분석 영상 녹화(원래 속도로 틀며 그린 화면을 그대로 녹화) + 끝 기록 카드 3초 ----------
function makeRecorder() {
  if (!window.MediaRecorder || !cv.captureStream) return null;
  const types = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4;codecs=avc1.42e028', 'video/mp4;codecs=avc1',
    'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  mimeUsed = types.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
  dlog('recorder', mimeUsed || '(default)');
  const stream = cv.captureStream(30);
  try { return new MediaRecorder(stream, { ...(mimeUsed ? { mimeType: mimeUsed } : {}), videoBitsPerSecond: 8e6 }); }
  catch (e) { console.warn(e); try { mimeUsed = ''; return new MediaRecorder(stream); } catch (e2) { return null; } }
}

// onStart: 영상이 실제로 움직이기 시작한 때 녹화를 켠다(앞머리에 멈춘 장면이 끼지 않게)
function playThrough(onStart) {
  return new Promise((resolve, reject) => {
    let done = false, last = -1;
    const end = err => { if (done) return; done = true; v.pause(); err ? reject(err) : resolve(); };
    const useV = typeof v.requestVideoFrameCallback === 'function';
    // 영상 장이 바뀔 때마다 그린다(초당 32장 넘게는 그리지 않음)
    const onV = (now, md) => {
      if (done) return;
      const t = md.mediaTime;
      if (t >= t1) return end();
      if (t - last >= 1 / 32) { painter.frame(v, t); last = t; }
      v.requestVideoFrameCallback(onV);
    };
    const tick = () => {
      if (done) return;
      if (aborted) return end(new Stop());
      const t = v.currentTime;
      setBar(0.55 + 0.4 * clamp((t - t0) / (t1 - t0), 0, 1));
      if (t >= t1 - 1e-3 || v.ended) return end();
      if (!useV) painter.frame(v, t);
      requestAnimationFrame(tick);
    };
    if (useV) v.requestVideoFrameCallback(onV);
    v.play().then(() => { if (onStart) onStart(); requestAnimationFrame(tick); }, e => end(e));
  });
}

function endCard() {
  return new Promise((resolve, reject) => {
    const s = performance.now();
    const f = () => {
      if (aborted) return reject(new Stop());
      const e = (performance.now() - s) / 1000;
      painter.ending(v, e);
      const total = CARD_S + SHEET_S + (an.coach ? COACH_S : 0);
      setBar(0.95 + 0.05 * Math.min(1, e / total));
      if (e < total) requestAnimationFrame(f); else resolve();
    };
    requestAnimationFrame(f);
  });
}

async function makeCard() {
  const c = Object.assign(document.createElement('canvas'), { width: OW, height: OH });
  painter.card(c.getContext('2d'), 1);
  cardBlob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = cardBlob ? URL.createObjectURL(cardBlob) : '';
  $('cardImg').src = cardUrl;
}

async function makeSheet() {
  const c = Object.assign(document.createElement('canvas'), { width: OW, height: OH });
  painter.sheet(c.getContext('2d'), 1);
  sheetBlob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (sheetUrl) URL.revokeObjectURL(sheetUrl);
  sheetUrl = sheetBlob ? URL.createObjectURL(sheetBlob) : '';
  $('sheetImg').src = sheetUrl;
}

async function makeCoach() {
  const on = !!(an && an.coach);
  $('coachImg').hidden = !on; $('coachRow').hidden = !on;
  if (!on) { coachBlob = null; return; }
  const c = Object.assign(document.createElement('canvas'), { width: OW, height: OH });
  painter.coach(c.getContext('2d'), 1);
  coachBlob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (coachUrl) URL.revokeObjectURL(coachUrl);
  coachUrl = coachBlob ? URL.createObjectURL(coachBlob) : '';
  $('coachImg').src = coachUrl;
}

async function render() {
  aborted = false;
  setState('rendering'); setMsg('rendering');
  painter = new Painter(cv, v.videoWidth, v.videoHeight, an, tx);
  const iS = snapIndex(an);
  await seekTo(an.frames[iS].t);
  painter.makeSnap(v, iS);
  await makeCard();
  await makeSheet();
  await makeCoach();
  await seekTo(t0);
  painter.frame(v, t0);
  stamp = stampNow();
  videoBlob = null;
  const rec = makeRecorder();
  if (!rec) { finish(); setMsg('errNoRec'); return; }
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  try {
    await playThrough(() => rec.start(1000));
    await endCard();
  } finally {
    if (rec.state !== 'inactive') rec.stop(); else rec.onstop && rec.onstop();
  }
  await stopped;
  const type = (rec.mimeType || mimeUsed || 'video/webm').split(';')[0];
  videoBlob = new Blob(chunks, { type });
  finish();
}

function finish() {
  if (outUrl) URL.revokeObjectURL(outUrl);
  outUrl = videoBlob ? URL.createObjectURL(videoBlob) : '';
  out.src = outUrl;
  $('saveVideo').hidden = !videoBlob;
  setState('done'); setBar(1);
  setMsg(videoBlob && !/mp4/.test(videoBlob.type) ? 'webmNote' : 'done');
  if (outUrl) out.play().catch(() => {});
  if (DEV && devOpts?.save) devSave();
}

$('remake').addEventListener('click', async () => {
  if (!an || state === 'scanning' || state === 'rendering') return;
  lock();
  try { computePhysics(); await render(); }
  catch (e) { console.error(e); fail(e instanceof Stop ? 'errHidden' : 'err', e && e.message); }
  finally { unlock(); }
});

// ---------- 4. 저장 · 공유 ----------
const ext = type => (/mp4/.test(type || '') ? 'mp4' : 'webm');
function stampNow() {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
}
async function save(blob, name) {
  if (!blob) return;
  const file = new File([blob], name, { type: blob.type });
  // 휴대폰은 공유 창(사진에 저장 · 인스타로 보내기), 컴퓨터는 바로 내려받기
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); setMsg('saved'); return; }
    catch (e) { if (e && e.name === 'AbortError') { setMsg('canceled'); return; } }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  setMsg('saved');
}
$('saveVideo').addEventListener('click', () => save(videoBlob, `ai-motion-${stamp}.${ext(videoBlob && videoBlob.type)}`));
$('saveCard').addEventListener('click', () => save(cardBlob, `ai-motion-card-${stamp}.png`));
$('saveCoach').addEventListener('click', () => save(coachBlob, `ai-motion-coach-${stamp}.png`));
$('saveSheet').addEventListener('click', () => save(sheetBlob, `ai-motion-data-${stamp}.png`));
$('saveCsv').addEventListener('click', () => { if (an) save(new Blob(['\ufeff' + toCSV(an)], { type: 'text/csv' }), `ai-motion-data-${stamp}.csv`); });

// ---------- 화면 꺼짐 막기 · 다른 화면으로 넘어갔을 때 ----------
async function lock() {
  try {
    if ('wakeLock' in navigator && !wake) {
      wake = await navigator.wakeLock.request('screen');
      wake.addEventListener('release', () => { wake = null; });
    }
  } catch (e) { wake = null; }
}
function unlock() { try { if (wake) wake.release(); } catch (e) { /* 이미 풀림 */ } wake = null; }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (state === 'rendering') aborted = true; }
  else if (state === 'scanning' || state === 'rendering') lock();
});

// ---------- 인스타 · 카톡 안에서 열렸을 때 ----------
function inAppSetup() {
  const ua = navigator.userAgent || '';
  const hit = [[/Barcelona/i, 'threads'], [/Instagram/i, 'ig'], [/FBAN|FBAV|FB_IAB|FBIOS/i, 'fb'], [/KAKAOTALK/i, 'kakao'],
    [/NAVER\(inapp/i, 'naver'], [/Line\//i, 'line'], [/TikTok|musical_ly|Bytedance/i, 'tiktok']].find(([re]) => re.test(ua));
  if (!hit) return;
  iabApp = hit[1];
  $('iabText').textContent = tx.inApp(tx.apps[iabApp]);
  $('iab').hidden = false;
  $('iabUrl').textContent = location.href;
  $('openOut').addEventListener('click', () => {
    const here = location.href;
    if (/KAKAOTALK/i.test(ua)) location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(here)}`;
    else if (/Android/i.test(ua)) location.href = `intent://${here.replace(/^https?:\/\//, '')}#Intent;scheme=https;package=com.android.chrome;end`;
    else location.href = `x-safari-${here}`;
  });
  $('copyLink').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); $('iabMsg').textContent = tx.copied; }
    catch (e) { $('iabUrl').hidden = false; }
  });
  $('iabClose').addEventListener('click', () => { $('iab').hidden = true; });
}

// ---------- 시작 ----------
fileIn.addEventListener('change', () => {
  const f = fileIn.files && fileIn.files[0];
  fileIn.value = '';
  if (f && state !== 'scanning' && state !== 'rendering') useFile(f);
});
$('pickOther').addEventListener('click', () => fileIn.click());
document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => {
  lang = b.dataset.l; tx = texts(lang);
  if (painter) painter.setTexts(tx);
  applyText();
  if (state === 'done' && an) { makeCard(); makeSheet(); makeCoach(); }
}));
if (SOURCE_URL) { $('srcLink').href = SOURCE_URL; $('srcItem').hidden = false; }
bodyLoad();
applyText();
setState('home');
inAppSetup();

// ---------- 이 컴퓨터에서 시험할 때만: ?src=시험영상&t0=&t1=&auto=1&save=1 ----------
async function devSave() {
  const id = stamp || stampNow();
  const csv = an && an.ph ? new Blob([toCSV(an)], { type: 'text/csv' }) : null;
  for (const [b, name] of [[videoBlob, `out-${id}.${ext(videoBlob && videoBlob.type)}`], [cardBlob, `card-${id}.png`], [sheetBlob, `sheet-${id}.png`], [coachBlob, `coach-${id}.png`], [csv, `data-${id}.csv`]]) {
    if (b) await fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body: b });
  }
  const R = an && an.reps;
  const rep = {
    ua: navigator.userAgent, state, msg: $('msg').textContent, mime: mimeUsed, videoType: videoBlob && videoBlob.type,
    videoSize: videoBlob && videoBlob.size, cardSize: cardBlob && cardBlob.size,
    an: an && { frames: an.frames.length, poseFrac: an.poseFrac, focus: an.focus, reps: R && { ok: R.ok, events: R.events, n: R.events.length, signal: R.signal, mean: R.mean, sd: R.sd } },
    ph: an && an.ph && { ok: an.ph.ok, reason: an.ph.reason, scale: an.ph.scale, sigma: an.ph.sigma, cover: an.ph.cover, toolMode: an.ph.toolMode, stats: an.ph.stats, handMax: an.ph.handMax, reps: an.ph.reps, coach: an.coach, game: an.game && { grade: an.game.grade, total: an.game.total, avg: an.game.avg, maxCombo: an.game.maxCombo, counts: an.game.counts, reps: an.game.reps.map(r => [r.n, r.tier, r.score, r.timing]) }, body: an.body, native: nat && nat.length },
    log: devLog,
  };
  await fetch(`/__save?name=${encodeURIComponent(`report-${id}.json`)}`, { method: 'POST', body: JSON.stringify(rep, null, 1) });
  console.log('devSave', id, mimeUsed);
}
if (DEV) {
  const q = new URLSearchParams(location.search), src = q.get('src');
  devOpts = { t0: +q.get('t0') || 0, t1: +q.get('t1') || 0, auto: q.get('auto') === '1', save: q.get('save') === '1', seek: q.get('seek') === '1' };
  if (q.has('h') || q.has('w') || q.has('tool') || q.has('ex')) bodyLoad({ h: q.get('h') || '', w: q.get('w') || '', tool: q.get('tool') || 'none', tw: q.get('tw') || '', ex: q.get('ex') || 'none' });
  window.__dev = { state: () => state, mime: () => mimeUsed, video: () => videoBlob, card: () => cardBlob, an: () => an };
  if (src && /^[\w./-]+$/.test(src)) {
    fetch(src).then(r => r.blob()).then(b => useFile(new File([b], src.split('/').pop(), { type: b.type || 'video/mp4' })));
  }
}
