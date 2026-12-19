// app.js — 화면 흐름(v7): 첫 화면 → 고르기 → 찍기(또는 영상 고르기 · 구간) → 움직임 읽기 → 결과(중심화 %) → 한 회씩 보기 · 저장 · 지난 기록 · 북소리
// 영상은 이 기기 밖으로 나가지 않는다(서버 없음, index.html의 보안 규칙이 바깥 연결도 막는다). 기록도 이 기기(localStorage)에만 남긴다.
import { analyze, fixSides } from './metrics.js';
import { extract, warm, peek, seekTo, Stop, ENGINE } from './extract.js';
import { centering, toCSV, NOISE, STANDARD } from './center.js';
import { Painter, END_S, CARD_W, CARD_H, hero, heroOf, markOf, repsPlot, logPlot } from './draw.js';
import { drumPlan, schedule, renderMusic, STEP_UP } from './music.js';
import { texts, pickLang, nf, LANGS } from './i18n.js';

const TAKE_S = 30, MAX_LEN = 45, DEF_LEN = 30, MIN_LEN = 10, COUNT_S = 10;
const SOURCE_URL = 'https://github.com/bangdeok-kor/ai-motion';   // 소스 코드(공개 저장소)
const EXS = ['mace', 'cbell', 'meel', 'iclub', 'free'];
const KEY_SET = 'aiMotionSet.v1', KEY_LOG = 'aiMotionLog.v1', KEY_DRUM = 'aiMotionDrum.v1';
const SCREENS = ['home', 'setup', 'cam', 'work', 'result', 'reps', 'log', 'drum'];

const $ = id => document.getElementById(id);
const v = $('v'), cv = $('cv'), out = $('out'), fileIn = $('file'), camV = $('camV');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const fin = Number.isFinite;
const sleepMs = ms => new Promise(r => setTimeout(r, ms));
const DEV = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 이 컴퓨터에서 시험할 때만
const devLog = [];
function dlog(...a) {
  if (!DEV) return;
  const s = a.map(x => (x instanceof Error ? `${x.name}: ${x.message}` : x && typeof x === 'object' ? JSON.stringify(x) : String(x))).join(' ');
  devLog.push(`${(performance.now() / 1000).toFixed(1)}s ${s}`);
  console.log(s);
}
const load = (k, d) => { try { const x = JSON.parse(localStorage.getItem(k)); return x == null ? d : x; } catch (e) { return d; } };
const store = (k, x) => { try { localStorage.setItem(k, JSON.stringify(x)); } catch (e) { /* 못 남겨도 쓸 수 있다 */ } };

let lang = pickLang(), tx = texts(lang);
let screen = 'home', busy = '';          // busy: '' · scanning · rendering
let set = { ex: 'mace', kg: {}, view: 'back', ...load(KEY_SET, {}) };
if (!EXS.includes(set.ex)) set.ex = 'mace';
if (!set.kg || typeof set.kg !== 'object') set.kg = {};
let mode = 'cam';                         // cam(여기서 찍기) · file(영상 고르기)
let drumN = 0;                            // 북소리에 맞춰 찍는 중이면 단(1~4)
let srcUrl = '', t0 = 0, t1 = 0, want = DEF_LEN;
let an = null, res = null, take = null;   // take = { ex, kg, view, drum: { n, rep, m0 } | null, how }
let painter = null, aborted = false, wake = null, devOpts = null, isDemo = false;
let cardBlob = null, cardUrl = '', videoBlob = null, outUrl = '', mimeUsed = '', stamp = '';
let msgKey = '', msgArgs = [], iabApp = '', vsText = '';

// ---------- 소리(Web Audio). 휴대폰은 누른 순간에만 소리를 켤 수 있어서 단추마다 깨운다 ----------
let actx = null;
function ensureAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';   // 아이폰 무음 스위치에도 들리게
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  } catch (e) { return null; }
}
function beep(hz = 880, len = 0.12, vol = 0.35) {
  const ac = ensureAudio();
  if (!ac) return;
  try {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
  } catch (e) { /* 소리 없이 간다 */ }
}

// ---------- 글 · 화면 ----------
function applyText() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) { const s = tx[el.dataset.t]; if (typeof s === 'string') el.textContent = s; }
  $('homeTitle').textContent = tx.title;
  for (const b of document.querySelectorAll('.lang button')) b.setAttribute('aria-pressed', String(b.dataset.l === lang));
  $('aboutList').replaceChildren(...tx.about.map(s => Object.assign(document.createElement('li'), { textContent: s })));
  $('srcLink').href = SOURCE_URL;
  if (iabApp) $('iabText').textContent = tx.inApp(tx.apps[iabApp]);
  if (painter) painter.setTexts(tx);
  refreshMsg();
  renderScreen();
}
function setMsg(key, ...args) { msgKey = key; msgArgs = args; refreshMsg(); }
function refreshMsg() {
  const s = msgKey ? tx[msgKey] : '';
  $('msg').textContent = typeof s === 'function' ? s(...msgArgs) : (s || '');
}
function setBar(p) { $('bar').style.width = `${(clamp(p, 0, 1) * 100).toFixed(1)}%`; }
function show(name) {
  screen = name;
  $('sheet').hidden = true;
  for (const s of SCREENS) $(s).hidden = s !== name;
  document.querySelector('.about').hidden = !(name === 'home' || name === 'result');
  renderScreen();
  window.scrollTo(0, 0);
}
function renderScreen() {
  $('goLog').hidden = !logAll().length;
  if (screen === 'setup') drawSetup();
  else if (screen === 'cam') drawCamText();
  else if (screen === 'result') drawResult(false);
  else if (screen === 'reps') drawReps();
  else if (screen === 'log') drawLog();
  else if (screen === 'drum') drawDrum();
  else if (screen === 'work') { updateTrimInfo(); $('cancel').textContent = $('retry').hidden ? tx.cancel : tx.home; }
}
function workUI(kind) {   // trim · scan · render · error
  $('trim').hidden = kind !== 'trim';
  $('track').hidden = !(kind === 'scan' || kind === 'render');
  $('keep').hidden = !(kind === 'scan' || kind === 'render');
  $('retry').hidden = kind !== 'error';
  $('cancel').textContent = kind === 'error' ? tx.home : tx.cancel;
}
function fail(key, m) {
  busy = ''; unlock();
  show('work'); workUI('error');
  setMsg(key, m);
  dlog('fail', key, m || '');
}

