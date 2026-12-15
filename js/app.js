// app.js — 화면 흐름: 영상 고르기 → 구간 · 몸 정보 → 관절 찾기 → 힘 계산 → 분석 영상 녹화 → 저장 · 공유
// 영상은 이 기기 밖으로 나가지 않는다(서버 없음, index.html의 보안 규칙이 바깥 연결도 막는다).
import { PoseLandmarker, FilesetResolver } from '../mp/vision_bundle.js';
import { FPS, analyze, snapIndex, fixSides } from './metrics.js';
import { Painter, OW, OH, CARD_S, SHEET_S, COACH_S } from './draw.js';
import { coach, EXERCISES } from './coach.js';
import { judge } from './game.js';
import { STAGES, stagePlan, schedule, renderMusic } from './music.js';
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
let found = null;   // 찾은 그대로의 관절(왼쪽 · 오른쪽 바로잡기 전). 「찍은 방향」을 바꾸면 이것으로 다시 잰다
let t0 = 0, t1 = 0, an = null, painter = null, aborted = false, wake = null, posePromise = null, clock = 0, stamp = '';
let msgKey = '', msgArgs = [], warn = '', devOpts = null, want = DEF_LEN, iabApp = '';
let stageRun = null;   // 카메라 스테이지로 찍은 영상: { n, m0(곡 시작, 영상 시각) }
const fin = Number.isFinite;

// ---------- 소리(Web Audio). 휴대폰은 누른 순간에만 소리를 켤 수 있어서 버튼마다 깨운다 ----------
let actx = null;
function ensureAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';   // 아이폰 무음 스위치에도 들리게
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  } catch (e) { return null; }
}

