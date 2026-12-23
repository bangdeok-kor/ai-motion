// app.js — 화면 흐름(v9): 첫 화면 → 고르기 → 찍기(또는 영상 고르기 · 구간) → 움직임 읽기 → 결과 → 저장 · 지난 기록 · 북소리
// 결과는 둘이다. 뒤에서 찍은 메이스벨 = 코치 화면(coachview.js: 스윙마다 점수 · 체감 무게 · 관절 각도), 나머지 = 중심화 %(center.js).
// 영상은 이 기기 밖으로 나가지 않는다(서버 없음, index.html의 보안 규칙이 바깥 연결도 막는다). 기록도 이 기기(localStorage)에만 남긴다.
import { analyze, fixSides } from './metrics.js?v=9';
import { extract, warm, peek, seekTo, shown, able, arrived, Stop, ENGINE } from './extract.js?v=9';
import { centering, toCSV, NOISE, STANDARD } from './center.js?v=9';
import { Painter, END_S, CARD_W, CARD_H, hero, heroOf, markOf, repsPlot, logPlot } from './draw.js?v=9';
import { drumPlan, schedule, renderMusic, renderBeats, drummer, STEP_UP } from './music.js?v=9';
import { reelPlan, fullBeats, strobeScene, nameCard, TAIL } from './reel.js?v=9';
import { canFilm, makeFilm } from './mp4.js?v=9';
import { texts, pickLang, nf, LANGS } from './i18n.js?v=9';
import { read, Slow } from './read.js?v=9';
import { makeCoach } from './coach.js?v=9';
import { coachView, fontsReady } from './coachview.js?v=9';
import { calm } from './player.js?v=9';
import { playOpening } from './player.js?v=9';
import { depths, solid } from './solid.js?v=9';
import { cutout, studio, poster, pickSwing } from './strobe.js?v=9';
import { makeHero } from './hero.js?v=9';
import { watcher } from './watch.js?v=9';
import { wearer } from './wear.js?v=9';
import { coachCSV, unpackSet } from './pack.js?v=9';
import { PAGE, FILM } from './words.js?v=9';
import { CHECKS, toFix } from './grade.js?v=9';
import { fixPlan, grab } from './fixpic.js?v=9';
import { EMBED, BACK, preset, tell } from './embed.js?v=9';

const TAKE_S = 30, COUNT_S = 10, LEN = { min: 10, def: 30, max: 45 };          // 중심화 %: 찍는 길이 · 분석 구간(초)
const TAKE8 = 15, LEN8 = { min: 4, def: 90, max: 90 }, ENG8 = 'v9.0', STD8 = 'bangdeok-2026.12', NOISE8 = 5;   // 코치 화면
const SOURCE_URL = 'https://github.com/bangdeok-kor/ai-motion';   // 소스 코드(공개 저장소)
const EXS = ['mace', 'cbell', 'meel', 'iclub', 'free'];
const KEY_SET = 'aiMotionSet.v1', KEY_LOG = 'aiMotionLog.v1', KEY_DRUM = 'aiMotionDrum.v1';
const SCREENS = ['home', 'setup', 'cam', 'work', 'coach', 'result', 'reps', 'log', 'drum'];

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
let set = { ex: 'mace', kg: {}, view: 'back', cm: 170, ...load(KEY_SET, {}) };
if (!EXS.includes(set.ex)) set.ex = 'mace';
if (!set.kg || typeof set.kg !== 'object') set.kg = {};
if (!(set.cm >= 120 && set.cm <= 220)) set.cm = 170;
set = preset(set, EXS);                   // 다른 앱 안에서 열렸으면 그 앱이 넘긴 도구 · 무게 · 키로 시작한다
let mode = 'cam';                         // cam(여기서 찍기) · file(영상 고르기)
let drumN = 0;                            // 북소리에 맞춰 찍는 중이면 단(1~4)
let srcUrl = '', t0 = 0, t1 = 0, want = LEN.def;
let an = null, res = null, take = null;   // take = { ex, kg, view, drum: { n, rep, m0 } | null, how }
let file = null;   // 지금 보고 있는 영상 파일
let painter = null, aborted = false, wake = null, devOpts = null, isDemo = false;
let shot = null, shotBlob = null, shotUrl = '', pic = '', filmKind = 'short';   // 연속 사진(strobe.js) · 저장 창에서 고른 그림 · 만든 영상이 짧은 것인가(short) 세트 전부인가(full)
let cardBlob = null, cardUrl = '', videoBlob = null, outUrl = '', mimeUsed = '', stamp = '';
let msgKey = '', msgArgs = [], iabApp = '', vsText = '';
let oneQ = '', oneWas = null;   // 이번에 고치기로 한 점검(찍는 화면에 적어 둔다) · 지난번에 꼽은 하나가 이번에 어떻게 됐나 { q, a, b }
const isCoach = o => o.ex === 'mace' && o.view === 'back';   // 뒤에서 찍은 메이스벨만 방망이 끝까지 따라간다
const lim = () => (isCoach(take || set) ? LEN8 : LEN);
const view = coachView(v, { kg: d => { const k = kgStep(d, take.kg); take.kg = k; videoBlob = null; if (!isDemo) logKg(k); view.set({ kg: k }); if (isDemo) $('ckDemo').textContent = tx.demoKg(k || 8); drawShot().catch(e => dlog('shot', e)); }, seen: () => { if (!set.seen) { set.seen = 1; store(KEY_SET, set); } }, again: q => { ensureAudio(); gen++; mode = 'cam'; drumN = 0; oneQ = q; openCam(); } });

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
// 첫 화면의 돌아가는 몸: 화면이 다 뜨고 한가할 때 불러온다
const stageHero = makeHero($('hero'), new URL('../demo/mace.json?v=9', import.meta.url), calm(), () => drawMine());
// 그 옆의 숫자: 이 스윙에서 가장 무거울 때 × 내 메이스벨. 여기서 고른 무게는 다음 화면으로 이어진다
let mineKg = set.kg.mace >= 3 && set.kg.mace <= 12 ? Math.round(set.kg.mace) : 8;
function drawMine() { $('mineKg').textContent = `${mineKg} kg`; $('mineN').textContent = String(Math.round(stageHero.peak * mineKg)); $('mineDown').disabled = mineKg <= 3; $('mineUp').disabled = mineKg >= 12; }
function mineStep(d) { mineKg = clamp(mineKg + d, 3, 12); set.kg.mace = mineKg; store(KEY_SET, set); stageHero.kg(mineKg); drawMine(); }
stageHero.kg(mineKg); drawMine();
const wakeHero = () => { if (screen === 'home') (window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 500 }) : f => setTimeout(f, 200))(() => stageHero.load()); };
if (document.readyState === 'complete') wakeHero(); else addEventListener('load', wakeHero);
function setMsg(key, ...args) { msgKey = key; msgArgs = args; refreshMsg(); }
function refreshMsg() {
  const s = msgKey ? tx[msgKey] : '';
  $('msg').textContent = typeof s === 'function' ? s(...msgArgs) : (s || '');
}
const ratio = () => cv.parentElement.style.setProperty('--ar', (cv.width / cv.height).toFixed(4));   // 그림 칸의 가로세로
function setBar(p) { $('bar').style.width = `${(clamp(p, 0, 1) * 100).toFixed(1)}%`; }
function show(name) {
  if (name === 'setup' && !able()) return fail('errOld');   // 다 찍고 나서 알게 하지 않는다
  if (view.C && name !== 'coach') { if (name === 'work' || name === 'drum' || (name === 'cam' && drumN)) view.pause(); else view.close(); }   // 북소리에 맞춰 찍으러 갔다가 그냥 돌아와도 결과가 남아 있게
  screen = name; closeSheet();
  const c8 = name === 'coach' || (name === 'work' && !!take && isCoach(take));   // 코치 화면과 그리로 가는 길은 같은 색
  const navy = c8 || name === 'home' || name === 'setup' || name === 'cam';
  document.body.classList.toggle('coach-on', c8); document.body.classList.toggle('navy', navy); document.body.classList.toggle('working', name === 'work'); if (name !== 'home') stageHero.stop(); else { stageHero.go(); if (document.readyState === 'complete') wakeHero(); }
  document.querySelector('meta[name="theme-color"]').content = navy ? '#0D1118' : '#1A1917';
  for (const s of SCREENS) $(s).hidden = s !== name;
  document.querySelector('.about').hidden = !(name === 'home' || name === 'result');
  renderScreen();
  window.scrollTo(0, 0);
}
function renderScreen() {
  $('goLog').hidden = !logAll().length;
  // 처음 온 사람은 찍을 준비가 안 되어 있다: 결과를 한 번 볼 때까지는 예시를 맨 위에 흰 단추로 둔다
  { const first = !set.tried && !set.seen && !logAll().length, w = $('homeGo'), d = $('goDemo'); if (first !== (w.firstElementChild === d)) first ? w.prepend(d) : w.append(d); d.classList.toggle('primary', first); $('goCam').classList.toggle('primary', !first); }
  if (screen === 'setup') drawSetup();
  else if (screen === 'cam') drawCamText();
  else if (screen === 'coach') drawCoach();
  else if (screen === 'result') drawResult(false);
  else if (screen === 'reps') drawReps();
  else if (screen === 'log') drawLog();
  else if (screen === 'drum') drawDrum();
  else if (screen === 'work') { updateTrimInfo(); $('cancel').textContent = $('retry').hidden ? tx.cancel : tx.home; }
}
function workUI(kind) {   // trim · scan · render · error
  $('trim').hidden = kind !== 'trim';
  $('track').hidden = !(kind === 'scan' || kind === 'render');
  $('keep').hidden = !(kind === 'scan' || kind === 'render'); $('readN').hidden = true;
  $('retry').hidden = kind !== 'error'; $('toFront').hidden = $('sureBack').hidden = true;
  $('cancel').textContent = kind === 'error' ? tx.home : tx.cancel;
}
function fail(key, m) {
  busy = ''; unlock();
  show('work'); workUI('error');
  setMsg(key, m);
  if (key === 'errOld') $('retry').hidden = true;
  if (key === 'errFront') { $('sureBack').hidden = false; $('toFront').hidden = !(v.duration >= LEN.min - 0.5); }
  dlog('fail', key, m || '');
}