// ---------- 고르기: 도구 · 무게 · 찍는 방향(이 기기에만 남김) ----------
const kgNow = () => +set.kg[set.ex] || 0;
function kgStep(dir) {
  let k = kgNow();
  const st = (dir > 0 ? k >= 5 : k > 5) ? 1 : 0.5;
  k = clamp(Math.round((k + dir * st) * 2) / 2, 0, 60);
  set.kg[set.ex] = k; store(KEY_SET, set); drawSetup();
}
function drawSetup() {
  const L = $('exList');
  if (!L.children.length) {
    for (const ex of EXS) {
      const b = Object.assign(document.createElement('button'), { type: 'button' });
      b.dataset.ex = ex; b.setAttribute('role', 'radio');
      b.addEventListener('click', () => { set.ex = ex; store(KEY_SET, set); drawSetup(); });
      L.append(b);
    }
  }
  for (const b of L.children) { b.textContent = tx.exN[b.dataset.ex]; b.setAttribute('aria-checked', String(b.dataset.ex === set.ex)); }
  const k = kgNow(), o = $('kgVal');
  o.textContent = k ? `${nf(lang, k, k % 1 ? 1 : 0)} kg` : tx.kgNone;
  o.classList.toggle('none', !k);
  $('viewBack').setAttribute('aria-pressed', String(set.view === 'back'));
  $('viewFront').setAttribute('aria-pressed', String(set.view !== 'back'));
}