// ---------- 글 · 상태 ----------
function applyText() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(el => { const s = tx[el.dataset.t]; if (typeof s === 'string') el.textContent = s; });
  $('tips').replaceChildren(...tx.tips.map((s, i) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = String(i + 1); li.append(b, document.createTextNode(s));
    return li;
  }));
  $('stTips').replaceChildren(...tx.stTips.map((x, i) => {
    const li = document.createElement('li'), b = document.createElement('b');
    b.textContent = String(i + 1); li.append(b, document.createTextNode(x));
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
  $('stages').hidden = s !== 'stages';
  $('play').hidden = s !== 'playing';
  $('work').hidden = s === 'home' || s === 'stages' || s === 'playing';
  $('toStages').hidden = !(s === 'done' || s === 'error');
  if (s !== 'done') $('stRes').hidden = true;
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
function useFile(f, preset) {
  const o = preset || devOpts;
  an = null; nat = null; found = null; videoBlob = cardBlob = sheetBlob = coachBlob = null; warn = '';
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = URL.createObjectURL(f);
  setState('picked'); setBar(0); setMsg('opening');
  $('go').disabled = true;
  v.onloadedmetadata = async () => {
    v.onloadedmetadata = null;
    if (v.duration === Infinity) await fixDuration();   // 브라우저가 바로 녹화한 webm은 길이가 비어 있다
    const D = v.duration;
    if (!Number.isFinite(D) || !v.videoWidth) return fail('errOpen');
    if (D < MIN_LEN) return fail('errShort');
    t0 = clamp(o?.t0 || 0, 0, D - MIN_LEN);
    t1 = Math.min(D, o?.t1 || t0 + DEF_LEN, t0 + MAX_LEN);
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
    if (o?.auto) run();
  };
  v.onerror = () => fail('errOpen');
  v.src = srcUrl;
  v.load();
}

function fixDuration() {
  return new Promise(res => {
    const done = () => { v.removeEventListener('durationchange', on); clearTimeout(to); v.currentTime = 0; res(); };
    const on = () => { if (Number.isFinite(v.duration)) done(); };
    const to = setTimeout(done, 4000);
    v.addEventListener('durationchange', on);
    v.currentTime = 1e7;
  });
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
const BODY_KEY = 'aiMotionBody.v1', BODY_IDS = ['inH', 'inW', 'inTool', 'inTW', 'inEx', 'inView'];
const numIn = (id, lo, hi) => { const x = parseFloat(String($(id).value).replace(',', '.')); return Number.isFinite(x) && x >= lo && x <= hi ? x : 0; };
function bodyNow() {
  const t = $('inTool').value, tool = t === 'near' || t === 'end' ? t : 'none';
  return { h: numIn('inH', 100, 230), w: numIn('inW', 20, 250), tool, tw: tool === 'none' ? 0 : numIn('inTW', 0.1, 200), ex: EXERCISES.includes($('inEx').value) ? $('inEx').value : 'none', view: viewNow() };
}
const viewNow = () => ($('inView').value === 'back' ? 'back' : 'front');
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
  if (b.view === 'front' || b.view === 'back') $('inView').value = b.view;
  bodyUI();
}
function bodySave() {
  try { localStorage.setItem(BODY_KEY, JSON.stringify({ h: $('inH').value, w: $('inW').value, tool: $('inTool').value, tw: $('inTW').value, ex: $('inEx').value, view: $('inView').value })); } catch (e) { /* 저장 못 해도 계산은 된다 */ }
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
  const sn = +$('inStage').value || 0;
  let st = null;
  if (sn) {
    const pl = stagePlan(sn, b.ex, devOpts?.bpm);
    st = { n: sn, bpm: pl.bpm, rep: pl.rep, name: pl.name, stars: pl.stars, m0: stageRun && stageRun.n === sn ? stageRun.m0 : null };
  }
  try { an.game = judge(an, b.ex, st); } catch (e) { console.error(e); an.game = null; }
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

// 찾은 관절 → 왼쪽 · 오른쪽 바로잡기(뒤에서 찍었을 때) → 반복 · 각도 재기
function measure() {
  const view = viewNow(), a = found.asp, fr = fixSides(found.raw, a, view);
  nat = fixSides(found.native, a, view).frames;
  an = analyze(fr.frames, a);
  an.view = view; an.swapped = fr.swapped;
  if (DEV) window.__an = an;
  dlog('sides', { view, swapped: fr.swapped, of: found.raw.filter(f => f.p).length });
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
    found = { raw, native, asp: v.videoWidth / v.videoHeight };
    measure();
    if (DEV) { window.__raw = { asp: v.videoWidth / v.videoHeight, vw: v.videoWidth, vh: v.videoHeight, raw, native }; }
    if (an.poseFrac < 0.2) { an = null; return fail('errNobody'); }
    if (an.poseFrac < 0.6) warn = 'warnPartial';
    computePhysics();
    await render();
  } catch (e) {
    console.error(e); dlog('error', e);
    fail(e instanceof Stop ? 'errHidden' : 'err', e && e.message);
  } finally { unlock(); }
}
$('go').addEventListener('click', () => { ensureAudio(); run(); });

// ---------- 3. 분석 영상 녹화(원래 속도로 틀며 그린 화면을 그대로 녹화) + 끝 기록 카드 3초 ----------
function makeRecorder(audioTrack) {
  if (!window.MediaRecorder || !cv.captureStream) return null;
  const types = audioTrack ? ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.4d0028', 'video/mp4;codecs=avc1.42e028', 'video/mp4;codecs=avc1',
      'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  mimeUsed = types.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
  dlog('recorder', mimeUsed || '(default)');
  const vs = cv.captureStream(30), stream = audioTrack ? new MediaStream([...vs.getVideoTracks(), audioTrack]) : vs;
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
  // 스테이지면 곡을 결과 영상에 넣는다. 카메라로 찍었으면 실제로 곡이 나온 자리, 아니면 반복 자리에 마디 첫 박이 오게
  let mus = null;
  const G = an.game;
  if (G && G.stage) {
    const ac = ensureAudio();
    try {
      if (ac && ac.createMediaStreamDestination) {
        const pl = stagePlan(G.stage.n, an.body.ex, devOpts?.bpm);
        const ms = stageRun && stageRun.n === G.stage.n && fin(stageRun.m0) ? stageRun.m0 : G.m0 - Math.ceil((G.m0 - t0) / pl.bar) * pl.bar;
        const tail = CARD_S + SHEET_S + (an.coach ? COACH_S : 0) + 1.5;
        const buf = await renderMusic({ ...pl, bars: Math.max(1, Math.ceil((t1 - ms) / pl.bar)) }, t1 - ms + tail, an.body.ex);
        if (buf) mus = { ac, buf, dest: ac.createMediaStreamDestination(), offset: Math.max(0, t0 - ms), delay: Math.max(0, ms - t0) };
      }
    } catch (e) { console.warn('곡을 못 넣어서 소리 없이 만듭니다', e); dlog('music error', e); mus = null; }
  }
  let rec = makeRecorder(mus && mus.dest.stream.getAudioTracks()[0]);
  if (!rec && mus) { mus = null; rec = makeRecorder(); }
  if (!rec) { finish(); setMsg('errNoRec'); return; }
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  let src = null;
  try {
    await playThrough(() => {
      rec.start(1000);
      if (mus) {
        src = mus.ac.createBufferSource(); src.buffer = mus.buf;
        src.connect(mus.dest); src.connect(mus.ac.destination);   // 만드는 동안 들리기도 한다(다시 보기)
        src.start(mus.ac.currentTime + mus.delay, mus.offset);
      }
    });
    await endCard();
  } finally {
    if (rec.state !== 'inactive') rec.stop(); else rec.onstop && rec.onstop();
    try { if (src) src.stop(); } catch (e) { /* 이미 멈춤 */ }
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
  stageResult();
  if (outUrl) {
    out.muted = !(an && an.game && an.game.stage);
    out.play().catch(() => { out.muted = true; out.play().catch(() => {}); });
  }
  if (DEV && devOpts?.save) devSave();
}

$('remake').addEventListener('click', async () => {
  if (!an || state === 'scanning' || state === 'rendering') return;
  ensureAudio();
  lock();
  try {
    if (found && an.view !== viewNow()) measure();   // 찍은 방향을 바꿨으면 관절부터 다시 잰다
    computePhysics(); await render();
  }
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

// ---------- 스테이지: 곡을 틀고 카메라로 찍은 뒤 곡 박자로 판정 ----------
const PROG_KEY = 'aiMotionStage.v1', RANK = { S: 5, A: 4, B: 3, C: 2, D: 1 };
function prog() {
  try { const p = JSON.parse(localStorage.getItem(PROG_KEY) || 'null'); if (p && p.open) return p; } catch (e) { /* 처음 */ }
  return { open: 1, best: {} };
}
function progSave(p) { try { localStorage.setItem(PROG_KEY, JSON.stringify(p)); } catch (e) { /* 못 남겨도 게임은 된다 */ } }
let selStage = 1, camFacing = 'user', listen = null, play = null;

function stageList() {
  const P = prog(), all = DEV && devOpts?.unlock;
  $('stList').replaceChildren(...STAGES.map(S => {
    const b = document.createElement('button'), open = all || S.n <= P.open;
    b.type = 'button'; b.className = 'st-item'; b.disabled = !open;
    b.setAttribute('aria-pressed', String(S.n === selStage));
    const pl = stagePlan(S.n, $('stEx').value);
    const add = (cls, txt) => { const e = document.createElement('span'); e.className = cls; e.textContent = txt; b.append(e); };
    add('st-n', `STAGE ${S.n}`);
    add('st-name', S.name);
    add('st-bpm', `${S.bpm} BPM · ${tx.perMin(Math.round(60 / pl.rep))}`);
    add('st-stars', '★'.repeat(S.stars) + '☆'.repeat(4 - S.stars));
    add('st-best', open ? (P.best[S.n] ? `${tx.best} ${P.best[S.n]}` : '') : tx.locked);
    b.addEventListener('click', () => { selStage = S.n; stopListen(); stageList(); });
    return b;
  }));
  $('stCam').textContent = camFacing === 'user' ? tx.camFront : tx.camBack;
  $('stListen').textContent = listen ? tx.stListenStop : tx.stListen;
}
function openStages() {
  $('stEx').innerHTML = $('inEx').innerHTML;
  applyText();
  $('stEx').value = $('inEx').value;
  $('stView').value = $('inView').value;
  const P = prog();
  if (!(DEV && devOpts?.unlock) && selStage > P.open) selStage = P.open;
  $('stMsg').textContent = '';
  setState('stages');
  stageList();
}
function stopListen() {
  if (!listen) return;
  try { listen.out.disconnect(); } catch (e) { /* 이미 끊김 */ }
  clearTimeout(listen.to); listen = null;
  $('stListen').textContent = tx.stListen;
}
$('stageOpen').addEventListener('click', () => { ensureAudio(); openStages(); });
$('stHome').addEventListener('click', () => { stopListen(); setState('home'); });
$('toStages').addEventListener('click', () => { ensureAudio(); openStages(); });
$('stEx').addEventListener('change', () => { $('inEx').value = $('stEx').value; bodySave(); stageList(); });
$('stView').addEventListener('change', () => { $('inView').value = $('stView').value; bodySave(); });
$('stCam').addEventListener('click', () => { camFacing = camFacing === 'user' ? 'environment' : 'user'; stageList(); });
$('stListen').addEventListener('click', () => {
  if (listen) return stopListen();
  const ac = ensureAudio();
  if (!ac) return;
  const pl = { ...stagePlan(selStage, $('stEx').value, devOpts?.bpm), bars: 4 };
  const sch = schedule(ac, ac.destination, pl, ac.currentTime + 0.1, { count: false, ex: $('stEx').value });
  listen = { out: sch.out, to: setTimeout(stopListen, (sch.end - ac.currentTime) * 1000 + 300) };
  $('stListen').textContent = tx.stListenStop;
});

const sleepMs = ms => new Promise(r => setTimeout(r, ms));
async function startStage() {
  if (play) return;
  stopListen();
  const ac = ensureAudio(), ex = $('stEx').value;
  if (!ac || !window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('stMsg').textContent = tx.errStageDev; return; }
  const pl = stagePlan(selStage, ex, devOpts?.bpm);
  let cam;
  try { cam = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: camFacing, width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } } }); }
  catch (e) { console.warn(e); dlog('camera', e); $('stMsg').textContent = tx.errCam; return; }
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mt = types.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
  let rec;
  try { rec = new MediaRecorder(cam, { ...(mt ? { mimeType: mt } : {}), videoBitsPerSecond: 6e6 }); }
  catch (e) { cam.getTracks().forEach(k => k.stop()); $('stMsg').textContent = tx.errStageDev; return; }
  const cv2 = $('cam');
  cv2.srcObject = cam; cv2.classList.toggle('mirror', camFacing === 'user');
  setState('playing'); lock();
  $('pTop').textContent = `STAGE ${pl.n} · ${pl.name} · ${pl.bpm} BPM`;
  $('pMsg').textContent = tx.pMsg;
  try { await cv2.play(); } catch (e) { /* 소리 없는 카메라라 대개 된다 */ }
  await sleepMs(400);   // 카메라 밝기가 자리 잡게
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { rec.onstop = r; });
  let recAt = 0;
  await new Promise(r => { rec.onstart = () => { recAt = performance.now(); r(); }; rec.start(1000); });
  const when = ac.currentTime + 0.5;
  const sch = schedule(ac, ac.destination, pl, when, { count: true, ex });
  // 곡 시각 → 이 페이지 시각(소리가 스피커에서 나오는 늦음까지)
  const ts = ac.getOutputTimestamp ? ac.getOutputTimestamp() : null;
  const lat = (ac.outputLatency || ac.baseLatency || 0) * 1000;
  const perfOf = ct => (ts && ts.performanceTime ? ts.performanceTime + (ct - ts.contextTime) * 1000 : performance.now() + (ct - ac.currentTime) * 1000) + lat;
  const m0 = (perfOf(sch.start) - recAt) / 1000;
  play = { stop: false };
  const beats = [...document.querySelectorAll('.p-beats i')], per = pl.rep / pl.beat;
  await new Promise(res => {
    const f = () => {
      const t = ac.currentTime;
      if (play.stop || t >= sch.end + 0.35) return res();
      if (t < sch.start) {
        const k = Math.floor((t - when) / pl.beat);
        $('pCount').textContent = k < 0 ? '' : ['3', '2', '1', 'GO'][Math.min(3, k)];
        $('pBar').style.width = '0%';
      } else {
        const b = Math.floor((t - sch.start) / pl.beat), into = (t - sch.start) - b * pl.beat;
        $('pCount').textContent = t - sch.start < pl.beat * 0.8 ? 'GO' : '';
        beats.forEach((e, i) => e.classList.toggle('on', i === b % 4));
        $('pRep').classList.toggle('on', b % per === 0 && into < 0.22);
        $('pBar').style.width = `${(clamp((t - sch.start) / pl.play, 0, 1) * 100).toFixed(1)}%`;
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const quit = play.stop;
  try { sch.out.disconnect(); } catch (e) { /* 이미 끊김 */ }
  rec.stop(); await stopped;
  cam.getTracks().forEach(k => k.stop()); cv2.srcObject = null;
  beats.forEach(e => e.classList.remove('on')); $('pRep').classList.remove('on'); $('pCount').textContent = '';
  play = null; unlock();
  if (quit) { openStages(); return; }
  const type = (rec.mimeType || mt || 'video/webm').split(';')[0];
  const file = new File([new Blob(chunks, { type })], `stage${pl.n}.${/mp4/.test(type) ? 'mp4' : 'webm'}`, { type });
  dlog('stage recorded', { n: pl.n, bpm: pl.bpm, m0, size: file.size, type, lat });
  stageRun = { n: pl.n, m0 };
  $('inStage').value = String(pl.n);
  useFile(file, { t0: Math.max(0, m0), t1: m0 + pl.play, auto: true });
}
$('stStart').addEventListener('click', startStage);
$('pStop').addEventListener('click', () => { if (play) play.stop = true; });

// 결과: B 이상이면 클리어, 다음 스테이지를 연다
function stageResult() {
  const G = an && an.game, el = $('stRes');
  if (!G || !G.stage || state !== 'done') { el.hidden = true; return; }
  el.hidden = false;
  const n = G.stage.n, P = prog();
  let line = G.clear ? tx.stClear(n) : tx.stFail;
  if (G.clear) {
    if (!P.best[n] || RANK[G.grade] > RANK[P.best[n]]) P.best[n] = G.grade;
    if (n >= P.open && n < STAGES.length) { P.open = n + 1; line += ' ' + tx.stOpen(n + 1); }
    else if (n === STAGES.length) line += ' ' + tx.allClear;
    progSave(P);
  }
  el.textContent = line;
  el.classList.toggle('clear', !!G.clear);
}

// ---------- 시작 ----------
fileIn.addEventListener('change', () => {
  const f = fileIn.files && fileIn.files[0];
  fileIn.value = '';
  if (f && state !== 'scanning' && state !== 'rendering') { stageRun = null; $('inStage').value = '0'; useFile(f); }
});
$('pickOther').addEventListener('click', () => fileIn.click());
document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => {
  lang = b.dataset.l; tx = texts(lang);
  if (painter) painter.setTexts(tx);
  applyText();
  if (state === 'done' && an) { makeCard(); makeSheet(); makeCoach(); stageResult(); }
  stageList();
}));
$('inStage').append(...STAGES.map(S => { const o = document.createElement('option'); o.value = String(S.n); o.textContent = `STAGE ${S.n} · ${S.name} · ${S.bpm} BPM`; return o; }));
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
    ph: an && an.ph && { ok: an.ph.ok, reason: an.ph.reason, scale: an.ph.scale, sigma: an.ph.sigma, cover: an.ph.cover, toolMode: an.ph.toolMode, stats: an.ph.stats, handMax: an.ph.handMax, reps: an.ph.reps, coach: an.coach, game: an.game && { grade: an.game.grade, total: an.game.total, avg: an.game.avg, maxCombo: an.game.maxCombo, counts: an.game.counts, reps: an.game.reps.map(r => [r.n, r.tier, r.score, r.timing, r.err]), stage: an.game.stage, clear: an.game.clear, sync: an.game.sync }, stageRun, body: an.body, native: nat && nat.length, view: an.view, swapped: an.swapped },
    log: devLog,
  };
  await fetch(`/__save?name=${encodeURIComponent(`report-${id}.json`)}`, { method: 'POST', body: JSON.stringify(rep, null, 1) });
  console.log('devSave', id, mimeUsed);
}
if (DEV) {
  const q = new URLSearchParams(location.search), src = q.get('src');
  devOpts = { t0: +q.get('t0') || 0, t1: +q.get('t1') || 0, auto: q.get('auto') === '1', save: q.get('save') === '1', seek: q.get('seek') === '1', bpm: +q.get('bpm') || 0, unlock: q.get('unlock') === '1' };
  if (+q.get('stage')) $('inStage').value = q.get('stage');
  if (q.has('h') || q.has('w') || q.has('tool') || q.has('ex')) bodyLoad({ h: q.get('h') || '', w: q.get('w') || '', tool: q.get('tool') || 'none', tw: q.get('tw') || '', ex: q.get('ex') || 'none' });
  if (q.has('view')) bodyLoad({ view: q.get('view') });
  window.__dev = { state: () => state, mime: () => mimeUsed, video: () => videoBlob, card: () => cardBlob, an: () => an };
  if (+q.get('play')) { selStage = +q.get('play'); openStages(); if (q.get('cam') === 'back') camFacing = 'environment'; setTimeout(startStage, 500); }
  if (src && /^[\w./-]+$/.test(src)) {
    fetch(src).then(r => r.blob()).then(b => useFile(new File([b], src.split('/').pop(), { type: b.type || 'video/mp4' })));
  }
}