// 분석을 켜지 못한 까닭: 쓸 자료를 다 못 받았다(통신) · 이 브라우저가 못 한다 · 그 밖
function whyNot(e) {
  const m = String((e && e.message) || e);
  return e instanceof Event || /download|fetch|network|load failed/i.test(m) ? ['errLoad'] : /model|wasm|WebAssembly|Landmarker|ModuleFactory/i.test(m) ? ['errAI'] : ['err', m.slice(0, 120)];
}
// 쓸 자료가 아직 오는 중이면 얼마나 왔는지 적는다. 관절을 찾기 시작하면 글이 바뀌므로 스스로 멈춘다
function waitSay(my) {
  const id = setInterval(() => { if (stale(my) || msgKey !== 'loadingAI') return clearInterval(id); const p = arrived(); setMsg('loadingAI', p < 100 ? p : 0); }, 400);
}

// ---------- 고르기: 도구 · 무게 · 찍는 방향(이 기기에만 남김) ----------
const kgNow = () => +set.kg[set.ex] || 0;
// 무게 한 칸: 5kg 아래는 0.5씩, 위는 1씩. 메이스벨은 「모름」에서 4kg부터 시작한다
function kgStep(dir, from) {
  let k = from == null ? kgNow() : +from || 0;
  const st = (dir > 0 ? k >= 5 : k > 5) ? 1 : 0.5;
  k = !k && dir > 0 && set.ex === 'mace' ? 4 : clamp(Math.round((k + dir * st) * 2) / 2, 0, 100);
  set.kg[from == null ? set.ex : take.ex] = k; store(KEY_SET, set); if (screen === 'setup') drawSetup();
  return k;
}
const KGS = [4, 6, 8, 10, 12]; let kgOpen = false;   // 메이스벨: 많이 쓰는 다섯 + 다른 무게(단추로 맞춘다) + 모름(0). 아직 고르지 않았으면 값이 없다
const pickKg = k => { kgOpen = false; set.kg.mace = k; if (k >= 3 && k <= 12) { mineKg = Math.round(k); stageHero.kg(mineKg); drawMine(); } store(KEY_SET, set); drawSetup(); };
function cmStep(dir) { set.cm = clamp(set.cm + dir, 120, 220); store(KEY_SET, set); drawSetup(); }
// 누르고 있으면 이어서 움직인다
function hold(id, f) {
  const b = $(id); let to = 0, rep = 0, held = false; const off = () => { clearTimeout(to); clearInterval(rep); to = rep = 0; };
  b.addEventListener('pointerdown', () => { held = false; off(); to = setTimeout(() => { held = true; rep = setInterval(f, 90); }, 450); });
  for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, off);
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', () => { off(); if (!held) f(); held = false; });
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
  const c8 = isCoach(set);
  $('exHint').textContent = c8 ? tx.exHint : tx.exHint0;
  const k8 = set.kg.mace, odd = c8 && (kgOpen || (k8 > 0 && !KGS.includes(k8)));
  $('kgLab').textContent = c8 ? tx.kgQ : tx.kgLabel; $('kgStepper').hidden = c8 && !odd; $('kgChips').hidden = !c8;
  if (c8) $('kgChips').replaceChildren(...[...KGS.map(q => [`${q} kg`, !odd && k8 === q, () => pickKg(q)]), [tx.kgOther, odd, () => { if (!(k8 > 0)) set.kg.mace = 8; kgOpen = true; store(KEY_SET, set); drawSetup(); }], [tx.kgNone, !odd && k8 === 0, () => pickKg(0)]].map(([s, on, f]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.addEventListener('click', f); return b; }));
  $('kgHint').textContent = c8 ? tx.kgHint8 : tx.kgHint; $('kgHint').classList.remove('ask');
  $('cmField').hidden = !c8; $('cmVal').textContent = `${set.cm} cm`;
}