// ---------- 지난 기록(이 기기에만) ----------
const logAll = () => { const a = load(KEY_LOG, []); return Array.isArray(a) ? a : []; };
const sameCond = (a, b) => a.ex === b.ex && a.view === b.view && a.joint === b.joint && a.std === b.std && !!a.drum === !!b.drum;
function logAdd() {
  if (isDemo || !res || !res.ok) return;
  const a = logAll(), c = res.comp, r = x => (fin(x) ? Math.round(x * 100) : null);
  const e = { at: Date.now(), ex: take.ex, kg: take.kg, view: take.view, joint: res.joint, pct: res.pct, n: res.n, per: +res.period.toFixed(2),
    axis: r(c.axis.s), path: r(c.path.s), rhythm: r(c.rhythm.s), drum: take.drum ? take.drum.n : 0, std: STANDARD, eng: ENGINE, how: take.how };
  // 지난번 대비: 같은 조건(도구 · 방향 · 잰 관절 · 기준)의 바로 앞 기록과만 견준다. NOISE 안쪽 차이는 「비슷함」
  const prev = a.slice().reverse().find(x => sameCond(x, e) && x.pct != null);
  vsText = '';
  if (e.pct != null) {
    if (!prev) vsText = 'first';
    else { const d = e.pct - prev.pct; vsText = Math.abs(d) < NOISE ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`; }
  }
  a.push(e);
  store(KEY_LOG, a.slice(-200));
}
function vsLine() {
  if (!vsText) return '';
  const [k, d] = vsText.split(':');
  return d ? tx.vs[k](d) : tx.vs[k];
}

// ---------- 1. 찍기 ----------
let cam = null, camFacing = 'user', peekTimer = 0, peekBusy = false, rec = null, camState = 'idle', camRun = 0;   // idle · count · rec · stop
const lum = Object.assign(document.createElement('canvas'), { width: 16, height: 28 });
function drawCamText() {
  for (const s of $('chk').children) s.textContent = tx.chk[s.dataset.k];
  $('recBtn').textContent = camState === 'idle' ? tx.recStart : camState === 'count' ? tx.cancel : tx.recStop;
  $('camNote').textContent = drumN ? tx.drumNote : tx.recNote;
  $('camBeats').hidden = !(drumN && camState === 'rec');
  $('camFlip').hidden = camState !== 'idle';
  $('chk').hidden = camState === 'rec' || camState === 'stop';   // 찍는 동안은 검사를 멈추니 표시도 내린다
}
let hintHold = 0;
function camHint(key, arg) { const s = tx.camHint[key] || tx[key]; $('camHint').textContent = typeof s === 'function' ? s(arg) : (s || ''); }
async function openCam(note) {
  ensureAudio();
  closeCam();
  show('cam'); drawCamText(); camHint(note || 'wait');
  hintHold = note ? performance.now() + 4500 : 0;   // 방금 일을 알리는 말은 촬영 검사가 바로 덮지 않게 잠깐 둔다
  $('camCount').textContent = ''; $('camBar').style.width = '0%'; $('camLine').classList.remove('bad');
  for (const s of $('chk').children) s.classList.remove('ok');
  if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { camHint('errRec'); $('recBtn').disabled = true; return; }
  const run = camRun;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: camFacing, width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30 } } }); }
  catch (e) { dlog('camera', e); camHint('errCam'); $('recBtn').disabled = true; return; }
  if (screen !== 'cam' || run !== camRun) { stream.getTracks().forEach(k => k.stop()); return; }
  cam = stream;
  $('recBtn').disabled = false;
  camV.srcObject = cam; camV.classList.toggle('mirror', camFacing === 'user');
  try { await camV.play(); } catch (e) { /* 소리 없는 카메라라 대개 된다 */ }
  if (screen !== 'cam' || run !== camRun) return;   // 기다리는 사이 나갔다(카메라는 closeCam이 이미 껐다)
  lock(); warm().catch(() => {});
  peekTimer = setInterval(precheck, 450);
}
function closeCam() {
  clearInterval(peekTimer); peekTimer = 0; camRun++;
  if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch (e) { /* 이미 멈춤 */ } }
  rec = null;
  if (cam) cam.getTracks().forEach(k => k.stop());
  cam = null; camV.srcObject = null; camState = 'idle';
  stopDrum();
}
// 찍기 전 검사: 온몸 · 발 · 밝기 · 거리. 발이 화면 밖이면 아래 선이 빨간 펜이 된다
async function precheck() {
  if (peekBusy || camState === 'rec' || !cam || !camV.videoWidth || screen !== 'cam') return;
  peekBusy = true;
  let p = null, bright = 255;
  try {
    p = await peek(camV);
    const g = lum.getContext('2d', { willReadFrequently: true });
    g.drawImage(camV, 0, 0, 16, 28);
    const d = g.getImageData(0, 0, 16, 28).data;
    let s = 0;
    for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    bright = s / (d.length / 4);
  } catch (e) { dlog('peek', e); }
  peekBusy = false;
  if (camState === 'rec' || screen !== 'cam') return;
  const ok = i => p && p[i][2] >= 0.5;
  const body = ok(11) && ok(12) && ok(23) && ok(24);
  const feet = body && ok(27) && ok(28) && Math.max(p[27][1], p[28][1]) < 0.985;
  const torso = body ? Math.abs((p[23][1] + p[24][1]) / 2 - (p[11][1] + p[12][1]) / 2) : 0;
  const light = bright >= 45, head = body && p[0][1] > 0.1, size = body && torso >= 0.09 && head;
  const st = { body, feet, light, size };
  for (const s of $('chk').children) s.classList.toggle('ok', !!st[s.dataset.k]);
  $('camLine').classList.toggle('bad', body && !feet);
  if (camState === 'idle' && performance.now() > hintHold) camHint(!p || !body ? 'nobody' : !light ? 'dark' : !feet ? 'feet' : !head ? 'head' : torso < 0.09 ? 'far' : 'ok');
}
function recType() {
  const types = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  return types.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
}
async function startTake() {
  if (!cam || camState !== 'idle') return;
  const ac = ensureAudio(), run = ++camRun;
  camState = 'count'; drawCamText();
  // 10초 세기: 자리로 가서 등을 돌릴 시간. 소리로도 알린다(마지막 3초는 높은 소리)
  for (let s = (devOpts && devOpts.count) || COUNT_S; s >= 1; s--) {
    if (run !== camRun) return;
    $('camCount').textContent = String(s); camHint('recIn', s);
    beep(s <= 3 ? 1175 : 784, 0.1);
    await sleepMs(1000);
  }
  if (run !== camRun || !cam) return;
  const mt = recType();
  try { rec = new MediaRecorder(cam, { ...(mt ? { mimeType: mt } : {}), videoBitsPerSecond: 6e6 }); }
  catch (e) { camState = 'idle'; drawCamText(); camHint('errRec'); return; }
  const chunks = [], myRec = rec, myCam = cam;
  myRec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  const stopped = new Promise(r => { myRec.onstop = r; });
  let recAt = 0;
  try {
    await new Promise((r, j) => {
      myRec.onstart = () => { recAt = performance.now(); r(); };
      myRec.onerror = e => j((e && e.error) || new Error('recorder'));
      setTimeout(() => j(new Error('recorder did not start')), 3000);
      myRec.start(1000);
    });
  } catch (e) {
    dlog('rec start', e);
    if (run === camRun) { rec = null; camState = 'idle'; $('camCount').textContent = ''; drawCamText(); camHint('errRec'); hintHold = performance.now() + 4500; }
    return;
  }
  if (run !== camRun) { try { myRec.stop(); } catch (e) { /* 이미 멈춤 */ } return; }
  camState = 'rec'; clearInterval(peekTimer); peekTimer = 0;
  $('camCount').textContent = ''; drawCamText();
  // 북소리: 곡을 예약하고, 곡이 스피커에서 나오기 시작한 때를 영상 시각으로 적어 둔다
  let plan = null, m0 = 0, len = (devOpts && devOpts.take) || TAKE_S;
  if (drumN && ac) {
    plan = drumPlan(drumN, drumOwn());
    const sch = schedule(ac, ac.destination, plan, ac.currentTime + 0.4, { count: true });
    drumOut = sch.out;
    // getOutputTimestamp는 이미 스피커로 나간 소리의 시각이라 늦음이 들어 있다. 없을 때만 outputLatency를 더한다
    const ts = ac.getOutputTimestamp ? ac.getOutputTimestamp() : null;
    const perfOf = ct => (ts && ts.performanceTime > 0 && ts.contextTime > 0
      ? ts.performanceTime + (ct - ts.contextTime) * 1000
      : performance.now() + (ct - ac.currentTime) * 1000 + (ac.outputLatency || ac.baseLatency || 0) * 1000);
    m0 = (perfOf(sch.start) - recAt) / 1000;
    len = m0 + plan.play + 0.3;
  } else beep(1568, 0.25);
  const beats = [...$('camBeats').children];
  await new Promise(done => {
    const f = () => {
      const e = (performance.now() - recAt) / 1000;
      if (run !== camRun || e >= len) return done();
      $('camBar').style.width = `${(clamp(e / len, 0, 1) * 100).toFixed(1)}%`;
      if (plan && e < m0) { const k = Math.floor((e - (m0 - 4 * plan.beat)) / plan.beat); $('camCount').textContent = k < 0 ? '' : ['4', '3', '2', '1'][Math.min(3, k)]; }
      else {
        $('camCount').textContent = '';
        camHint('recLeft', Math.max(0, Math.ceil(len - e)));
        if (plan) { const b = Math.floor((e - m0) / plan.beat); beats.forEach((el, i) => el.classList.toggle('on', i === ((b % 4) + 4) % 4)); }
      }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  // 끝까지 찍었거나 「여기까지」로 끊었으면 분석한다. 뒤로 · 화면 이탈로 닫혔으면 버린다
  const keep = run === camRun || camState === 'stop';
  const secs = (performance.now() - recAt) / 1000;
  if (keep) { stopDrum(); if (myRec.state !== 'inactive') myRec.stop(); }
  await stopped;
  beats.forEach(el => el.classList.remove('on'));
  if (!keep) return;
  beep(1175, 0.12); setTimeout(() => beep(1568, 0.2), 160);
  const type = (myRec.mimeType || mt || 'video/webm').split(';')[0];
  const file = new File([new Blob(chunks, { type })], `take.${/mp4/.test(type) ? 'mp4' : 'webm'}`, { type });
  dlog('take', { secs, size: file.size, type, drum: drumN, m0 });
  rec = null; clearInterval(peekTimer); peekTimer = 0;
  myCam.getTracks().forEach(k => k.stop());
  cam = null; camV.srcObject = null; camState = 'idle'; unlock();
  // 너무 짧으면 까닭을 말하고 다시 찍는다. 북소리 판은 곡이 시작된 뒤로 잰다
  if (secs < (plan ? m0 + Math.max(MIN_LEN, 6 * plan.rep) + 0.5 : MIN_LEN)) { openCam('short'); return; }
  take = { ex: set.ex, kg: kgNow(), view: set.view, how: 'cam', drum: plan ? { n: drumN, rep: plan.rep, m0 } : null };
  useFile(file, { t0: plan ? Math.max(0, m0) : 0, t1: secs, auto: true, cam: true });
}
// 「여기까지」: 찍던 것을 거기서 끊고 분석한다
function stopTake() { if (camState === 'rec') { camState = 'stop'; camRun++; } }

// ---------- 2. 영상 고르기 · 구간 ----------
function fixDuration() {
  return new Promise(resolve => {
    const done = () => { v.removeEventListener('durationchange', on); clearTimeout(to); v.currentTime = 0; resolve(); };
    const on = () => { if (Number.isFinite(v.duration)) done(); };
    const to = setTimeout(done, 4000);
    v.addEventListener('durationchange', on);
    v.currentTime = 1e7;
  });
}
function useFile(f, o) {
  o = o || {};
  const my = ++gen;   // 이 뒤에 다른 일을 시작하면 번호가 바뀌고, 이 영상은 손을 뗀다
  an = null; res = null; videoBlob = null; cardBlob = null; isDemo = false;
  if (!o.cam) take = { ex: set.ex, kg: kgNow(), view: set.view, how: 'file', drum: null };
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = URL.createObjectURL(f);
  show('work'); workUI(o.auto ? 'scan' : 'trim'); setBar(0); setMsg('opening');
  $('go').disabled = true;
  v.onloadedmetadata = async () => {
    v.onloadedmetadata = null;
    if (stale(my)) return;
    if (v.duration === Infinity) await fixDuration();   // 브라우저가 바로 녹화한 webm은 길이가 비어 있다
    if (stale(my)) return;
    const D = v.duration;
    if (!Number.isFinite(D) || !v.videoWidth) return fail('errOpen');
    if (D < MIN_LEN - 0.5) return fail('errShort');
    t0 = clamp(o.t0 || 0, 0, Math.max(0, D - MIN_LEN));
    t1 = Math.min(D, o.t1 || t0 + DEF_LEN, t0 + MAX_LEN);
    want = t1 - t0;
    for (const r of [$('rs'), $('re')]) { r.max = D.toFixed(2); r.step = '0.1'; }
    $('rs').value = t0; $('re').value = t1;
    updateTrimInfo();
    painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
    try { await v.play(); v.pause(); } catch (e) { /* 소리 없는 영상이라 대개 된다. 안 되면 넘어간다 */ }
    if (stale(my)) return;
    await seekTo(v, t0);
    if (stale(my)) return;
    painter.scan(v, null);
    $('go').disabled = false;
    setMsg('');
    warm().catch(() => {});   // 고르는 동안 AI를 미리 받아 둔다
    if (o.auto) run();
  };
  v.onerror = () => { if (!stale(my)) fail('errOpen'); };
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
  while (pvWant != null) { const x = pvWant; pvWant = null; await seekTo(v, x); if (!busy && painter) { painter.trail = null; painter.scan(v, null); } }
  pvBusy = false;
}
// 시작을 옮기면 길이는 그대로 따라온다(영상 끝에 닿으면 줄어듦). 길이는 끝을 옮겨서 정한다
$('rs').addEventListener('input', () => {
  const D = v.duration;
  t0 = clamp(+$('rs').value, 0, Math.max(0, D - MIN_LEN));
  t1 = Math.min(D, t0 + want);
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t0);
});
$('re').addEventListener('input', () => {
  const D = v.duration;
  t1 = clamp(+$('re').value, Math.min(D, MIN_LEN), D);
  if (t1 - t0 > MAX_LEN) t0 = t1 - MAX_LEN;
  if (t1 - t0 < MIN_LEN) t0 = Math.max(0, t1 - MIN_LEN);
  want = t1 - t0;
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t1);
});

// ---------- 3. 움직임 읽기 → 회차 · 중심화 ----------
const ERR = { nobody: 'errNobody', hidden: 'errArm', still: 'errStill', few: 'errFew' };
// 분석마다 번호표를 받는다. 그만두기 · 새 영상 · 처음으로가 번호를 올리면, 앞선 분석은 다음 쉼표에서 손을 뗀다
let gen = 0, scanP = null;
const stale = my => my !== gen;
async function run() {
  if (busy === 'rendering') return;
  const my = ++gen;
  if (scanP) await scanP.catch(() => {});   // 방금 그만둔 분석이 영상에서 손을 떼기를 기다린다
  if (stale(my) || busy) return;
  const p = scan(my); scanP = p;
  try { await p; } finally { if (scanP === p) scanP = null; }
}
async function scan(my) {
  busy = 'scanning';
  show('work'); workUI('scan'); setBar(0); setMsg('loadingAI'); lock();
  const a0 = t0, a1 = t1, tk = take;
  try {
    painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
    let got;
    try {
      got = await extract(v, a0, a1, {
        log: dlog, stopped: () => stale(my),
        onFrame: (k, n, t, p) => {
          if (stale(my)) return;
          painter.scan(v, p);
          const f = n ? (k + 1) / n : clamp((t - a0) / (a1 - a0), 0, 1);
          setBar(f); setMsg('scanning', Math.round(f * 100));
        },
      });
    } catch (e) {
      if (e instanceof Stop || stale(my)) return;
      console.error(e); dlog('extract error', e);
      return fail(/model|wasm|fetch|WebAssembly|Landmarker/i.test(String(e && e.message)) ? 'errAI' : 'err', String((e && e.message) || e).slice(0, 120));
    }
    if (stale(my)) return;
    const asp = v.videoWidth / v.videoHeight;
    const fx = fixSides(got.raw, asp, tk.view);
    const an1 = analyze(fx.frames, asp);
    const res1 = centering(an1, { ex: tk.ex, stage: tk.drum ? { rep: tk.drum.rep, m0: tk.drum.m0 } : null });
    res1.how = got.mode;
    dlog('centering', { ok: res1.ok, reason: res1.reason, n: res1.n, pct: res1.pct, per: res1.period, joint: res1.joint, kind: res1.kind, mode: got.mode, model: got.model, delegate: got.delegate, seekMs: got.seekMs, detMs: got.detMs, swapped: fx.swapped });
    if (!res1.ok) { an = null; res = null; return fail(ERR[res1.reason] || 'errFew'); }
    // 기록 카드에 넣을 한 장: 가장 같은 길로 간 회차의 가운데
    const pt = new Painter(cv, v.videoWidth, v.videoHeight, an1, tx, res1, { ex: tk.ex, kg: tk.kg });
    const br = res1.reps[(res1.best || 1) - 1];
    await seekTo(v, br ? (br.t0 + br.t1) / 2 : (a0 + a1) / 2);
    if (stale(my)) return;
    an = an1; res = res1; painter = pt; isDemo = false;
    painter.makeSnap(v);
    await makeCard();
    if (stale(my)) return;
    stamp = stampNow();
    drumDone();
    logAdd();
    busy = ''; unlock();
    show('result'); drawResult(true);
    if (devOpts && devOpts.save) devSave();
  } catch (e) {
    console.error(e); dlog('scan error', e);
    if (!stale(my)) fail('err', String((e && e.message) || e).slice(0, 120));
  } finally {
    if (busy === 'scanning') { busy = ''; if (screen !== 'cam') unlock(); }
  }
}

// ---------- 4. 결과 ----------
let heroRaf = 0;
function drawHero(q) {
  if (!res) return;
  const c = $('heroCv'), g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  hero(g, c.width / 2, 128, 1.7, { ...heroOf(res, tx), swing: 22 + 16 * Math.cos(q * 5) * Math.pow(1 - q, 2) }, q);
}
function drawResult(animate) {
  if (!res || !res.ok) return;
  cancelAnimationFrame(heroRaf);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (animate && !still) {
    const s = performance.now();
    const f = () => { if (!res || screen !== 'result') return; const q = clamp((performance.now() - s) / 1500, 0, 1); drawHero(q); if (q < 1) heroRaf = requestAnimationFrame(f); };
    f();
  } else drawHero(1);
  $('demoTag').hidden = !isDemo;
  $('resMeta').textContent = tx.meta(take.ex, take.kg, res.n, res.period);
  $('resVs').textContent = isDemo ? '' : vsLine();
  const rows = [['axis', tx.axis, tx.axisSub], ['path', tx.path, tx.pathSub], ['rhythm', tx.rhythm, tx.rhythmSub]], low = res.fix && res.fix.low;
  $('bars').replaceChildren(...rows.map(([k, name, sub]) => {
    const s = res.comp[k].s, row = document.createElement('div'), tr = document.createElement('span'), i = document.createElement('i');
    row.className = `bar-row${k === low ? ' low' : fin(s) && s >= 0.8 ? ' ice' : ''}`;
    tr.className = 'tr'; i.style.width = fin(s) ? `${Math.max(1.5, s * 100).toFixed(1)}%` : '0%'; tr.append(i);
    row.append(Object.assign(document.createElement('b'), { textContent: name }), tr,
      Object.assign(document.createElement('span'), { className: 'val', textContent: fin(s) ? String(Math.round(s * 100)) : '–' }),
      Object.assign(document.createElement('small'), { textContent: fin(s) ? sub : tx.notMeasured }));
    return row;
  }));
  $('fixText').textContent = tx.fixText(res.fix);
  const d = $('drumRes');
  d.hidden = !(take.drum && !isDemo);
  if (take.drum) d.textContent = drumPass ? `${tx.drumClear(take.drum.n)}${take.drum.n < 4 ? ` ${tx.drumOpen(take.drum.n + 1)}` : ''}` : tx.drumFail;
  $('again').textContent = isDemo ? tx.goCam : tx.again;
  $('withDrum').hidden = isDemo;
  $('openSave').hidden = isDemo;
  $('resJoint').textContent = res.joint === 'elbow' ? tx.jointElbow : tx.jointWrist;
  $('resWarn').textContent = res.how === 'play' ? tx.warnPlay : '';
}
function drawReps() {
  if (!res || !res.ok) return;
  const c = $('repsCv');
  repsPlot(c.getContext('2d'), c.width, c.height, res);
  const mark = markOf(res), two = res.worst && res.worst !== res.best;
  $('repsBest').textContent = res.best ? tx.bestRep(res.best) : '';
  $('repsWorst').textContent = two ? tx.worstRep(res.worst) : '';
  $('repsWorst').hidden = !two;
  $('repRows').replaceChildren(...res.reps.map(r => {
    const row = document.createElement('div'), tr = document.createElement('span'), i = document.createElement('i');
    row.className = `rep-row${r.guess || !fin(r.s) ? ' guess' : ''}${r.n === mark ? ' worst' : ''}`;
    tr.className = 'tr'; i.style.width = `${fin(r.s) ? Math.max(2, r.s) : 100}%`; tr.append(i);
    row.append(Object.assign(document.createElement('span'), { className: 'n', textContent: String(r.n) }), tr,
      Object.assign(document.createElement('span'), { className: 'd', textContent: tx.secFmt(nf(lang, r.dur, 1)) }));
    return row;
  }));
}

// ---------- 지난 기록 화면 ----------
let logTab = '', clearArmed = false;
const condKey = e => `${e.ex}|${e.view}`;
function drawLog() {
  const all = logAll(), keys = [...new Set(all.map(condKey))];
  if (!keys.includes(logTab)) logTab = all.length ? condKey(all[all.length - 1]) : '';
  $('logTabs').replaceChildren(...keys.map(k => {
    const [ex, view] = k.split('|'), b = Object.assign(document.createElement('button'), { type: 'button', textContent: `${tx.exN[ex] || tx.exN.free} · ${view === 'back' ? tx.viewBack : tx.viewFront}` });
    b.setAttribute('aria-pressed', String(k === logTab));
    b.addEventListener('click', () => { logTab = k; drawLog(); });
    return b;
  }));
  const rows = all.filter(e => condKey(e) === logTab), c = $('logCv');
  c.hidden = rows.length < 2;
  if (rows.length >= 2) logPlot(c.getContext('2d'), c.width, c.height, rows.slice(-12));
  const fmt = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('logRows').replaceChildren(...(rows.length ? rows.slice().reverse().map(e => {
    const row = document.createElement('div');
    row.className = 'log-row';
    const what = `${tx.cardLine(e.ex, e.kg, e.n)} · ${tx.secFmt(nf(lang, e.per, 1))}${e.drum ? ` · ${tx.stepN(e.drum)}` : ''}`;
    row.append(Object.assign(document.createElement('span'), { className: 'when', textContent: fmt.format(new Date(e.at)) }),
      Object.assign(document.createElement('span'), { className: `pct${e.pct == null ? ' none' : e.pct >= 80 ? ' ice' : ''}`, textContent: e.pct == null ? tx.practice : `${e.pct}%` }),
      Object.assign(document.createElement('span'), { className: 'what', textContent: what }));
    return row;
  }) : [Object.assign(document.createElement('p'), { className: 'fine', textContent: tx.logEmpty })]));
  $('logClear').hidden = !all.length;
  $('logClear').textContent = clearArmed ? tx.logClear2 : tx.logClear;
}
$('logClear').addEventListener('click', () => {
  if (!clearArmed) { clearArmed = true; drawLog(); setTimeout(() => { clearArmed = false; if (screen === 'log') drawLog(); }, 4000); return; }
  clearArmed = false;
  try { localStorage.removeItem(KEY_LOG); localStorage.removeItem(KEY_DRUM); } catch (e) { /* 그대로 둔다 */ }
  drawLog();
});

// ---------- 북소리: 내 박자에서 시작해 한 단마다 5%씩 빨라진다 ----------
let drumSel = 1, drumOut = null, listenTo = 0, drumPass = false;
const drumMax = () => clamp(+(load(KEY_DRUM, {})[set.ex]) || 0, 0, 4);
// 내 박자 = 같은 도구로 북소리 없이 찍은 가장 최근 기록의 한 회 시간
function drumOwn() {
  const e = logAll().slice().reverse().find(x => x.ex === set.ex && !x.drum && x.n >= 4 && x.per > 0);
  return e ? e.per : 0;
}
function stopDrum() {
  clearTimeout(listenTo); listenTo = 0;
  if (drumOut) { try { drumOut.disconnect(); } catch (e) { /* 이미 끊김 */ } }
  drumOut = null;
  if (screen === 'drum') $('drumListen').textContent = tx.listen;
}
function drawDrum() {
  const own = drumOwn(), max = drumMax();
  $('drumLead').textContent = own ? tx.drumLead(nf(lang, own, 1)) : tx.drumNeed;
  drumSel = clamp(drumSel, 1, Math.min(4, max + 1));
  $('stepList').replaceChildren(...[1, 2, 3, 4].map(n => {
    const b = Object.assign(document.createElement('button'), { type: 'button' }), open = n <= max + 1 && own > 0;
    const rep = own ? own / (1 + STEP_UP * (n - 1)) : 0;
    b.append(Object.assign(document.createElement('b'), { textContent: tx.stepN(n) }),
      Object.assign(document.createElement('span'), { textContent: own ? tx.stepSub(Math.round(100 * (1 + STEP_UP * (n - 1))), nf(lang, 60 / rep, 0)) : '' }),
      Object.assign(document.createElement('span'), { textContent: open || !own ? '' : tx.locked }));
    b.disabled = !open;
    b.setAttribute('aria-pressed', String(open && n === drumSel));
    b.addEventListener('click', () => { drumSel = n; stopDrum(); drawDrum(); });
    return b;
  }));
  $('drumStart').disabled = !own;
  $('drumListen').disabled = !own;
  $('drumListen').textContent = drumOut ? tx.listenStop : tx.listen;
}
$('drumListen').addEventListener('click', () => {
  if (drumOut) return stopDrum();
  const ac = ensureAudio(), own = drumOwn();
  if (!ac || !own) return;
  const sch = schedule(ac, ac.destination, { ...drumPlan(drumSel, own), bars: 4 }, ac.currentTime + 0.1, { count: false });
  drumOut = sch.out;
  listenTo = setTimeout(stopDrum, (sch.end - ac.currentTime) * 1000 + 300);
  $('drumListen').textContent = tx.listenStop;
});
// 통과: 중심화 70% 이상이고, 내 박자가 북소리에서 4% 넘게 벗어나지 않았을 때
function drumDone() {
  drumPass = false;
  if (!take.drum || !res.stage) return;
  drumPass = res.pct != null && res.pct >= 70 && Math.abs(res.stage.drift) <= 4;
  if (drumPass) { const p = load(KEY_DRUM, {}); p[take.ex] = Math.max(+p[take.ex] || 0, take.drum.n); store(KEY_DRUM, p); }
}

// ---------- 5. 저장: 기록 카드 · 분석 영상 · 숫자 표 ----------
async function makeCard() {
  const c = Object.assign(document.createElement('canvas'), { width: CARD_W, height: CARD_H });
  painter.card(c.getContext('2d'));
  cardBlob = await new Promise(r => c.toBlob(r, 'image/png'));
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = cardBlob ? URL.createObjectURL(cardBlob) : '';
  $('cardImg').src = cardUrl;
}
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
      setBar(0.92 * clamp((t - t0) / (t1 - t0), 0, 1));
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
      setBar(0.92 + 0.08 * Math.min(1, e / END_S));
      if (e < END_S) requestAnimationFrame(f); else resolve();
    };
    requestAnimationFrame(f);
  });
}
async function render() {
  if (busy || !an || !res) return;
  busy = 'rendering'; aborted = false; hiddenStop = false;
  show('work'); workUI('render'); setBar(0); setMsg('rendering'); lock();
  videoBlob = null;
  const chunks = [];
  let rc = null, src = null, failed = null, stopped = null;
  try {
    const snap = painter && painter.snap;   // 기록 카드에 쓴 한 장은 이어서 들고 간다
    painter = new Painter(cv, v.videoWidth, v.videoHeight, an, tx, res, { ex: take.ex, kg: take.kg });
    painter.snap = snap || null;
    await seekTo(v, t0);
    painter.frame(v, t0);
    // 북소리에 맞춰 찍었으면, 곡을 실제로 나온 자리에 다시 얹는다
    let mus = null;
    if (take.drum) {
      const ac = ensureAudio();
      try {
        if (ac && ac.createMediaStreamDestination) {
          const pl = drumPlan(take.drum.n, take.drum.rep * (1 + STEP_UP * (take.drum.n - 1))), ms = take.drum.m0;   // 찍을 때와 같은 곡
          const buf = await renderMusic({ ...pl, bars: Math.max(1, Math.ceil((t1 - ms) / pl.bar)) }, t1 - ms + END_S + 1);
          if (buf) mus = { ac, buf, dest: ac.createMediaStreamDestination(), offset: Math.max(0, t0 - ms), delay: Math.max(0, ms - t0) };
        }
      } catch (e) { dlog('music error', e); mus = null; }
    }
    rc = makeRecorder(mus && mus.dest.stream.getAudioTracks()[0]);
    if (!rc && mus) { mus = null; rc = makeRecorder(); }
    if (rc) {
      rc.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      stopped = new Promise(r => { rc.onstop = r; });
      await playThrough(() => {
        rc.start(1000);
        if (mus) {
          src = mus.ac.createBufferSource(); src.buffer = mus.buf;
          src.connect(mus.dest); src.connect(mus.ac.destination);
          src.start(mus.ac.currentTime + mus.delay, mus.offset);
        }
      });
      await endCard();
    }
  } catch (e) { failed = e; }
  try { if (src) src.stop(); } catch (e) { /* 이미 멈춤 */ }
  if (rc) {
    try { if (rc.state !== 'inactive') rc.stop(); else if (rc.onstop) rc.onstop(); } catch (e) { if (rc.onstop) rc.onstop(); }
    await stopped;
  }
  busy = ''; unlock();
  const back = screen === 'work';   // 만드는 사이 처음으로 갔으면 그대로 둔다
  if (!rc || failed) {
    if (failed && !(failed instanceof Stop)) { console.error(failed); dlog('render error', failed); }
    if (!back) return;
    show('result');
    if (!rc) { openSheet(); $('sheetMsg').textContent = tx.errNoRec; $('makeVideo').hidden = true; }
    else if (hiddenStop) { openSheet(); $('sheetMsg').textContent = tx.errHidden; }
    else if (!(failed instanceof Stop)) { openSheet(); $('sheetMsg').textContent = tx.err(String((failed && failed.message) || failed).slice(0, 80)); }
    return;
  }
  const type = (rc.mimeType || mimeUsed || 'video/webm').split(';')[0];
  videoBlob = new Blob(chunks, { type });
  if (outUrl) URL.revokeObjectURL(outUrl);
  outUrl = URL.createObjectURL(videoBlob);
  out.src = outUrl;
  if (back) { show('result'); openSheet(); $('sheetMsg').textContent = /webm/.test(type) ? tx.webmNote : ''; }
  if (devOpts && devOpts.save) devSave();
}
function openSheet() {
  $('sheet').hidden = false;
  const has = !!videoBlob;
  $('cardImg').hidden = has; out.hidden = !has;
  $('makeVideo').hidden = has; $('saveVideo').hidden = !has;
  $('saveCard').classList.toggle('primary', !has);
  $('sheetMsg').textContent = '';
  if (has) out.play().catch(() => {});
}
function closeSheet() { $('sheet').hidden = true; try { out.pause(); } catch (e) { /* 없음 */ } }
const ext = type => (/mp4/.test(type || '') ? 'mp4' : 'webm');
function stampNow() {
  const d = new Date(), z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
}
async function save(blob, name) {
  if (!blob) return;
  const say = k => { $('sheetMsg').textContent = tx[k]; };
  const file = new File([blob], name, { type: blob.type });
  // 휴대폰은 공유 창(사진에 저장 · 인스타로 보내기), 컴퓨터는 바로 내려받기
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file] }); say('saved'); return; }
    catch (e) { if (e && e.name === 'AbortError') { say('canceled'); return; } }
  }
  const a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
  say('saved');
}
$('saveCard').addEventListener('click', () => save(cardBlob, `ai-motion-${stamp}.png`));
$('saveVideo').addEventListener('click', () => save(videoBlob, `ai-motion-${stamp}.${ext(videoBlob && videoBlob.type)}`));
$('saveCsv').addEventListener('click', () => { if (an && res) save(new Blob(['﻿' + toCSV(an, res)], { type: 'text/csv' }), `ai-motion-${stamp}.csv`); });
$('makeVideo').addEventListener('click', () => { ensureAudio(); render(); });
$('sheetClose').addEventListener('click', closeSheet);
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });

// ---------- 예시 결과(방덕의 실제 영상을 같은 계산으로 잰 값. 영상은 싣지 않는다) ----------
async function openDemo() {
  try {
    const my = ++gen;
    const d = await (await fetch(new URL('../demo/demo.json', import.meta.url))).json();
    if (stale(my) || busy) return;
    res = d.res; an = null; take = { ...d.take, drum: null, how: 'demo' }; isDemo = true; vsText = ''; videoBlob = null;
    show('result'); drawResult(true);
  } catch (e) { dlog('demo', e); }
}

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
  if (document.visibilityState === 'hidden') {
    if (busy === 'rendering') { aborted = true; hiddenStop = true; }
    if (screen === 'cam' && camState !== 'idle') { closeCam(); drawCamText(); $('camCount').textContent = ''; }
  } else {
    if (busy || screen === 'cam') lock();
    if (screen === 'cam' && (!cam || cam.getVideoTracks().some(k => k.readyState !== 'live'))) openCam();   // 뒤에 가 있는 동안 카메라가 끊겼으면 다시 연다
  }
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

// ---------- 단추 ----------
let hiddenStop = false;
function goHome() { gen++; if (busy === 'rendering') aborted = true; closeCam(); closeSheet(); if (!busy) unlock(); drumN = 0; show('home'); }
function startAgain(keepDrum) {
  gen++;
  if (!keepDrum) drumN = 0;   // 북소리 판이 오류로 끝나 「다시 하기」를 누르면 같은 단으로 다시 찍는다
  if (isDemo) { mode = 'cam'; show('setup'); } else if (mode === 'cam') openCam(); else fileIn.click();
}
$('goCam').addEventListener('click', () => { ensureAudio(); mode = 'cam'; drumN = 0; show('setup'); });
$('goFile').addEventListener('click', () => { mode = 'file'; drumN = 0; show('setup'); });
$('goDemo').addEventListener('click', openDemo);
$('goLog').addEventListener('click', () => show('log'));
$('kgDown').addEventListener('click', () => kgStep(-1));
$('kgUp').addEventListener('click', () => kgStep(1));
$('viewBack').addEventListener('click', () => { set.view = 'back'; store(KEY_SET, set); drawSetup(); });
$('viewFront').addEventListener('click', () => { set.view = 'front'; store(KEY_SET, set); drawSetup(); });
$('setupNext').addEventListener('click', () => { ensureAudio(); if (mode === 'cam') openCam(); else fileIn.click(); });
$('setupBack').addEventListener('click', goHome);
fileIn.addEventListener('change', () => { const f = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (f) useFile(f, {}); });
$('recBtn').addEventListener('click', () => {
  ensureAudio();
  if (camState === 'idle') startTake();
  else if (camState === 'count') openCam();
  else stopTake();
});
$('camFlip').addEventListener('click', () => { camFacing = camFacing === 'user' ? 'environment' : 'user'; openCam(); });
$('camBack').addEventListener('click', () => { closeCam(); unlock(); show(drumN ? 'drum' : 'setup'); });
$('go').addEventListener('click', () => { ensureAudio(); run(); });
$('cancel').addEventListener('click', () => { if (busy === 'rendering') aborted = true; else goHome(); });
$('retry').addEventListener('click', () => startAgain(true));
$('again').addEventListener('click', () => startAgain(false));
$('withDrum').addEventListener('click', () => { ensureAudio(); show('drum'); });
$('seeReps').addEventListener('click', () => show('reps'));
$('openSave').addEventListener('click', openSheet);
$('resHome').addEventListener('click', goHome);
$('repsBack').addEventListener('click', () => show('result'));
$('logBack').addEventListener('click', () => show('home'));
$('drumBack').addEventListener('click', () => { stopDrum(); show(res && res.ok ? 'result' : 'home'); });
$('drumStart').addEventListener('click', () => { ensureAudio(); stopDrum(); drumN = drumSel; mode = 'cam'; openCam(); });
for (const b of document.querySelectorAll('.lang button')) b.addEventListener('click', () => {
  if (busy || !LANGS.includes(b.dataset.l) || b.dataset.l === lang) return;
  lang = b.dataset.l; tx = texts(lang); applyText();
  if (res && an && !isDemo && painter && painter.snap) makeCard();
});

inAppSetup();
applyText();
show('home');

// ---------- 이 컴퓨터에서 시험할 때만: ?src=시험영상&t0=&t1=&ex=&view=&auto=1&save=1&video=1 · ?screen=이름 · ?demo=1 ----------
async function devSave() {
  const id = stamp || stampNow();
  const post = (name, body) => fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body });
  if (videoBlob) { await post(`out-${id}.${ext(videoBlob.type)}`, videoBlob); await post(`report-video-${id}.json`, JSON.stringify({ mime: mimeUsed, videoType: videoBlob.type, videoSize: videoBlob.size, log: devLog }, null, 1)); return; }
  if (cardBlob) await post(`card-${id}.png`, cardBlob);
  if (an && res) await post(`data-${id}.csv`, new Blob([toCSV(an, res)], { type: 'text/csv' }));
  await post(`report-${id}.json`, JSON.stringify({ ua: navigator.userAgent, screen, msg: $('msg').textContent, cardSize: cardBlob && cardBlob.size, take, res: res && { ...res, hands: undefined }, log: devLog }, null, 1));
  if (devOpts.video && res && res.ok) render();
}
if (DEV) {
  const q = new URLSearchParams(location.search), src = q.get('src');
  devOpts = { t0: +q.get('t0') || 0, t1: +q.get('t1') || 0, auto: q.get('auto') === '1', save: q.get('save') === '1', video: q.get('video') === '1', count: +q.get('count') || 0, take: +q.get('take') || 0 };
  if (EXS.includes(q.get('ex'))) set.ex = q.get('ex');
  if (q.has('view')) set.view = q.get('view') === 'front' ? 'front' : 'back';
  window.__dev = { use: (f, o) => useFile(f, o), home: () => goHome(), screen: () => screen, busy: () => busy, res: () => res, video: () => videoBlob, card: () => cardBlob, show, log: () => devLog, openSheet };
  if (q.get('demo') === '1') openDemo().then(() => { if (SCREENS.includes(q.get('screen'))) show(q.get('screen')); });
  else if (src && /^[\w./-]+$/.test(src)) fetch(src).then(r => r.blob()).then(b => useFile(new File([b], src.split('/').pop(), { type: b.type || 'video/mp4' }), devOpts));
  else if (SCREENS.includes(q.get('screen'))) { if (q.get('screen') === 'cam') openCam(); else show(q.get('screen')); }
}