// ---------- 지난 기록(이 기기에만) ----------
const logAll = () => { const a = load(KEY_LOG, []); return Array.isArray(a) ? a : []; };
const sameCond = (a, b) => !a.kind && a.ex === b.ex && a.view === b.view && a.joint === b.joint && a.std === b.std && a.eng === b.eng && !!a.drum === !!b.drum;
function logAdd() {
  if (isDemo || !res || !res.ok) return;
  const a = logAll(), c = res.comp, r = x => (fin(x) ? Math.round(x * 100) : null);
  const e = { at: Date.now(), ex: take.ex, kg: take.kg, view: take.view, joint: res.joint, pct: res.pct, n: res.n, per: +res.period.toFixed(2),
    axis: r(c.axis.s), path: r(c.path.s), rhythm: r(c.rhythm.s), drum: take.drum ? take.drum.n : 0, std: STANDARD, eng: ENGINE, how: take.how };
  // 지난번 대비: 같은 조건(도구 · 방향 · 잰 관절 · 기준 · 엔진 판)의 바로 앞 기록과만 견준다. NOISE 안쪽 차이는 「비슷함」
  const prev = a.slice().reverse().find(x => sameCond(x, e) && x.pct != null);
  vsText = '';
  if (e.pct != null) {
    if (!prev) vsText = 'first';
    else { const d = e.pct - prev.pct; vsText = Math.abs(d) < NOISE ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`; }
  }
  a.push(e);
  store(KEY_LOG, a.slice(-200));
  tell('result', { kind: 'centering', ...e });
}
function vsLine() {
  if (!vsText) return '';
  const [k, d] = vsText.split(':'), w = screen === 'coach' ? PAGE[lang].vs : tx.vs;
  return d ? w[k](d) : w[k];
}
// 코치 화면의 기록: 평균 점수. 같은 도구 · 같은 짜임(손 · 방향) · 같은 기준 · 같은 엔진 판의 바로 앞 기록과만 견준다
function logCoach() {
  if (isDemo) return;
  const C = view.C, a = logAll(), top = view.heavy(), score = view.average();
  const e = { at: Date.now(), kind: 'coach', ex: take.ex, kg: take.kg, cm: take.cm, view: take.view, score, n: C.total, per: +view.tempo().toFixed(2), sets: C.sets.map(S => `${S.A.one ? 1 : 2}${S.A.alt ? 'a' : 'o'}`).join('+'), load: top ? +top.v.toFixed(3) : null, drum: take.drum ? take.drum.n : 0, std: STD8, eng: ENG8, how: take.how, one: view.one(), miss: view.miss() };
  const last = a.slice().reverse().find(x => x.kind === 'coach' && x.miss && x.ex === e.ex && x.std === e.std && x.eng === e.eng), w = last && last.one; oneWas = w && last.miss[w] > 0 && e.miss[w] != null ? { q: w, a: last.miss[w], an: last.n, b: e.miss[w], bn: e.n } : null;
  const prev = a.slice().reverse().find(x => x.kind === 'coach' && x.ex === e.ex && x.sets === e.sets && !!x.drum === !!e.drum && x.std === e.std && x.eng === e.eng), d = prev ? score - prev.score : 0;
  vsText = !prev ? (a.some(x => x.kind === 'coach') ? 'first' : '') : Math.abs(d) < NOISE8 ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`;
  a.push(e); store(KEY_LOG, a.slice(-200)); tellCoach(e);
}
function logKg(k) { const a = logAll(), e = a[a.length - 1]; if (e && e.kind === 'coach') { e.kg = k; store(KEY_LOG, a); tellCoach(e); } }
// 다른 앱에 알리는 결과: 기록 + 점검마다 [통과, 절반, 0점] 스윙 수
function tellCoach(e) {
  const R = view.C.sets.flatMap(S => S.reps);
  tell('result', { ...e, checks: Object.fromEntries(CHECKS.map(q => [q, [2, 1, 0].map(s => R.filter(r => r.c[q].s === s).length)])) });
}

// ---------- 1. 찍기 ----------
let cam = null, camFacing = 'user', peekTimer = 0, peekBusy = false, rec = null, camState = 'idle', camRun = 0;   // idle · count · rec · stop
const lum = Object.assign(document.createElement('canvas'), { width: 16, height: 28 });
function drawCamText() {
  for (const s of $('chk').children) s.textContent = tx.chk[s.dataset.k];
  $('recBtn').textContent = camState === 'idle' ? tx.recStart : camState === 'count' ? tx.cancel : tx.recStop;
  $('camNote').textContent = drumN ? tx.drumNote : oneQ && isCoach(set) ? `${PAGE[lang].oneL('')}: ${PAGE[lang].fix[oneQ][0]}` : isCoach(set) ? tx.recNote8 : tx.recNote;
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
  // 메이스벨은 옆으로 넓게 돈다: 화면 폭에 1.9m쯤(방망이가 지나는 폭 + 여유)이 들어와야 끝이 안 잘린다
  const near = body && isCoach(set) && torso > 0.288 * set.cm * (camV.videoWidth / camV.videoHeight) / 190;
  const light = bright >= 45, head = body && p[0][1] > 0.1, size = body && torso >= 0.09 && head && !near;
  const st = { body, feet, light, size };
  for (const s of $('chk').children) s.classList.toggle('ok', !!st[s.dataset.k]);
  $('camLine').classList.toggle('bad', body && !feet);
  if (camState === 'idle' && performance.now() > hintHold) camHint(!p || !body ? 'nobody' : !light ? 'dark' : !feet ? 'feet' : near ? 'near' : !head ? 'head' : torso < 0.09 ? 'far' : 'ok');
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
  let plan = null, m0 = 0, len = (devOpts && devOpts.take) || (isCoach(set) ? TAKE8 : TAKE_S);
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
  const least = isCoach(set) ? 5 : LEN.min;
  if (secs < (plan ? m0 + Math.max(least, 6 * plan.rep) + 0.5 : least)) { openCam('short'); return; }
  take = { ex: set.ex, kg: kgNow(), cm: set.cm, view: set.view, how: 'cam', drum: plan ? { n: drumN, rep: plan.rep, m0 } : null };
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
  an = null; res = null; videoBlob = null; cardBlob = null; isDemo = false; view.close(); dropShot(); file = f;
  if (!o.cam) take = { ex: set.ex, kg: kgNow(), cm: set.cm, view: set.view, how: 'file', drum: null };
  const c8 = isCoach(take), M = lim();
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = URL.createObjectURL(f);
  show('work'); workUI(o.auto || c8 ? 'scan' : 'trim'); setBar(0); setMsg('opening');
  $('go').disabled = true;
  v.onloadedmetadata = async () => {
    v.onloadedmetadata = null;
    if (stale(my)) return;
    if (v.duration === Infinity) await fixDuration();   // 브라우저가 바로 녹화한 webm은 길이가 비어 있다
    if (stale(my)) return;
    const D = v.duration;
    if (!Number.isFinite(D) || !v.videoWidth) return fail('errOpen');
    if (D < M.min - 0.5) return fail('errShort', M.min);
    t0 = clamp(o.t0 || 0, 0, Math.max(0, D - M.min));
    t1 = Math.min(D, o.t1 || t0 + M.def, t0 + M.max);
    want = t1 - t0;
    for (const r of [$('rs'), $('re')]) { r.max = D.toFixed(2); r.step = '0.1'; }
    $('rs').value = t0; $('re').value = t1;
    updateTrimInfo();
    cv.width = 1080; cv.height = 1920; ratio(); painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
    try { await v.play(); v.pause(); } catch (e) { /* 소리 없는 영상이라 대개 된다. 안 되면 넘어간다 */ }
    if (stale(my)) return;
    await seekTo(v, t0);
    if (stale(my)) return;
    painter.scan(v, null);
    $('go').disabled = false;
    if (!o.auto && !(c8 && D <= M.max + 1)) { workUI('trim'); setMsg(''); }
    warm().catch(() => {});   // 고르는 동안 AI를 미리 받아 둔다
    // 코치 화면은 스윙이 잘 보이는 곳을 스스로 고른다. 90초가 넘는 영상만 구간을 묻는다
    if (o.auto || (c8 && D <= M.max + 1)) run();
  };
  v.onerror = () => { if (!stale(my)) fail('errOpen'); };
  v.src = srcUrl;
  v.load();
}
const fmtT = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
function updateTrimInfo() {
  if (!(t1 > t0)) return;
  $('trimInfo').textContent = `${fmtT(t0)} – ${fmtT(t1)} · ${tx.secFmt(nf(lang, t1 - t0, 1))}`;
  $('rangeMax').textContent = tx.rangeMax(lim().max);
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
  t0 = clamp(+$('rs').value, 0, Math.max(0, D - lim().min));
  t1 = Math.min(D, t0 + want);
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t0);
});
$('re').addEventListener('input', () => {
  const D = v.duration, M = lim();
  t1 = clamp(+$('re').value, Math.min(D, M.min), D);
  if (t1 - t0 > M.max) t0 = t1 - M.max;
  if (t1 - t0 < M.min) t0 = Math.max(0, t1 - M.min);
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
  v.onerror = () => { if (!stale(my) && busy === 'scanning') { gen++; fail('errOpen'); } };   // 읽는 사이 영상이 깨지면 기다리지 않고 알린다
  const p = isCoach(take) ? scanCoach(my) : scan(my); scanP = p;
  try { await p; } finally { if (scanP === p) scanP = null; }
}
async function scan(my) {
  busy = 'scanning';
  show('work'); workUI('scan'); setBar(0); setMsg('loadingAI'); waitSay(my); lock();
  const a0 = t0, a1 = t1, tk = take;
  try {
    cv.width = 1080; cv.height = 1920; ratio(); painter = new Painter(cv, v.videoWidth, v.videoHeight, null, tx);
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
      return fail(...whyNot(e));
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

// ---------- 3-2. 뒤에서 찍은 메이스벨: 방망이 끝까지 따라가 스윙마다 본다 ----------
const ERR8 = { nobody: 'errNobody', still: 'errStill8', far: 'errFar', cut: 'errCut', lost: 'errLost', front: 'errFront' };
async function scanCoach(my) {
  busy = 'scanning';
  show('work'); workUI('scan'); setBar(0); setMsg('loadingAI'); waitSay(my); lock(); fontsReady();
  const a0 = t0, a1 = t1, tk = take;
  try {
    painter = null; const w = watcher(cv, v.videoWidth, v.videoHeight), num = new Intl.NumberFormat(lang); ratio(); $('readN').hidden = false; $('readN').textContent = '';
    let got, part = '', from = 0, u0 = 0;
    try {
      got = await read(v, a0, a1, {
        H: tk.cm / 100, view: tk.view, sure: !!tk.sure, max: set.read || 0, log: dlog, stopped: () => stale(my),
        say: (u, name) => {
          if (stale(my)) return;
          if (name !== part) { part = name; w.cut(); from = performance.now(); u0 = u; }
          const done = (u - u0) / (1 - u0), left = done > 0.08 ? (performance.now() - from) / 1000 * (1 - done) / done : 0;   // 남은 시간은 5초 단위로
          setBar(u); setMsg(name === 'scan' ? 'looking' : 'measuring', Math.round(u * 100), left > 4 ? 5 * Math.ceil(left / 5) : 0);
        },
        onFrame: (img, p) => { if (stale(my)) return; w.draw(img, p, part !== 'scan'); $('readN').textContent = tx.joints(num.format(w.read)); },
      });
    } catch (e) {
      if (e instanceof Stop || stale(my)) return;
      console.error(e); dlog('read error', e);
      if (e instanceof Slow) return fail('errSlow');
      return fail(...whyNot(e));
    }
    if (stale(my)) return;
    if (DEV) window.__dev.raw = () => [...got.sets, ...got.rest].map(s => s.J).filter(Boolean);   // 새 시험 자료를 뜰 때(거절된 영상도)
    if (got.why) return fail(ERR8[got.why] || 'errStill8');
    if (set.read !== got.max) { set.read = got.max; store(KEY_SET, set); }
    const data = { video: { w: v.videoWidth, h: v.videoHeight }, sets: got.sets.map(o => ({ id: o.id, src: o.t0, A: o.A, dark: o.dark, Q: deep(o) })), whole: a1 - a0, read: got.read };
    setBar(1); setMsg('foundN', data.sets.reduce((n, o) => n + (o.A.hearts || []).filter(h => h.whole && h.clean).length, 0)); $('readN').textContent = tx.shooting; await takeShot(data, () => !stale(my)); if (stale(my)) return;
    stamp = stampNow(); videoBlob = null; vsText = ''; drumPass = false;
    busy = ''; show('coach');
    if (!await view.open(data, coachOpt())) return fail('errCut');
    if (stale(my)) { view.close(); return; }
    unlock(); tried(); drumCoach(); logCoach(); drawCoach();
    if (devOpts && devOpts.save) devSave();
  } catch (e) {
    console.error(e); dlog('scan error', e);
    if (!stale(my)) fail('err', String((e && e.message) || e).slice(0, 120));
  } finally {
    if (busy === 'scanning') { busy = ''; if (screen !== 'cam') unlock(); }
  }
}
// 앞뒤까지 되살리기(돌려 보기 · 여는 장면). 못 하면 없는 대로 간다
const deep = o => { try { return solid(o.A, depths(o.A, o.J && o.J.wld, { tall: v.videoHeight > v.videoWidth, H: (take.cm || set.cm) / 100 })); } catch (e) { dlog('depth', e); return null; } };
const coachOpt = () => {
  const P = PAGE[lang], D = view.D;
  return { lang, kg: take.kg, cm: take.cm || set.cm, tipOff: !!set.seen, demo: isDemo, vs: isDemo ? '' : vsLine(), was: isDemo || !oneWas ? '' : P.was(FILM[lang].check[oneWas.q], oneWas.a, oneWas.an, oneWas.b, oneWas.bn), drum: take.drum && !isDemo ? (drumPass ? P.drumOk(take.drum.n) : P.drumNo) : '', part: D && !D.demo && D.whole - D.read > 3 ? P.part(Math.round(D.whole), Math.round(D.read)) : '' };
};
const tried = () => { if (!set.tried) { set.tried = 1; store(KEY_SET, set); } };
function drawCoach() {
  const P = PAGE[lang];
  $('ckDemo').hidden = !isDemo; $('ckDemo').textContent = tx.demoKg(take.kg || 8); $('ckSend').hidden = !isDemo || !!EMBED; $('ckSend').lastElementChild.textContent = tx.sendAppSub; $('ckSave').textContent = P.saveL; $('ckAgain').textContent = isDemo ? tx.goCam : mode === 'cam' ? P.again : P.other;
  $('ckSave').parentElement.hidden = false; $('ckSave').hidden = isDemo; $('ckAgain').classList.toggle('primary', isDemo);
  $('ckDrum').textContent = P.drum; $('ckDrum').hidden = isDemo; $('ckHome').textContent = P.home;
  drawShot().catch(e => dlog('shot', e)); if (view.C) view.set(coachOpt());
}
// 북소리 통과: 평균 70점 이상이고 내 박자가 북소리에서 4% 넘게 벗어나지 않았을 때
function drumCoach() {
  if (!take.drum) return;
  drumPass = view.average() >= 70 && Math.abs(view.tempo() / take.drum.rep - 1) <= 0.04;
  if (drumPass) { const p = load(KEY_DRUM, {}); p[take.ex] = Math.max(+p[take.ex] || 0, take.drum.n); store(KEY_DRUM, p); }
}
// 저장용 화면(1080×1920). 보는 화면과 같은 그림을 인스타 안전 영역에 맞춰 다시 그린다
const FILM8 = { W: 1080, top: 240, tall: 1920, mx: 110, foot: 360 };
const coachFilm = (img, fin = false) => makeCoach(view.D.video, view.D.sets, img, { lang, kg: take.kg, cm: take.cm || set.cm, ...FILM8, open: true, fin });
// 연속 사진: 결과를 열기 전, 영상 요소가 놀고 있을 때 한 번 만든다. 못 만들면(카메라가 움직임 · 온전한 스윙 없음) 조용히 없는 대로 간다
async function takeShot(data, alive) {
  dropShot(); if (devOpts && devOpts.noshot) return; let best = null; const go = async (S, k) => { for (let i = 0; i < 3; i++) { await shown(); await seekTo(v, S.src + (k + 0.5) / S.A.F); if (!v.seeking && !document.hidden) return; } throw new Error('seek'); };
  try { const C = makeCoach(data.video, data.sets, () => v, { lang, kg: take.kg, cm: take.cm || set.cm }), fix = C.empty ? null : toFix(C.sets).pick[0]; best = C.empty ? null : pickSwing(C);
    if (fix) try { const p = fixPlan(fix, data.video); await go(p.S, p.k); if (!alive()) return; data.fix = { key: p.key, still: grab(p, v) }; } catch (e) { dlog('fix', e); }
    if (best) { const w = wearer(data.video); shot = await cutout(data.video, v, best, { seek: go, alive, look: (S, k) => w.add(v, S.A, k) }); const c = w.done(); dlog('wear', c); for (const S of data.sets) if (S.Q) S.Q.wear = c; } } catch (e) { dlog('shot', e); shot = null; }
  if (!shot && best && alive()) drawnShot(best, data.video);
}
// 오려 낼 수 없으면(카메라가 움직임) · 영상을 싣지 않는 예시면: 되살린 몸과 방망이로 같은 그림을 그린다
function drawnShot(best, video) { try { shot = best && studio(best, video); } catch (e) { dlog('studio', e); shot = null; } }
function dropShot() { if (shot) for (const c of [shot.photo, shot.base, ...Object.values(shot.layers).map(l => l.c)]) c.width = c.height = 1; shot = null; shotBlob = null; shotKey = ''; shotSeen = false; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = ''; $('ckShot').hidden = true; $('shotImg').removeAttribute('src'); }
// 결과 화면의 큰 사진: 처음 눈에 들어올 때 저장하는 영상의 끝 장면처럼 방망이가 하나씩 찍힌다. 다 찍히면 사진으로 바꾸고 캔버스를 돌려준다
let shotSeen = false;
function playShot() {
  if (shotSeen || !shot || !shotBlob || !view.C || busy || calm()) return; shotSeen = true;
  const mine = shot, c = $('shotCv'), x = (c.width = 1080, c.height = 1920, c.getContext('2d', { alpha: false })), sc = strobeScene(shot, view.C.feltT, { lang, kg: take.kg }), end = 0.2 + 0.075 * shot.kept.length + 0.5; let t0 = 0;
  const f = n => { t0 = t0 || n; const t = (n - t0) / 1000; if (t > end || shot !== mine || busy || c.closest('[hidden]:not(canvas)')) { sc.drop(); c.hidden = true; c.width = c.height = 1; return; } sc.draw(x, t); c.hidden = false; requestAnimationFrame(f); }; requestAnimationFrame(f);
}
if (window.IntersectionObserver) new IntersectionObserver(L => { if (L[L.length - 1].isIntersecting) playShot(); }, { threshold: 0.6 }).observe($('ckShot'));
// 말이나 방망이 무게가 바뀌면 글과 숫자만 다시 얹는다
let shotKey = '';
async function drawShot() {
  const P = PAGE[lang], key = `${lang}|${take && take.kg}`, b = $('ckShot'); b.hidden = !shotBlob; b.querySelector('b').textContent = P.shotH; b.querySelector('small').textContent = shot && shot.built ? P.shotB : P.shotS;
  if (!shot || !view.C || key === shotKey) return; shotKey = key; await fontsReady(); if (!shot || key !== shotKey) return;
  const c = poster(shot, view.C.feltT, { lang, kg: take.kg }), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); c.width = c.height = 1; if (!blob || !shot || key !== shotKey) return;
  shotBlob = blob; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = URL.createObjectURL(blob); $('shotImg').src = shotUrl; b.hidden = false; if (!$('sheet').hidden) drawSheet();
}
async function coachPic() {
  const top = view.heavy(); cardBlob = null;
  await view.pause(); await view.move(view.T > view.C.t0 + 0.05 ? view.T : top ? top.t : 0);   // 영상을 만들다 온 뒤에도 몸과 숫자가 같은 순간이게 늘 옮긴 뒤에 그린다
  const C = coachFilm(() => (view.D.blank ? null : v), true), c = Object.assign(document.createElement('canvas'), { width: C.W, height: C.H });
  C.draw(c.getContext('2d', { alpha: false }), view.T, 1);
  cardBlob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
  if (cardUrl) URL.revokeObjectURL(cardUrl);
  cardUrl = cardBlob ? URL.createObjectURL(cardBlob) : ''; if (!$('sheet').hidden) drawSheet();
}
// 여는 장면부터 세트마다 장면을 옮기며 녹화한다. 평균 카드가 떠 있는 동안 다음 세트로 미리 옮겨 끊기지 않게 한다
// plan이 있으면 짧은 영상(reel.js), 없으면 세트를 전부 담는다
// 한 장씩 그려 담는다(mp4.js). 기기가 느려도 길이와 박자가 그대로다. 못 하는 기기면 null을 주고, 그러면 아래 coachFrames가 화면을 녹화한다. plan이 있으면 짧은 영상, 없으면 세트 전부
async function coachFilmed(C, x, plan, tick, song) {
  const cfg = await canFilm(C.W, C.H, 30, plan ? 1e7 : 8e6); if (!cfg) return null; const O = C.open, dur = plan ? plan.dur : C.dur + TAIL, scene = plan && shot && strobeScene(shot, C.feltT, { lang, kg: take.kg }), alive = () => !aborted; C.then = plan ? { S: plan.S, k: plan.a } : null;
  let at = null, slow = 0, was = 0; const need = async (S, k) => { const q = S.src + (k + 0.5) / S.A.F; while (at !== q && !aborted) { await shown(); await seekTo(v, q); if (!document.hidden && !v.seeking) at = q; } };   // 화면을 끄거나 다른 앱에 갔다 왔을 때, 기기가 느려 아직 옮기는 중일 때는 그 장을 다시 찾는다(옛 장이 담기지 않게)
  C.fine = (devOpts && devOpts.fine) || 1;
  try {
    const sound = song ? await cutSong(song, dur) : await renderBeats(plan ? plan.beats : fullBeats(C), dur);
    return await makeFilm(cv, cfg, { dur, sound, alive, tick, draw: async t => {
      if (scene && t < 0.02) scene.still(x);   // 첫 장은 다 만든 사진: 인스타는 첫 장을 표지로 쓰고, 끝 장면이 같은 사진이라 되풀이해 틀 때 이어진다
      else if (t < C.t0 - 1e-6) { await need(O.S, O.k2 !== O.k1 && t > 2.9 ? O.k2 : Math.round(C.where(Math.min(t, O.drop)).k)); const n = performance.now(); if (was && n - was > 150 && !(devOpts && devOpts.fine) && ++slow > 5 && C.fine > 0.5) { C.fine *= 0.75; slow = 0; } was = n; C.draw(x, t); }   // 몸을 곱게 그리되, 너무 느린 기기에서는 조금 덜 곱게
      else if (!plan) { const q = C.where(t); await need(q.S, Math.floor(q.k + 1e-6)); C.draw(x, Math.min(t, C.dur - 1e-3)); nameCard(x, (t - C.dur + 0.1) / 0.35); }
      else if (t < plan.T1 - 1e-6) { const k = Math.min(plan.b, plan.a + (t - C.t0) * plan.S.A.F); await need(plan.S, Math.floor(k + 1e-6)); C.draw(x, C.timeOf(plan.S, k)); }
      else if (scene) scene.draw(x, t - plan.T1); else { C.draw(x, C.timeOf(plan.S, plan.b)); nameCard(x, (t - plan.T1) / 0.35); }
    } });
  } finally { if (scene) scene.drop(); }
}
// 곡의 pos초부터 len초만큼. 끝 0.4초는 잦아든다
async function cutSong({ buf, pos }, len) {
  const oc = new OfflineAudioContext(2, Math.ceil(len * 48000), 48000), s = oc.createBufferSource(), g = oc.createGain(); s.buffer = buf; s.connect(g); g.connect(oc.destination); g.gain.setValueAtTime(1, Math.max(0, len - 0.4)); g.gain.linearRampToValueAtTime(0, len); s.start(0, pos); return oc.startRendering();
}
async function coachFrames(C, x, hold, onStart, tick, plan) {
  const F = C.sets[0].A.F, g = hold.getContext('2d'), at = S => seekTo(v, S.src + (S.k0 + 0.5) / F);
  // 영상을 b장까지 원래 속도로 틀며 한 장씩 그린다
  const roll = (S, b, draw, begun) => new Promise((resolve, reject) => {
    let done = false; const useV = typeof v.requestVideoFrameCallback === 'function', end = e => { if (done) return; done = true; v.pause(); e ? reject(e) : resolve(); };
    const on = m => { const k = (m - S.src) * F; if (k >= b - 0.2) return end(); draw(clamp(k, S.k0, S.n - 1)); };
    if (useV) { const f = (t, md) => { if (done) return; on(md.mediaTime); if (!done) v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    const loop = () => { if (done) return; if (aborted) return end(new Stop()); if (v.ended) return end(); if (!useV) on(v.currentTime); requestAnimationFrame(loop); };
    v.play().then(() => { if (begun) begun(); requestAnimationFrame(loop); }, end);
  });
  const clock = (len, draw) => new Promise((resolve, reject) => { const s = performance.now(), f = () => { if (aborted) return reject(new Stop()); const e = (performance.now() - s) / 1000; if (e >= len - 1e-3) return resolve(); draw(e); requestAnimationFrame(f); }; f(); });
  v.playbackRate = 1;
  if (plan) {
    const { S, a, b } = plan; C.then = { S, k: a }; const scene = shot && strobeScene(shot, C.feltT, { lang, kg: take.kg }); let on = false;
    try {
      await playOpening(C, v, { alive: () => !aborted, draw: t => { C.draw(x, t); if (!on) { on = true; onStart(); } tick(t); } }); if (aborted) throw new Stop();
      if (plan.cut) { g.drawImage(v, 0, 0, hold.width, hold.height); hold.on = true; C.draw(x, C.t0 - 0.01); await seekTo(v, S.src + (a + 0.5) / F); hold.on = false; }
      await roll(S, b, k => { C.draw(x, C.timeOf(S, k)); tick(C.t0 + (k - a) / F); });
      await clock(plan.show, e => { if (scene) scene.draw(x, e); else { C.draw(x, C.timeOf(S, b)); nameCard(x, e / 0.35); } tick(plan.T1 + e); });
    } finally { if (scene) scene.drop(); }
    return;
  }
  if (C.open) {
    let on = false; await playOpening(C, v, { alive: () => !aborted, draw: t => { C.draw(x, t); if (!on) { on = true; onStart(); } tick(t); } }); if (aborted) throw new Stop();
    g.drawImage(v, 0, 0, hold.width, hold.height); hold.on = true; C.draw(x, C.t0 - 0.01); const next = at(C.sets[0]); await next; hold.on = false; onStart = () => {};
  } else { await at(C.sets[0]); }
  C.draw(x, C.t0);
  for (const [i, S] of C.sets.entries()) {
    await roll(S, S.n - 1, k => { const T = C.timeOf(S, k); C.draw(x, T); tick(T); }, () => { if (!i) onStart(); });
    g.drawImage(v, 0, 0, hold.width, hold.height); hold.on = true;
    const last = !C.sets[i + 1], next = last ? null : at(C.sets[i + 1]), len = S.t2 - S.t1; await clock(len + (last ? TAIL : 0), e => { C.draw(x, Math.min(S.t1 + e, S.t2 - 1e-3)); if (last) nameCard(x, (e - len + 0.1) / 0.35); tick(S.t1 + e); });
    await next; hold.on = false;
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
const condKey = e => `${e.ex}|${e.view}|${e.kind || ''}`;
function drawLog() {
  const all = logAll(), keys = [...new Set(all.map(condKey))];
  if (!keys.includes(logTab)) logTab = all.length ? condKey(all[all.length - 1]) : '';
  $('logTabs').replaceChildren(...keys.map(k => {
    const [ex, side, kind] = k.split('|'), b = Object.assign(document.createElement('button'), { type: 'button', textContent: `${tx.exN[ex] || tx.exN.free} · ${kind ? tx.scoreTab : side === 'back' ? tx.viewBack : tx.viewFront}` });
    b.setAttribute('aria-pressed', String(k === logTab));
    b.addEventListener('click', () => { logTab = k; drawLog(); });
    return b;
  }));
  const rows = all.filter(e => condKey(e) === logTab), end = rows[rows.length - 1], line = rows.filter(e => e.std === end.std && e.eng === end.eng), c = $('logCv');   // 기준이나 엔진 판이 다른 점수는 한 선에 잇지 않는다(목록에는 모두 있다)
  c.hidden = line.length < 2;
  if (line.length >= 2) logPlot(c.getContext('2d'), c.width, c.height, line.slice(-12).map(e => (e.kind ? { pct: e.score } : e)), end.kind ? 0 : 80);
  const fmt = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('logRows').replaceChildren(...(rows.length ? rows.slice().reverse().map(e => {
    const row = document.createElement('div');
    row.className = 'log-row';
    const what = e.kind ? [`${tx.exN[e.ex]}${e.kg ? ` ${e.kg}kg` : ''}`, tx.swings(e.n), e.load ? `${PAGE[lang].heavy} ${e.kg ? `${Math.round(e.load * e.kg)}kg` : `${nf(lang, e.load, 1)}×`}` : '', e.drum ? tx.stepN(e.drum) : ''].filter(Boolean).join(' · ') : `${tx.cardLine(e.ex, e.kg, e.n)} · ${tx.secFmt(nf(lang, e.per, 1))}${e.drum ? ` · ${tx.stepN(e.drum)}` : ''}`, val = e.kind ? e.score : e.pct;
    row.append(Object.assign(document.createElement('span'), { className: 'when', textContent: fmt.format(new Date(e.at)) }),
      Object.assign(document.createElement('span'), { className: `pct${val == null ? ' none' : !e.kind && val >= 80 ? ' ice' : ''}`, textContent: val == null ? tx.practice : e.kind ? tx.points(val) : `${val}%` }),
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
async function render(kind) {
  if (screen === 'coach' || view.C) return renderCoach(view.C && view.C.open ? kind : 'full');
  if (busy || !an || !res) return;
  busy = 'rendering'; aborted = false; hiddenStop = false;
  show('work'); workUI('render'); setBar(0); setMsg('rendering'); lock();
  videoBlob = null;
  const chunks = [];
  let rc = null, src = null, failed = null, stopped = null, broke = null;
  try {
    const snap = painter && painter.snap;   // 기록 카드에 쓴 한 장은 이어서 들고 간다
    cv.width = 1080; cv.height = 1920; ratio(); painter = new Painter(cv, v.videoWidth, v.videoHeight, an, tx, res, { ex: take.ex, kg: take.kg });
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
      rc.onerror = e => { broke = (e && e.error) || new Error('recorder'); aborted = true; };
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
  await finishRender(rc, src, stopped, broke || failed, chunks, 'result');
}
async function finishRender(rc, src, stopped, failed, chunks, home, made, kind) {
  try { if (src) src.stop(); } catch (e) { /* 이미 멈춤 */ }
  if (rc) {
    try { if (rc.state !== 'inactive') rc.stop(); else if (rc.onstop) rc.onstop(); } catch (e) { if (rc.onstop) rc.onstop(); }
    await stopped;
    if (!failed && !chunks.length) failed = new Error('empty');
  }
  busy = ''; unlock();
  const back = screen === 'work';   // 만드는 사이 처음으로 갔으면 그대로 둔다
  if ((!rc && !made) || failed) {
    if (failed && !(failed instanceof Stop)) { console.error(failed); dlog('render error', failed); }
    if (!back) return;
    show(home);
    if (!rc && !(failed instanceof Stop)) { openSheet(); $('sheetMsg').textContent = tx.errNoRec; $('makeVideo').hidden = true; }
    else if (hiddenStop) { openSheet(); $('sheetMsg').textContent = tx.errHidden; }
    else if (!(failed instanceof Stop)) { openSheet(); $('sheetMsg').textContent = tx.err(String((failed && failed.message) || failed).slice(0, 80)); }
    return;
  }
  const type = made ? made.type : (rc.mimeType || mimeUsed || 'video/webm').split(';')[0];
  videoBlob = made || new Blob(chunks, { type }); if (kind) filmKind = kind;   // 새 영상이 다 된 뒤에야 앞의 것을 바꾼다
  if (outUrl) URL.revokeObjectURL(outUrl);
  outUrl = URL.createObjectURL(videoBlob);
  out.src = outUrl;
  if (back) { show(home); openSheet(); $('sheetMsg').textContent = /webm/.test(type) ? tx.webmNote : ''; }
  if (devOpts && devOpts.save) devSave();
}
async function renderCoach(kind = 'short') {
  if (busy || !view.C) return;
  const T = view.T; await view.pause();
  busy = 'rendering'; aborted = false; hiddenStop = false;
  show('work'); workUI('render'); setBar(0); setMsg('rendering'); lock();
  const chunks = [], hold = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
  let rc = null, src = null, snd = null, failed = null, stopped = null, broke = null, made = null;
  try {
    const C = coachFilm(() => (hold.on ? hold : v)), x = cv.getContext('2d'), S0 = C.sets[0]; cv.width = C.W; cv.height = C.H; ratio(); C.fine = Math.min(C.fine, view.C ? view.C.fine : 1);
    const plan = kind === 'short' ? reelPlan(C, shot) : null, total = plan ? plan.dur : C.dur + TAIL;
    // 북소리에 맞춰 찍은 한 세트면 곡을 실제로 나온 자리에 다시 얹는다
    let song = null, mus = null;
    if (!plan && take.drum && C.sets.length === 1) {
      const from = S0.src + S0.k0 / S0.A.F, ms = take.drum.m0, pl = drumPlan(take.drum.n, take.drum.rep * (1 + STEP_UP * (take.drum.n - 1)));
      const lead = from - ms - C.t0, pos = lead + pl.bar * Math.max(0, Math.ceil(-lead / pl.bar));   // 저장한 영상의 0초가 곡의 몇 초인가. 여는 장면만큼 앞당기되 마디가 맞게 민다
      try { const buf = await renderMusic({ ...pl, bars: Math.max(1, Math.ceil((pos + C.dur + TAIL) / pl.bar)) }, pos + C.dur + TAIL + 1); if (buf) song = { buf, pos }; } catch (e) { dlog('music error', e); }
    }
    if (!(devOpts && devOpts.rec)) { const F0 = C.fine; try { made = await coachFilmed(C, x, plan, t => setBar(t / total), song); } catch (e) { dlog('film', e); console.warn(e); made = null; } if (aborted) throw new Stop(); C.fine = F0; }   // 안 되면 아래에서 화면을 녹화한다
    if (!made && song) { const ac = ensureAudio(); if (ac && ac.createMediaStreamDestination) mus = { ac, buf: song.buf, dest: ac.createMediaStreamDestination(), offset: song.pos, delay: 0 }; }
    // 북을 따로 맞춘 세트가 아니면 스윙이 직접 북을 친다: 가장 무거운 순간마다 한 번
    let dest = mus && mus.dest; if (!mus && !made) { const ac = ensureAudio(); try { if (ac && ac.createMediaStreamDestination) { dest = ac.createMediaStreamDestination(); snd = drummer(ac, [dest, ac.destination], plan ? plan.beats : fullBeats(C)); } } catch (e) { dlog('sound', e); dest = snd = null; } }
    if (!made) { rc = makeRecorder(dest && dest.stream.getAudioTracks()[0]); if (!rc && dest) { mus = snd = null; rc = makeRecorder(); } }
    if (rc) {
      rc.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      stopped = new Promise(r => { rc.onstop = r; });
      rc.onerror = e => { broke = (e && e.error) || new Error('recorder'); aborted = true; };
      await coachFrames(C, x, hold, () => { rc.start(1000); if (mus) { src = mus.ac.createBufferSource(); src.buffer = mus.buf; src.connect(mus.dest); src.connect(mus.ac.destination); src.start(mus.ac.currentTime + mus.delay, mus.offset); } }, t => { setBar(t / total); if (snd) snd.at(t); }, plan);
    }
  } catch (e) { failed = e; }
  if (snd) setTimeout(() => snd.stop(), 900);
  await finishRender(rc, src, stopped, broke || failed, chunks, 'coach', made, kind);
  if (screen === 'coach') view.move(T);
}
function openSheet(which) {
  const c8 = !!view.C; pic = !c8 ? '' : which === 'shot' ? 'shot' : videoBlob ? 'film' : shotBlob ? 'shot' : 'now';
  if (c8) { cardBlob = null; coachPic().catch(e => dlog('pic', e)); }
  $('sheet').hidden = false; $('sheetMsg').textContent = ''; drawSheet();
}
// 저장 창: 코치 화면이면 그림을 골라 가며 본다(분석 영상 · 연속 사진 · 이 장면)
function drawSheet() {
  const c8 = !!view.C, has = !!videoBlob, film = c8 ? pic === 'film' : has, P = PAGE[lang], tabs = [['film', has], ['shot', !!shotBlob], ['now', true]].filter(o => o[1]);
  $('picTabs').hidden = !c8 || tabs.length < 2; $('picTabs').replaceChildren(...tabs.map(([id]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: P.pics[id] }); b.setAttribute('aria-pressed', String(id === pic)); b.addEventListener('click', () => { pic = id; $('sheetMsg').textContent = ''; drawSheet(); }); return b; }));
  if (c8) { const u = pic === 'shot' ? shotUrl : cardUrl; if (u && $('cardImg').getAttribute('src') !== u) $('cardImg').src = u; $('cardImg').style.visibility = pic === 'now' && !cardBlob ? 'hidden' : ''; $('cardImg').alt = P.pics[film ? 'now' : pic]; }
  $('cardImg').hidden = film; out.hidden = !film; $('makeVideo').hidden = has || isDemo; $('saveCsv').hidden = isDemo; $('sendApp').hidden = !!EMBED; $('sendApp').lastElementChild.textContent = tx.sendAppSub; $('saveVideo').hidden = !film;
  // 영상은 두 가지다: 자랑하기 좋은 짧은 것, 세트를 전부 담은 것
  const q = c8 && !isDemo && reelPlan(view.C, shot), secs = [q ? Math.round(q.dur) : 0, c8 ? Math.round(view.C.dur + TAIL) : 0], other = has && filmKind === 'full' ? 'short' : 'full', [m1, m2] = $('makeVideo').children;
  m1.textContent = q ? P.mk(secs[0]) : tx.saveVideo; m2.textContent = q ? P.mkS : tx.saveVideoSub; $('makeFull').dataset.k = other; $('makeFull').textContent = other === 'full' ? P.mkAll(secs[1]) : P.mk(secs[0]); $('makeFull').hidden = !q || (other === 'full' && secs[1] - secs[0] < 4);
  $('saveCardT').textContent = c8 ? P.picGo : tx.saveCard; $('saveCardS').textContent = c8 ? (pic === 'shot' ? (shot && shot.built ? P.shotB : P.shotS) : tx.savePicSub) : tx.saveCardSub;
  $('saveCard').hidden = c8 && film; $('saveCard').disabled = c8 && pic === 'now' && !cardBlob; $('saveCard').classList.toggle('primary', !film);
  if (film) out.play().catch(e => { if (e && e.name === 'NotAllowedError') { out.muted = true; return out.play(); } }).catch(() => {}); else out.pause();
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
  if (iabApp) $('sheetMsg').textContent = tx.inApp(tx.apps[iabApp]); else say('saved');   // 인스타 · 카톡 안에서는 내려받기가 조용히 막힐 수 있다
}
$('saveCard').addEventListener('click', () => (view.C && pic === 'shot' ? save(shotBlob, `ai-motion-swing-${stamp}.jpg`) : save(cardBlob, `ai-motion-${stamp}.${view.C ? 'jpg' : 'png'}`)));
$('ckShot').addEventListener('click', () => openSheet('shot'));
$('saveVideo').addEventListener('click', () => save(videoBlob, `ai-motion-${stamp}.${ext(videoBlob && videoBlob.type)}`));
$('saveCsv').addEventListener('click', () => { if (view.C) save(new Blob(['\ufeff' + coachCSV(view.C.sets, take.kg)], { type: 'text/csv' }), `ai-motion-${stamp}.csv`); else if (an && res) save(new Blob(['﻿' + toCSV(an, res)], { type: 'text/csv' }), `ai-motion-${stamp}.csv`); });
// 친구에게 앱 주소만 보낸다. 영상 · 사진 · 기록은 실리지 않는다. 보내기 창이 없는 기기에서는 주소를 복사한다
async function sendApp(b) {
  const url = location.origin + location.pathname.replace(/index\.html$/, ''), text = tx.title.replace(/\s*\n\s*/g, ' ');
  if (navigator.share) { try { await navigator.share({ title: 'AI Motion', text, url }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); b.lastElementChild.textContent = tx.linkCopied; } catch (e) { b.lastElementChild.textContent = url; }
}
for (const id of ['sendApp', 'ckSend']) $(id).addEventListener('click', () => sendApp($(id)));
const make = kind => { ensureAudio(); out.muted = false; v.play().catch(() => {}); v.pause(); render(kind); };
$('makeVideo').addEventListener('click', () => make('short')); $('makeFull').addEventListener('click', () => make($('makeFull').dataset.k));   // 저전력 모드의 아이폰: 누른 순간에 재생 허락을 받아 둔다
$('sheetClose').addEventListener('click', closeSheet);
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });

// ---------- 예시 결과(방덕의 실제 영상을 같은 계산으로 잰 값. 영상은 싣지 않는다) ----------
async function openDemo() {
  try {
    const my = ++gen, was = screen;
    const d = await (await fetch(new URL('../demo/mace.json?v=9', import.meta.url))).json();
    if (stale(my) || busy || screen !== was) return;
    res = an = null; take = { ex: 'mace', kg: 8, cm: d.cm, view: 'back', drum: null, how: 'demo' }; isDemo = true; vsText = ''; videoBlob = null; stamp = stampNow();
    show('coach');
    dropShot(); if (!await view.open({ demo: true, blank: true, video: d.video, sets: d.sets.map(unpackSet) }, coachOpt()) || stale(my)) return view.close();
    tried(); drawnShot(pickSwing(view.C), d.video); drawCoach();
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
function goHome() { gen++; oneQ = ''; if (busy === 'rendering') aborted = true; closeCam(); closeSheet(); if (!busy) unlock(); drumN = 0; show('home'); }
function startAgain(keepDrum) {
  gen++;
  oneQ = ''; if (!keepDrum) drumN = 0;   // 북소리 판이 오류로 끝나 「다시 하기」를 누르면 같은 단으로 다시 찍는다
  if (isDemo) { mode = 'cam'; show('setup'); } else if (mode === 'cam') openCam(); else fileIn.click();
}
$('goCam').addEventListener('click', () => { ensureAudio(); mode = 'cam'; drumN = 0; show('setup'); });
$('goFile').addEventListener('click', () => { mode = 'file'; drumN = 0; show('setup'); });
$('goDemo').addEventListener('click', openDemo);
$('goLog').addEventListener('click', () => show('log'));
hold('mineDown', () => mineStep(-1)); hold('mineUp', () => mineStep(1)); hold('kgDown', () => kgStep(-1)); hold('kgUp', () => kgStep(1)); hold('cmDown', () => cmStep(-1)); hold('cmUp', () => cmStep(1));
$('ckSave').addEventListener('click', () => openSheet());
$('ckAgain').addEventListener('click', () => startAgain(false));
$('ckDrum').addEventListener('click', () => { ensureAudio(); show('drum'); });
$('ckHome').addEventListener('click', goHome);
$('viewBack').addEventListener('click', () => { set.view = 'back'; store(KEY_SET, set); drawSetup(); });
$('viewFront').addEventListener('click', () => { set.view = 'front'; store(KEY_SET, set); drawSetup(); });
$('setupNext').addEventListener('click', () => { if (isCoach(set) && set.kg.mace == null) { $('kgHint').textContent = tx.kgPick; $('kgHint').classList.add('ask'); $('kgField').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); return; } ensureAudio(); if (mode === 'cam') openCam(); else fileIn.click(); });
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
$('retry').addEventListener('click', () => (msgKey === 'errLoad' ? run() : startAgain(true)));   // 통신 때문에 멈췄으면 있던 영상을 그대로 다시 본다(찍은 영상은 저장되지 않아 다시 찍어야 하므로)
// 앞모습으로 다시 읽기: 고른 영상이면 볼 구간을 정하게 하고, 방금 찍은 것이면 바로 읽는다
$('toFront').addEventListener('click', () => { if (busy || !file) return; take = { ...take, view: 'front', drum: null }; useFile(file, { cam: true, t0, auto: take.how === 'cam' }); });
$('sureBack').addEventListener('click', () => { if (busy || !file) return; take = { ...take, sure: true }; run(); });   // 뒤에서 찍은 것이 맞다: 앞뒤를 묻지 않고 다시 읽는다
$('again').addEventListener('click', () => startAgain(false));
$('withDrum').addEventListener('click', () => { ensureAudio(); show('drum'); });
$('seeReps').addEventListener('click', () => show('reps'));
$('openSave').addEventListener('click', () => openSheet());
$('resHome').addEventListener('click', goHome);
$('repsBack').addEventListener('click', () => show('result'));
$('logBack').addEventListener('click', () => show('home'));
$('drumBack').addEventListener('click', () => { stopDrum(); show(view.C ? 'coach' : res && res.ok ? 'result' : 'home'); });
$('drumStart').addEventListener('click', () => { ensureAudio(); stopDrum(); drumN = drumSel; mode = 'cam'; openCam(); });
for (const b of document.querySelectorAll('.lang button')) b.addEventListener('click', () => {
  if (busy || !LANGS.includes(b.dataset.l) || b.dataset.l === lang) return;
  lang = b.dataset.l; tx = texts(lang); applyText();
  if (res && an && !isDemo && painter && painter.snap) makeCard();
  if (view.C) videoBlob = null;   // 저장한 영상의 글은 만든 때의 말이라 다시 만들게 한다
});

if (EMBED) {
  document.body.classList.add('embed');
  if (BACK) document.body.classList.add('alone');   // 창틀 없이 한 화면으로 열렸다: 시계 · 노치 자리를 스스로 비운다
  const b = $('leave'); b.hidden = !BACK; b.addEventListener('click', () => { location.replace(BACK); });   // 이력을 더 쌓지 않는다: 돌아간 뒤 「뒤로」를 눌러도 이 화면으로 다시 오지 않게
} else inAppSetup();
applyText();
show('home');
tell('ready');

// ---------- 이 컴퓨터에서 시험할 때만: ?src=시험영상&t0=&t1=&ex=&view=&auto=1&save=1&video=1 · ?screen=이름 · ?demo=1 ----------
async function devSave() {
  const id = stamp || stampNow();
  const post = (name, body) => fetch(`/__save?name=${encodeURIComponent(name)}`, { method: 'POST', body });
  if (videoBlob) { await post(`out-${id}.${ext(videoBlob.type)}`, videoBlob); await post(`report-video-${id}.json`, JSON.stringify({ mime: mimeUsed, videoType: videoBlob.type, videoSize: videoBlob.size, log: devLog }, null, 1)); return; }
  if (view.C) {
    const C = view.C, sum = C.sets.map(S => ({ id: S.id, src: S.src, dur: +(S.t1 - S.t0).toFixed(2), one: S.A.one, alt: S.A.alt, avg: S.G.avg, scores: S.reps.map(r => r.score), checks: S.reps.map(r => Object.fromEntries(Object.entries(r.c).map(([q, c]) => [q, [Number.isFinite(c.v) ? +c.v.toFixed(2) : null, c.s]]))) }));
    if (!devOpts.nopic) { await coachPic(); await post(`card-${id}.jpg`, cardBlob); }
    await post(`report-${id}.json`, JSON.stringify({ ua: navigator.userAgent, screen, take, avg: view.average(), heavy: view.heavy(), dur: C.dur, VH: C.VH, sets: sum, log: devLog }, null, 1));
    if (devOpts.video) renderCoach();
    return;
  }
  if (cardBlob) await post(`card-${id}.png`, cardBlob);
  if (an && res) await post(`data-${id}.csv`, new Blob([toCSV(an, res)], { type: 'text/csv' }));
  await post(`report-${id}.json`, JSON.stringify({ ua: navigator.userAgent, screen, msg: $('msg').textContent, cardSize: cardBlob && cardBlob.size, take, res: res && { ...res, hands: undefined }, log: devLog }, null, 1));
  if (devOpts.video && res && res.ok) render();
}
if (DEV) {
  const q = new URLSearchParams(location.search), src = q.get('src');
  devOpts = { t0: +q.get('t0') || 0, t1: +q.get('t1') || 0, auto: q.get('auto') === '1', save: q.get('save') === '1', video: q.get('video') === '1', count: +q.get('count') || 0, take: +q.get('take') || 0, nopic: q.get('nopic') === '1', fine: +q.get('fine') || 0, rec: q.get('rec') === '1', noshot: q.get('noshot') === '1' };
  if (+q.get('cm') && !EMBED) set.cm = +q.get('cm');
  if (q.has('kg') && !EMBED) set.kg = { ...set.kg, mace: +q.get('kg') };
  if (EXS.includes(q.get('ex'))) set.ex = q.get('ex');
  if (q.has('view')) set.view = q.get('view') === 'front' ? 'front' : 'back';
  window.__dev = { view, hero: stageHero, take: () => take,
    // 읽어 둔 값으로 결과 화면만 연다(시험용)
    coach: async (blob, sets, o = {}) => { gen++; isDemo = false; take = { ex: 'mace', kg: o.kg || 0, cm: o.cm || 170, view: 'back', how: 'file', drum: o.drum || null }; mode = 'file'; v.src = srcUrl = URL.createObjectURL(blob); await new Promise(r => { v.onloadeddata = r; v.load(); }); stamp = stampNow(); const D = { video: { w: v.videoWidth, h: v.videoHeight }, sets, whole: o.whole || 0, read: o.read || 0 }; await takeShot(D, () => true); show('coach'); const good = await view.open(D, coachOpt()); if (good) { logCoach(); drawCoach(); } return good; }, use: (f, o) => useFile(f, o), home: () => goHome(), screen: () => screen, busy: () => busy, res: () => res, video: () => videoBlob, card: () => cardBlob, show, log: () => devLog, openSheet };
  if (q.get('demo') === '1') openDemo().then(() => { if (SCREENS.includes(q.get('screen'))) show(q.get('screen')); });
  else if (src && /^[\w./-]+$/.test(src)) fetch(src).then(r => r.blob()).then(b => useFile(new File([b], src.split('/').pop(), { type: b.type || 'video/mp4' }), devOpts));
  else if (SCREENS.includes(q.get('screen'))) { if (q.get('screen') === 'cam') openCam(); else show(q.get('screen')); }
}
