// app.js — 화면 흐름: 첫 화면 → 고르기 → 찍기(또는 영상 고르기) → 움직임 읽기 → 결과 → 저장 · 지난 기록 · 북소리
// 결과 화면은 하나고 읽는 길이 둘이다(coachview.js).
//   뒤에서 세워 두고 찍은 메이스벨 = read.js: 스윙마다 여덟 가지를 힘의집 코치의 기준으로 매긴다
//   나머지 모두(다른 도구 · 앞과 옆 · 손에 들고 찍은 영상 · 사람이 많은 곳) = follow.js + move.js: 회마다 같은지를 자기 가운데 값과 견준다
// 첫 길로 못 읽은 메이스벨도 둘째 길로 읽는다. 사람이 3초 넘게 보이면 빈손으로 돌려보내지 않는다.
// 영상은 이 기기 밖으로 나가지 않는다(서버 없음, index.html의 보안 규칙이 바깥 연결도 막는다). 기록도 이 기기(localStorage)에만 남긴다.
import { swapSides } from './metrics.js?v=16';
import { warm, peek, seekTo, shown, able, arrived, Stop } from './extract.js?v=16';
import { NOISE, stdOf } from './center.js?v=16';
import { LIFTS } from './lift.js?v=16';
import { logPlot } from './draw.js?v=16';
import { drumPlan, schedule, renderMusic, renderBeats, drummer, STEP_UP } from './music.js?v=16';
import { reelPlan, fullBeats, strobeScene, nameCard, TAIL } from './reel.js?v=16';
import { canFilm, makeFilm } from './mp4.js?v=16';
import { texts, pickLang, nf, LANGS } from './i18n.js?v=16';
import { read, reach, Slow } from './read.js?v=16';
import { hunt, span, sway, trace } from './follow.js?v=16';
import { Cam } from './steady.js?v=16';
import { movement } from './move.js?v=16';
import { wordsFor } from './freewords.js?v=16';
import { makeCoach } from './coach.js?v=16';
import { coachView, fontsReady } from './coachview.js?v=16';
import { calm } from './player.js?v=16';
import { playOpening } from './player.js?v=16';
import { depths, solid } from './solid.js?v=16';
import { cutout, poster, pickSwing } from './strobe.js?v=16';
import { makeHero } from './hero.js?v=16';
import { arcx } from './arcx.js?v=16';
import { crowd, watcher } from './watch.js?v=16';
import { coachCSV, freeCSV, unpackSet } from './pack.js?v=16';
import { PAGE, FILM } from './words.js?v=16';
import { CHECKS, toFix } from './grade.js?v=16';
import { fixPlan, grab } from './fixpic.js?v=16';
import { EMBED, BACK, preset, tell } from './embed.js?v=16';
import { GROUPS, TOOLS, EXS, lenOf, bestView } from './tools.js?v=16';
import { moments, feltPlan, armCm, marksOf, ATHLETE } from './learn.js?v=16';

const TAKE_S = 30, TAKE8 = 15, COUNT_S = 10, LEN = { min: 4, max: 90 };   // 찍는 길이(되풀이를 세는 도구 · 뒤에서 찍은 메이스벨) · 세기 · 받는 영상의 길이(초)
const ENG8 = 'v9.0', STD8 = 'himuzip-mace-2026.12', NOISE8 = 5, engOf = ex => (LIFTS.includes(ex) ? 'v14.0' : 'v13.0');   // 스윙 점수의 엔진 판 · 기준 · 비슷함의 폭, 중심화 %의 엔진 판(같은 영상의 숫자가 달라질 때만 올린다)
const WIN = { tool: [[24, 17, 12], 8e4], hand: [[30, 21, 14], 7e4], slow: [[45, 30, 21], 9e4] }, SLOW = ['kjerk', 'kpress'], SHAKE = 3;   // 한 번에 재는 토막의 길이(초) 셋과 읽는 데 써도 될 시간(ms). slow = 한 회가 4~5초인 종목 · 휴대폰이 움직였다고 보는 어긋남(가로 320 그림의 px)
const SOURCE_URL = 'https://github.com/bangdeok-kor/ai-motion';   // 소스 코드(공개 저장소)
const KEY_SET = 'aiMotionSet.v1', KEY_LOG = 'aiMotionLog.v1', KEY_DRUM = 'aiMotionDrum.v1';
const SCREENS = ['home', 'setup', 'cam', 'work', 'coach', 'log', 'drum'];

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
if (!set.tl || typeof set.tl !== 'object') set.tl = {};   // 도구마다 고친 길이(cm)
if (!(set.cm >= 120 && set.cm <= 220)) set.cm = 170;
set = preset(set, EXS, bestView);                   // 다른 앱 안에서 열렸으면 그 앱이 넘긴 도구 · 무게 · 키로 시작한다
let mode = 'cam';                         // cam(여기서 찍기) · file(영상 고르기)
let drumN = 0;                            // 북소리에 맞춰 찍는 중이면 단(1~4)
let srcUrl = '', t0 = 0, t1 = 0, want = LEN.max;
let take = null;   // { ex, kg, cm, view, drum: { n, rep, m0 } | null, how, sure }
let file = null;   // 지금 보고 있는 영상 파일
let aborted = false, wake = null, devOpts = null, isDemo = false;
let shot = null, shotBlob = null, shotUrl = '', pic = '', filmKind = 'short';   // 연속 사진(strobe.js) · 저장 창에서 고른 그림 · 만든 영상이 짧은 것인가(short) 세트 전부인가(full)
let cardBlob = null, cardUrl = '', videoBlob = null, outUrl = '', mimeUsed = '', stamp = '';
let msgKey = '', msgArgs = [], iabApp = '', vsText = '';
let oneQ = '', oneFree = false, oneFor = '', oneWas = null;   // 이번에 고치기로 한 점검(찍는 화면에 적어 둔다) · 그 점검이 어느 화면, 어느 도구 · 방향의 것인가 · 지난번에 꼽은 하나가 이번에 어떻게 됐나 { q, a, b }
let entry = null;   // 지금 보는 결과로 남긴 기록(무게를 고치면 여기도 고친다)
const isCoach = o => o.ex === 'mace' && o.view === 'back';   // 뒤에서 찍은 메이스벨만 스윙 점수를 매긴다
const view = coachView(v, { kg: d => { const k = kgStep(d, take.kg); take.kg = k; videoBlob = null; if (!isDemo) logKg(k); view.set({ kg: k }); if (isDemo) $('ckDemo').textContent = tx.demoKg(k || 8); drawShot().catch(e => dlog('shot', e)); }, seen: () => { if (!set.seen) { set.seen = 1; store(KEY_SET, set); } },
  again: q => { ensureAudio(); gen++; mode = 'cam'; drumN = 0; oneQ = q; oneFree = !!(view.C && view.C.free); if (take && !isDemo) { set.ex = take.ex; set.view = take.view; } oneFor = set.ex + set.view; openCam(); },
  // 도구 길이 · 팔 길이: 고치면 체감 무게만 다시 셈한다. 팔 길이는 키로 어림한 값에서 시작한다
  tool: (key, d) => { if (key === 'len') { set.tl = { ...set.tl, [take.ex]: clamp(lenOf(take.ex, set.tl) + 5 * d, 20, 150) }; } else set.arm = clamp((set.arm || armCm(take.cm || set.cm)) + d, 35, 90); store(KEY_SET, set); view.set(coachOpt()); if (entry) { entry.felt = feltNow(); logKg(entry.kg); } }, drum: () => { ensureAudio(); set.ex = take.ex; show('drum'); },
  sure: () => { if (busy || !file) return; take = { ...take, sure: true }; run(); } });   // 뒤에서 찍은 것이 맞다: 앞뒤를 묻지 않고 다시 읽는다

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
  refreshMsg();
  renderScreen();
}
arcx($('arcx'), { calm: calm() });   // 첫 화면 맨 위: ArcX가 0에서 99%까지 차오른다
// 그 아래 메이스벨 칸에서 움직이는 방망이: 화면이 다 뜨고 한가할 때 불러온다
const stageHero = makeHero($('hero'), new URL('../demo/mace.json?v=16', import.meta.url), calm(), () => drawMine());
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
  document.body.classList.toggle('coach-on', name === 'coach' || name === 'work'); document.body.classList.toggle('working', name === 'work'); if (name !== 'home') stageHero.stop(); else { stageHero.go(); if (document.readyState === 'complete') wakeHero(); }
  for (const s of SCREENS) $(s).hidden = s !== name;
  document.querySelector('.about').hidden = name !== 'home';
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
  else if (screen === 'log') drawLog();
  else if (screen === 'drum') drawDrum();
  else if (screen === 'work') { updateTrimInfo(); $('cancel').textContent = $('retry').hidden ? tx.cancel : tx.home; }
}
function workUI(kind) {   // trim · scan · render · error
  $('trim').hidden = kind !== 'trim';
  $('track').hidden = !(kind === 'scan' || kind === 'render');
  $('keep').hidden = !(kind === 'scan' || kind === 'render'); $('readN').hidden = true;
  $('retry').hidden = kind !== 'error';
  $('cancel').textContent = kind === 'error' ? tx.home : tx.cancel;
}
function fail(key, m) {
  busy = ''; unlock();
  show('work'); workUI('error');
  setMsg(key, m);
  if (key === 'errOld') $('retry').hidden = true;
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
  const st = (dir > 0 ? k >= 20 : k > 20) ? 2 : (dir > 0 ? k >= 5 : k > 5) ? 1 : 0.5;
  k = !k && dir > 0 ? (TOOLS[from == null ? set.ex : take.ex].kg[0] || 1) : clamp(Math.round((k + dir * st) * 2) / 2, 0, 100);
  if (from == null || !isDemo) { set.kg[from == null ? set.ex : take.ex] = k; store(KEY_SET, set); } if (screen === 'setup') drawSetup();   // 예시에서 바꾼 무게는 내 무게로 남기지 않는다
  return k;
}
let kgOpen = false;   // 많이 쓰는 다섯(tools.js) + 다른 무게(단추로 맞춘다) + 모름(0). 아직 고르지 않았으면 값이 없다
const pickKg = k => { kgOpen = false; set.kg[set.ex] = k; if (set.ex === 'mace' && k >= 3 && k <= 12) { mineKg = Math.round(k); stageHero.kg(mineKg); drawMine(); } store(KEY_SET, set); drawSetup(); };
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
  // 세 갈래(중심 · 진자 · 리듬)와 그 밖. 갈래마다 이름과 종목 단추
  if (!L.children.length) {
    for (const [g, list] of GROUPS) {
      const box = document.createElement('div'), t = document.createElement('h3'), row = Object.assign(document.createElement('div'), { className: 'chips' }); t.dataset.g = g; box.append(t, row); L.append(box);
      for (const ex of list) {
        const b = Object.assign(document.createElement('button'), { type: 'button' });
        b.dataset.ex = ex; b.setAttribute('role', 'radio');
        b.addEventListener('click', () => { set.ex = ex; set.view = bestView(ex); kgOpen = false; store(KEY_SET, set); drawSetup(); });
        row.append(b);
      }
    }
  }
  for (const t of L.querySelectorAll('h3')) t.textContent = tx.exG[t.dataset.g];
  for (const b of L.querySelectorAll('button')) { b.textContent = tx.exN[b.dataset.ex]; b.setAttribute('aria-checked', String(b.dataset.ex === set.ex)); }
  const k = kgNow(), o = $('kgVal');
  o.textContent = k ? `${nf(lang, k, k % 1 ? 1 : 0)} kg` : tx.kgNone;
  o.classList.toggle('none', !k);
  $('viewBack').setAttribute('aria-pressed', String(set.view === 'back'));
  $('viewFront').setAttribute('aria-pressed', String(set.view !== 'back'));
  const tool = TOOLS[set.ex], list = tool.kg, c8 = list.length > 0;   // 체감 무게를 계산하는 종목은 무게를 꼭 묻는다
  $('kgField').hidden = !c8; $('viewBest').textContent = tool.test ? `${tx.viewTry} ${tx.viewFrom[tool.view]}` : tx.viewBest[tool.view];
  $('exHint').textContent = isCoach(set) ? tx.exHint : ATHLETE[set.ex] ? tx.exHintA : tool.felt ? tx.exHint0 : tx.exHintN;
  const k8 = set.kg[set.ex], odd = c8 && (kgOpen || (k8 > 0 && !list.includes(k8)));
  $('kgLab').textContent = tx.kgQ; $('kgStepper').hidden = c8 && !odd; $('kgChips').hidden = !c8;
  if (c8) $('kgChips').replaceChildren(...[...list.map(q => [`${nf(lang, q, q % 1 ? 1 : 0)} kg`, !odd && k8 === q, () => pickKg(q)]), [tx.kgOther, odd, () => { if (!(k8 > 0)) set.kg[set.ex] = list[2]; kgOpen = true; store(KEY_SET, set); drawSetup(); }], [tx.kgNone, !odd && k8 === 0, () => pickKg(0)]].map(([s, on, f]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: s }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.addEventListener('click', f); return b; }));
  $('kgHint').textContent = tool.felt ? tx.kgHint8 : tx.kgHint; $('kgHint').classList.remove('ask');
  $('cmVal').textContent = `${set.cm} cm`; $('cmHint').textContent = tool.felt ? tx.cmHint : tx.cmHint0;
}

// ---------- 지난 기록(이 기기에만) ----------
const logAll = () => { const a = load(KEY_LOG, []); return Array.isArray(a) ? a.map(e => (e && e.kind === 'coach' && e.eng === ENG8 ? { ...e, std: STD8 } : e)) : []; };   // 기준 이름을 바꾸기 전에 남긴 점수도 같은 기준이다
const sameCond = (a, b) => !a.kind && a.ex === b.ex && a.view === b.view && a.joint === b.joint && a.std === b.std && a.eng === b.eng && !!a.drum === !!b.drum;
// 모든 도구 화면의 기록: 중심화 %(회가 모자라면 센 횟수만). 되풀이가 없던 영상은 남기지 않는다
function logFree() {
  entry = null; vsText = ''; oneWas = null; if (isDemo) return;
  const S = view.C.sets[0], M = S.M, R = M.C, r = x => (fin(x) ? Math.round(x * 100) : null), c = M.cen ? M.cen.comp : { axis: {}, path: {}, rhythm: {} }, f = (x, d) => (fin(x) ? +x.toFixed(d) : null);
  const e = { at: Date.now(), ex: take.ex, kg: take.kg, cm: take.cm, view: M.view, joint: S.mode, pct: M.cen && !M.cen.guess ? M.cen.pct : null, est: M.cen && M.cen.guess ? M.cen.pct : null, n: S.reps.length, per: R.ok ? f(R.period, 2) : f(S.G.med.tempo * (M.alt ? 2 : 1), 2), rep: f(S.G.med.tempo, 2), top: f(S.peak, 2),
    axis: r(c.axis.s), path: r(c.path.s), rhythm: r(c.rhythm.s), alt: !!M.alt, drum: take.drum ? take.drum.n : 0, felt: feltNow(), marks: marksNow(), std: stdOf(take.ex), eng: engOf(take.ex), how: take.how };   // per = 한 바퀴(좌우를 번갈아 하면 좌우 한 번씩), rep = 한 회
  if (e.n > 1) {
    const a = logAll();
    if (e.pct != null) {   // 지난번 대비: 같은 조건(도구 · 방향 · 따라간 곳 · 기준 · 엔진 판)의 바로 앞 기록과만 견준다. NOISE 안쪽 차이는 「비슷함」
      const prev = a.slice().reverse().find(x => sameCond(x, e) && x.pct != null), d = prev ? e.pct - prev.pct : 0; vsText = !prev ? 'first' : Math.abs(d) < NOISE ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`;
    }
    else if (e.est != null) { const prev = a.slice().reverse().find(x => sameCond(x, e) && x.est != null), d = prev ? e.est - prev.est : 0; vsText = !prev ? 'first' : Math.abs(d) < 1.5 * NOISE ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`; }   // 어림끼리는 더 너그럽게 견준다
    a.push(e); store(KEY_LOG, a.slice(-200)); entry = e; tellFree(e);
  }
}
// 체감 무게(배): 지금의 가운데 값 · 가장 가벼웠던 회. 영상에서 잰 것만 남긴다
// 관절과 표준 항목: 나중에 훈련 목록과 이을 수 있게 잰 값과 기준을 함께 남긴다
function marksNow() { try { return view.C ? marksOf(view.C.sets, coachOpt()) : []; } catch (e) { dlog('marks', e); return []; } }
function feltNow() { const f = view.C && feltPlan(view.C.sets, coachOpt()); return f && f.kind === 'mine' ? { x: +f.now.toFixed(2), low: +f.low.x.toFixed(2) } : null; }
const tellFree = e => tell('result', { kind: 'centering', ...e });
function vsLine() {
  if (!vsText) return '';
  const [k, d] = vsText.split(':'), w = view.C && !view.C.free ? PAGE[lang].vs : tx.vs;
  return d ? w[k](d) : w[k];
}
// 코치 화면의 기록: 평균 점수. 같은 도구 · 같은 짜임(손 · 방향) · 같은 기준 · 같은 엔진 판의 바로 앞 기록과만 견준다
function logCoach() {
  entry = null; if (isDemo) return;
  const C = view.C, a = logAll(), top = view.heavy(), score = view.average();
  const e = { at: Date.now(), kind: 'coach', ex: take.ex, kg: take.kg, cm: take.cm, view: take.view, score, n: C.total, per: +view.tempo().toFixed(2), sets: C.sets.map(S => `${S.A.one ? 1 : 2}${S.A.alt ? 'a' : 'o'}`).join('+'), load: top ? +top.v.toFixed(3) : null, alt: C.sets.some(S => S.A.alt), drum: take.drum ? take.drum.n : 0, std: STD8, eng: ENG8, how: take.how, one: view.one(), miss: view.miss(), cen: view.cen ? view.cen.pct : null, rough: view.cen ? view.cen.guess : null };
  const last = a.slice().reverse().find(x => x.kind === 'coach' && x.miss && x.ex === e.ex && x.std === e.std && x.eng === e.eng), w = last && last.one; oneWas = w && last.miss[w] > 0 && e.miss[w] != null ? { q: w, a: last.miss[w], an: last.n, b: e.miss[w], bn: e.n } : null;
  const prev = a.slice().reverse().find(x => x.kind === 'coach' && x.ex === e.ex && x.sets === e.sets && !!x.drum === !!e.drum && x.std === e.std && x.eng === e.eng), d = prev ? score - prev.score : 0;
  vsText = !prev ? (a.some(x => x.kind === 'coach') ? 'first' : '') : Math.abs(d) < NOISE8 ? 'same' : d > 0 ? `up:${d}` : `down:${-d}`;
  a.push(e); store(KEY_LOG, a.slice(-200)); entry = e; tellCoach(e);
}
function logKg(k) { if (!entry) return; entry.kg = k; const a = logAll(), i = a.findIndex(x => x.at === entry.at); if (i >= 0) { a[i] = entry; store(KEY_LOG, a); } entry.kind ? tellCoach(entry) : tellFree(entry); }
// 다른 앱에 알리는 결과: 기록 + 점검마다 [통과, 절반, 0점] 스윙 수
function tellCoach(e) {
  const R = view.C.sets.flatMap(S => S.reps);
  tell('result', { ...e, marks: marksNow(), checks: Object.fromEntries(CHECKS.map(q => [q, [2, 1, 0].map(s => R.filter(r => r.c[q].s === s).length)])) });
}

// ---------- 1. 찍기 ----------
let cam = null, camFacing = 'user', peekTimer = 0, peekBusy = false, rec = null, camState = 'idle', camRun = 0;   // idle · count · rec · stop
const lum = Object.assign(document.createElement('canvas'), { width: 16, height: 28 });
function drawCamText() {
  for (const s of $('chk').children) s.textContent = tx.chk[s.dataset.k];
  $('recBtn').textContent = camState === 'idle' ? tx.recStart : camState === 'count' ? tx.cancel : tx.recStop;
  const one = oneQ && oneFor === set.ex + set.view && (oneFree ? wordsFor(lang).P : PAGE[lang]).fix[oneQ];
  $('camNote').textContent = drumN ? tx.drumNote(drumMine().alt) : one ? `${PAGE[lang].oneL('')}: ${one[0]}` : isCoach(set) ? tx.recNote8 : tx.recNote;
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
  const near = body && set.ex === 'mace' && torso > 0.288 * set.cm * (camV.videoWidth / camV.videoHeight) / 190;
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
    plan = drumPlan(drumN, drumMine().own);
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
  const least = 5;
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
  videoBlob = null; cardBlob = null; isDemo = false; entry = null; view.close(); dropShot(); file = f;
  if (!o.cam) take = { ex: set.ex, kg: kgNow(), cm: set.cm, view: set.view, how: 'file', drum: null };
  const M = LEN;
  if (srcUrl) URL.revokeObjectURL(srcUrl);
  srcUrl = URL.createObjectURL(f);
  show('work'); workUI('scan'); setBar(0); setMsg('opening');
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
    t1 = Math.min(D, o.t1 || t0 + M.max, t0 + M.max);
    want = t1 - t0;
    for (const r of [$('rs'), $('re')]) { r.max = D.toFixed(2); r.step = '0.1'; }
    $('rs').value = t0; $('re').value = t1;
    updateTrimInfo();
    try { await v.play(); v.pause(); } catch (e) { /* 소리 없는 영상이라 대개 된다. 안 되면 넘어간다 */ }
    if (stale(my)) return;
    await seekTo(v, t0);
    if (stale(my)) return;
    plain(true); $('go').disabled = false; warm().catch(() => {});   // 고르는 동안 AI를 미리 받아 둔다
    // 볼 만한 곳은 스스로 고른다. 90초가 넘는 영상만 구간을 묻는다
    if (o.auto || D <= M.max + 1) run(); else { workUI('trim'); setMsg(''); }
  };
  v.onerror = () => { if (!stale(my)) fail('errOpen'); };
  v.src = srcUrl;
  v.load();
}
// 올린 영상 한 장을 그대로 보인다(구간을 고를 때)
function plain(fresh) { if (fresh) { const z = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight)); cv.width = Math.round(v.videoWidth * z); cv.height = Math.round(v.videoHeight * z); ratio(); } cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); }
const fmtT = s => { const m = Math.floor(s / 60), r = s - m * 60; return `${m}:${r.toFixed(1).padStart(4, '0')}`; };
function updateTrimInfo() {
  if (!(t1 > t0)) return;
  $('trimInfo').textContent = `${fmtT(t0)} – ${fmtT(t1)} · ${tx.secFmt(nf(lang, t1 - t0, 1))}`;
  $('rangeMax').textContent = tx.rangeMax(LEN.max);
}
let pvBusy = false, pvWant = null;
async function preview(t) {
  pvWant = t;
  if (pvBusy) return;
  pvBusy = true;
  while (pvWant != null) { const x = pvWant; pvWant = null; await seekTo(v, x); if (!busy) plain(); }
  pvBusy = false;
}
// 시작을 옮기면 길이는 그대로 따라온다(영상 끝에 닿으면 줄어듦). 길이는 끝을 옮겨서 정한다
$('rs').addEventListener('input', () => {
  const D = v.duration;
  t0 = clamp(+$('rs').value, 0, Math.max(0, D - LEN.min));
  t1 = Math.min(D, t0 + want);
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t0);
});
$('re').addEventListener('input', () => {
  const D = v.duration, M = LEN;
  t1 = clamp(+$('re').value, Math.min(D, M.min), D);
  if (t1 - t0 > M.max) t0 = t1 - M.max;
  if (t1 - t0 < M.min) t0 = Math.max(0, t1 - M.min);
  want = t1 - t0;
  $('rs').value = t0; $('re').value = t1;
  updateTrimInfo(); preview(t1);
});

// ---------- 3. 움직임 읽기 ----------
// 분석마다 번호표를 받는다. 그만두기 · 새 영상 · 처음으로가 번호를 올리면, 앞선 분석은 다음 쉼표에서 손을 뗀다
let gen = 0, scanP = null;
const stale = my => my !== gen;
async function run() {
  if (busy === 'rendering') return;
  const my = ++gen;
  if (scanP) await scanP.catch(() => {});   // 방금 그만둔 분석이 영상에서 손을 떼기를 기다린다
  if (stale(my) || busy) return;
  v.onerror = () => { if (!stale(my) && busy === 'scanning') { gen++; fail('errOpen'); } };   // 읽는 사이 영상이 깨지면 기다리지 않고 알린다
  const p = scan(my); scanP = p;
  try { await p; } finally { if (scanP === p) scanP = null; }
}
async function scan(my) {
  busy = 'scanning';
  show('work'); workUI('scan'); setBar(0); setMsg('loadingAI'); waitSay(my); lock(); fontsReady(); $('readN').hidden = false; $('readN').textContent = '';
  try {
    const was = isCoach(take) ? await scanCoach(my) : null;   // 점수를 매기지 못한 까닭 { why, J }. 매겼거나 그만두었으면 '끝'
    if (was !== 'done' && !stale(my)) await scanFree(my, was);
  } catch (e) {
    if (e instanceof Stop || stale(my)) return;
    console.error(e); dlog('scan error', e);
    fail(...(e instanceof Slow || e.slow ? ['errSlow'] : whyNot(e)));
  } finally {
    if (busy === 'scanning') { busy = ''; if (screen !== 'cam') unlock(); }
  }
}
// 진행 막대와 남은 시간(5초 단위). 단계(name)가 바뀌면 그때부터 다시 어림한다
function meter(my, turn) {
  let part = '', from = 0, u0 = 0;
  return (u, name) => {
    if (stale(my)) return; if (name !== part) { part = name; if (turn) turn(); from = performance.now(); u0 = u; }
    const done = (u - u0) / (1 - u0), left = done > 0.08 ? (performance.now() - from) / 1000 * (1 - done) / done : 0;
    setBar(u); setMsg({ scan: 'looking', find: 'finding' }[name] || 'measuring', Math.round(u * 100), left > 4 ? 5 * Math.ceil(left / 5) : 0);
  };
}
const counted = n => { $('readN').textContent = n ? tx.joints(new Intl.NumberFormat(lang).format(n)) : ''; };

// ---------- 3-1. 뒤에서 세워 두고 찍은 메이스벨: 스윙마다 여덟 가지를 힘의집 코치의 기준으로 ----------
async function scanCoach(my) {
  const a0 = t0, a1 = t1, tk = take, stopped = () => stale(my);
  const shake = await sway(v, a0, a1, { stopped }); dlog('sway', +shake.toFixed(2)); if (shake > SHAKE) return { why: 'shaky', J: null };   // 이 길은 배경이 서 있어야 읽는다
  const w = watcher(cv, v.videoWidth, v.videoHeight); ratio(); let part = '';
  const say = meter(my, () => w.cut()), got = await read(v, a0, a1, {
    H: tk.cm / 100, view: tk.view, sure: !!tk.sure, max: set.read || 0, log: dlog, stopped, say: (u, name) => { part = name; say(u, name); },
    onFrame: (img, p) => { if (stale(my)) return; w.draw(img, p, part !== 'scan'); counted(w.read); },
  });
  if (stale(my)) return 'done';
  if (DEV) window.__dev.raw = () => [...got.sets, ...got.rest].map(s => s.J).filter(Boolean);   // 새 시험 자료를 뜰 때(거절된 영상도)
  if (got.why) return { why: got.why, J: kept(got) };
  if (set.read !== got.max) { set.read = got.max; store(KEY_SET, set); }
  const data = { video: { w: v.videoWidth, h: v.videoHeight }, sets: got.sets.map(o => ({ id: o.id, src: o.t0, A: o.A, dark: o.dark, Q: deep(o) })), whole: a1 - a0, read: got.read };
  setBar(1); setMsg('foundN', data.sets.reduce((n, o) => n + (o.A.hearts || []).filter(h => h.whole && h.clean).length, 0)); $('readN').textContent = tx.shooting; await takeShot(data, () => !stale(my)); if (stale(my)) return 'done';
  if (!await openView(my, data)) return 'done';
  drumCoach(); logCoach(); drawCoach(); if (devOpts && devOpts.save) devSave();
  return 'done';
}
// 결과 화면을 연다. 그 사이 다른 일을 시작했으면 닫는다
async function openView(my, data) {
  stamp = stampNow(); videoBlob = null; vsText = ''; drumPass = false; busy = ''; show('coach');
  if (!await view.open(data, coachOpt())) { fail(data.free ? 'errNobody' : 'errCut'); return false; }
  if (stale(my)) { view.close(); return false; }
  unlock(); tried(); return true;
}
// 점수를 매기지 못한 영상에서 이미 읽은 관절: 몸이 내내 보인 가장 긴 토막. 앞모습이면 좌우 이름을 앞모습에 맞게 돌려놓는다
function kept(got) {
  const J = [...got.sets, ...got.rest].map(s => s.J).filter(J => J && J.raw.length > 4 * J.fps && J.raw.filter(Boolean).length > 0.85 * J.raw.length).sort((a, b) => b.raw.length - a.raw.length)[0]; if (!J) return null;
  return got.why === 'front' ? { ...J, view: 'front', raw: J.raw.map(p => p && swapSides(p)), wld: J.wld.map(p => p && swapSides(p)) } : { ...J, view: 'back' };
}

// ---------- 3-2. 나머지 모두: 가장 크게 움직이는 사람을 찾아 → 그 사람만 따라가며 → 회마다 같은지 ----------
async function scanFree(my, was) {
  const a0 = t0, a1 = t1, tk = take, tool = tk.ex === 'mace', stopped = () => stale(my), side = tk.view === 'back' ? 'back' : 'front', say = meter(my); let J = was && was.J, F = null;
  if (DEV && devOpts && devOpts.j && !J) { J = await (await fetch(devOpts.j)).json(); J = J.J || J; if (J.cam) J.cam = new Cam(J.cam.vw, J.cam.vh, J.cam.box, J.cam); if (stale(my)) return; }   // 시험: 저장해 둔 읽기로 결과 화면만 다시 본다
  if (!J) {
    const eye = crowd(cv, v.videoWidth, v.videoHeight); ratio();
    F = await hunt(v, a0, a1, { log: dlog, stopped, say: u => say(0.35 * u, 'find'), onFrame: (img, L) => { if (stale(my)) return; eye.draw(img, L); counted(eye.read); } }); if (stale(my)) return;
    if (!F.who) return fail('errNobody'); if (F.who.val < 0.25) return fail('errFar');   // 잠깐씩만 보인 사람은 재지 않는다. 엉뚱한 사람을 재는 것보다 낫다
    // 기기가 느리면 성기게 보지 않고 토막을 줄인다. 1초 30장보다 성기면 가장 빠른 순간이 느리게 나온다. 길이는 셋 중 하나이고 기억해 둔다: 같은 영상을 다시 읽으면 같은 토막을 잰다
    const way = tool ? 'tool' : SLOW.includes(tk.ex) ? 'slow' : 'hand', was1 = (set.len || {})[way], len = (devOpts && devOpts.win) || reach(1.7 * F.ms, was1, ...WIN[way]), [a, b] = span(F.who, len); if (b - a < 2.5) return fail('errFar'); if (was1 !== len && !(devOpts && devOpts.win)) { set.len = { ...set.len, [way]: len }; store(KEY_SET, set); }
    let w = null, pic = null; J = await trace(v, F, a, b, { fps: 30, tool, view: side, sure: !!tk.sure, log: dlog, stopped, say: u => say(0.35 + 0.63 * u, 'read'), onFrame: (img, p, cam, k) => {
      if (stale(my)) return; if (!w) { const z = Math.min(1, 1080 / Math.max(cam.w, cam.h)); pic = Object.assign(document.createElement('canvas'), { width: Math.round(cam.w * z), height: Math.round(cam.h * z) }); w = watcher(cv, cam.w, cam.h); ratio(); }
      cam.draw(pic.getContext('2d'), img, cam.at(k), pic.width, pic.height); w.draw(pic, p, true); counted(eye.read + w.read);
    } }); if (stale(my)) return;
    if (!J) return fail('errFar');
  }
  if (DEV) window.__dev.raw = () => [J];
  const M = movement(J, { ex: tk.ex, view: J.view || side, H: tk.cm / 100, stage: tk.drum ? { rep: tk.drum.rep, m0: tk.drum.m0 } : null }); if (M.empty) return fail(M.empty === 'arms' ? 'errArms' : 'errNobody');
  dlog('move', { reps: M.reps.length, good: M.good.length, main: M.main, view: M.view, pct: M.C.pct, why: M.C.reason, need: M.need, fix: M.fix && M.fix.q });
  let still = null; if (M.fix) try { await shown(); await seekTo(v, J.t0 + (M.fix.k + 0.5) / J.fps); still = freeze(J.cam, M.fix.k); } catch (e) { dlog('fix', e); } if (stale(my)) return;
  const opt = { ex: tk.ex, kg: tk.kg, cm: tk.cm, tl: lenOf(tk.ex, set.tl), arm: set.arm || 0 }, snaps = await snapAll([{ M, reps: M.reps }], opt, async (_, k) => { await seekTo(v, J.t0 + (k + 0.5) / J.fps); return freeze(J.cam, k); }, () => !stale(my)); if (stale(my)) return;
  setBar(1); dropShot();
  const data = { free: true, snaps, video: J.cam ? { w: J.cam.w, h: J.cam.h } : { w: v.videoWidth, h: v.videoHeight }, sets: [{ id: 1, src: J.t0, M, cam: J.cam || null, dark: J.dark }], part: a1 - a0 - (J.t1 - J.t0) > 3 ? [J.t0, J.t1] : null, crowd: !!(F && F.who.crowd), was: was ? was.why : '', fallback: tool, still };
  if (!await openView(my, data)) return;
  drumFree(); logFree(); drawCoach(); if (devOpts && devOpts.save) devSave();
}
// 뜻을 말할 때 보일 장들(가장 무거웠던 회 · 가장 가벼웠던 회 · 관절마다 끝까지 간 순간)을 미리 떠 둔다. 못 뜨면 그 그림만 없다
async function snapAll(sets, opt, at, alive) {
  const L = []; try { for (const [set, k] of moments(sets, opt)) { await shown(); const cv = await at(set, k); if (!alive()) return []; L.push({ set, k, cv }); } } catch (e) { dlog('snap', e); } return L;
}
// 지금 영상에 떠 있는 장을 사진 한 장으로 뜬다(잘라 본 영상이면 잘라 낸 자리만)
function freeze(cam, k) {
  const W = cam ? cam.w : v.videoWidth, H = cam ? cam.h : v.videoHeight, z = Math.min(1, 1200 / Math.max(W, H)), c = Object.assign(document.createElement('canvas'), { width: Math.round(W * z), height: Math.round(H * z) }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; if (cam) cam.draw(g, v, cam.at(k), c.width, c.height); else g.drawImage(v, 0, 0, c.width, c.height); return c;
}
// 앞뒤까지 되살리기(돌려 보기 · 여는 장면). 못 하면 없는 대로 간다
const deep = o => { try { return solid(o.A, depths(o.A, o.J && o.J.wld, { tall: v.videoHeight > v.videoWidth, H: (take.cm || set.cm) / 100 })); } catch (e) { dlog('depth', e); return null; } };
const coachOpt = () => {
  const P = PAGE[lang], D = view.D, free = !!(D && D.free), n = take.drum ? take.drum.n : 0;
  return { lang, ex: take.ex, kg: take.kg, cm: take.cm || set.cm, tl: lenOf(take.ex, set.tl), arm: set.arm || 0, tipOff: !!set.seen, demo: isDemo, vs: isDemo ? '' : vsLine(), was: isDemo || !oneWas ? '' : P.was(FILM[lang].check[oneWas.q], oneWas.a, oneWas.an, oneWas.b, oneWas.bn),
    drum: !n || isDemo ? '' : free ? (drumPass ? tx.drumClear(n) + (n < 4 ? ` ${tx.drumOpen(n + 1)}` : '') : drumWhy(D.sets[0].M)) : drumPass ? P.drumOk(n) : P.drumNo, part: D && !D.demo && !free && D.whole - D.read > 3 ? P.part(Math.round(D.whole), Math.round(D.read)) : '' };
};
const tried = () => { if (!set.tried) { set.tried = 1; store(KEY_SET, set); } };
function drawCoach() {
  const P = PAGE[lang];
  $('ckDemo').hidden = !isDemo; $('ckDemo').textContent = tx.demoKg(take.kg || 8); $('ckSend').hidden = !isDemo || !!EMBED; $('ckSend').lastElementChild.textContent = tx.sendAppSub; $('ckSave').textContent = P.saveL; $('ckAgain').textContent = isDemo ? tx.goCam : mode === 'cam' ? P.again : P.other;
  $('ckSave').parentElement.hidden = false; $('ckSave').hidden = isDemo; $('ckAgain').classList.toggle('primary', isDemo);
  $('ckDrum').textContent = P.drum; $('ckDrum').hidden = isDemo; $('ckHome').textContent = P.home;
  drawShot().catch(e => dlog('shot', e)); if (view.C) view.set(coachOpt());
}
// 북소리 통과: 평균 70점(중심화 70%) 이상이고 내 박자가 북소리에서 4% 넘게 벗어나지 않았을 때
function drumDone(ok) { drumPass = ok; if (ok) { const p = load(KEY_DRUM, {}); p[take.ex] = Math.max(+p[take.ex] || 0, take.drum.n); store(KEY_DRUM, p); } }
function drumCoach() { if (take.drum) drumDone(view.average() >= 70 && Math.abs(view.tempo() / take.drum.rep - 1) <= 0.04); }
const drumWhy = M => (M.C.pct != null ? tx.drumFail : M.quiet ? '' : (M.cen ? M.cen.run : M.good.length) < M.need ? tx.drumFew(M.need) : tx.drumHid);   // 통과하지 못한 까닭: 점수 · 박자 / 회가 모자람 / 몸이 가려짐
function drumFree() { const C = view.C.sets[0].M.C; if (take.drum) drumDone(!!C.stage && C.pct >= 70 && Math.abs(C.stage.drift) <= 4); }
// 저장용 화면(1080×1920). 보는 화면과 같은 그림을 인스타 안전 영역에 맞춰 다시 그린다
const FILM8 = { W: 1080, top: 240, tall: 1920, mx: 110, foot: 360 };
const coachFilm = (img, fin = false) => view.make({ lang, kg: take.kg, cm: take.cm || set.cm, ...FILM8, open: true, fin }, img);
// 연속 사진: 결과를 열기 전, 영상 요소가 놀고 있을 때 한 번 만든다. 못 만들면(카메라가 움직임 · 온전한 스윙 없음) 조용히 없는 대로 간다
async function takeShot(data, alive) {
  dropShot(); if (devOpts && devOpts.noshot) return; let best = null; const go = async (S, k) => { for (let i = 0; i < 3; i++) { await shown(); await seekTo(v, S.src + (k + 0.5) / S.A.F); if (!v.seeking && !document.hidden) return; } throw new Error('seek'); };
  try { const C = makeCoach(data.video, data.sets, () => v, { lang, kg: take.kg, cm: take.cm || set.cm }), fix = C.empty ? null : toFix(C.sets).pick[0]; best = C.empty ? null : pickSwing(C);
    if (fix) try { const p = fixPlan(fix, data.video); await go(p.S, p.k); if (!alive()) return; data.fix = { key: p.key, still: grab(p, v) }; } catch (e) { dlog('fix', e); }
    if (!C.empty && !isDemo) data.snaps = await snapAll(C.sets, { ex: 'mace', kg: take.kg, cm: take.cm || set.cm }, async (i, k) => { await go(C.sets[i], k); return freeze(null, k); }, alive); if (!alive()) return;
    if (best) shot = await cutout(data.video, v, best, { seek: go, alive }); } catch (e) { dlog('shot', e); shot = null; }
}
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
  const P = PAGE[lang], key = `${lang}|${take && take.kg}`, b = $('ckShot'); b.hidden = !shotBlob; b.querySelector('b').textContent = P.shotH; b.querySelector('small').textContent = P.shotS;
  if (!shot || !view.C || key === shotKey) return; shotKey = key; await fontsReady(); if (!shot || key !== shotKey) return;
  const c = poster(shot, view.C.feltT, { lang, kg: take.kg }), blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); c.width = c.height = 1; if (!blob || !shot || key !== shotKey) return;
  shotBlob = blob; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = URL.createObjectURL(blob); $('shotImg').src = shotUrl; b.hidden = false; if (!$('sheet').hidden) drawSheet();
}
async function coachPic() {
  const top = view.heavy(); cardBlob = null;
  await view.pause(); await view.move(view.T > view.C.t0 + 0.05 ? view.T : top ? top.t : 0);   // 영상을 만들다 온 뒤에도 몸과 숫자가 같은 순간이게 늘 옮긴 뒤에 그린다
  const C = coachFilm(() => v, true), c = Object.assign(document.createElement('canvas'), { width: C.W, height: C.H });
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
  let at = null; const need = async (S, k) => { const q = S.src + (k + 0.5) / S.A.F; while (at !== q && !aborted) { await shown(); await seekTo(v, q); if (!document.hidden && !v.seeking) at = q; } };   // 화면을 끄거나 다른 앱에 갔다 왔을 때, 기기가 느려 아직 옮기는 중일 때는 그 장을 다시 찾는다(옛 장이 담기지 않게)
  try {
    const sound = song ? await cutSong(song, dur) : await renderBeats(plan ? plan.beats : fullBeats(C), dur);
    return await makeFilm(cv, cfg, { dur, sound, alive, tick, draw: async t => {
      if (scene && t < 0.02) scene.still(x);   // 첫 장은 다 만든 사진: 인스타는 첫 장을 표지로 쓰고, 끝 장면이 같은 사진이라 되풀이해 틀 때 이어진다
      else if (t < C.t0 - 1e-6) { await need(O.S, O.k2 !== O.k1 && t > 2.9 ? O.k2 : Math.round(C.where(Math.min(t, O.drop)).k)); C.draw(x, t); }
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

// ---------- 지난 기록 화면 ----------
let logTab = '', clearArmed = false;
const condKey = e => `${e.ex}|${e.view}|${e.kind || ''}`;
function drawLog() {
  const all = logAll(), keys = [...new Set(all.map(condKey))];
  if (!keys.includes(logTab)) logTab = all.length ? condKey(all[all.length - 1]) : '';
  $('logTabs').replaceChildren(...keys.map(k => {
    const [ex, side, kind] = k.split('|'), b = Object.assign(document.createElement('button'), { type: 'button', textContent: `${tx.exN[ex] || tx.exN.free} · ${kind ? tx.scoreTab : wordsFor(lang).view[side] || side}` });
    b.setAttribute('aria-pressed', String(k === logTab));
    b.addEventListener('click', () => { logTab = k; drawLog(); });
    return b;
  }));
  const rows = all.filter(e => condKey(e) === logTab), end = rows[rows.length - 1], line = rows.filter(e => e.std === end.std && e.eng === end.eng && (e.kind || (e.pct == null) === (end.pct == null))), c = $('logCv');   // 기준이나 엔진 판이 다른 점수, 어림한 값과 어림이 아닌 값은 한 선에 잇지 않는다(목록에는 모두 있다)
  c.hidden = line.length < 2;
  if (line.length >= 2) logPlot(c.getContext('2d'), c.width, c.height, line.slice(-12).map(e => ({ pct: e.kind ? e.score : e.pct ?? e.est })), end.kind ? 0 : 80);
  const fmt = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  $('logRows').replaceChildren(...(rows.length ? rows.slice().reverse().map(e => {
    const row = document.createElement('div');
    row.className = 'log-row';
    const what = e.kind ? [`${tx.exN[e.ex]}${e.kg ? ` ${e.kg}kg` : ''}`, tx.swings(e.n), e.load ? `${PAGE[lang].heavy} ${e.kg ? `${Math.round(e.load * e.kg)}kg` : `${nf(lang, e.load, 1)}×`}` : '', e.cen != null ? tx.cenP(e.cen, e.rough) : '', e.drum ? tx.stepN(e.drum) : ''].filter(Boolean).join(' · ') : `${tx.cardLine(e.ex, e.kg, e.n)}${e.rep || e.per ? ` · ${tx.secFmt(nf(lang, e.rep || e.per, 1))}` : ''}${e.drum ? ` · ${tx.stepN(e.drum)}` : ''}`, val = e.kind ? e.score : e.pct ?? e.est;
    row.append(Object.assign(document.createElement('span'), { className: 'when', textContent: fmt.format(new Date(e.at)) }),
      Object.assign(document.createElement('span'), { className: `pct${val == null ? ' none' : !e.kind && val >= 80 ? ' ice' : ''}`, textContent: val == null ? tx.practice : e.kind ? tx.points(val) : e.pct == null ? tx.roughP(val) : `${val}%` }),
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
// 내 박자 = 같은 도구로 북소리 없이 찍은 가장 최근 기록의 한 바퀴 시간(own). alt = 좌우를 번갈아 했나: 그러면 한 바퀴가 좌우 한 번씩, 곧 두 회다
function drumMine() {
  const e = logAll().slice().reverse().find(x => x.ex === set.ex && !x.drum && x.n >= 4 && x.per > 0);
  return e ? { own: e.per, alt: e.alt != null ? !!e.alt : e.kind ? /a/.test(e.sets || '') : e.per > 1.6 * e.rep } : { own: 0, alt: false };
}
function stopDrum() {
  clearTimeout(listenTo); listenTo = 0;
  if (drumOut) { try { drumOut.disconnect(); } catch (e) { /* 이미 끊김 */ } }
  drumOut = null;
  if (screen === 'drum') $('drumListen').textContent = tx.listen;
}
function drawDrum() {
  const { own, alt } = drumMine(), max = drumMax();
  $('drumLead').textContent = own ? tx.drumLead(nf(lang, own, 1), alt) : tx.drumNeed; $('drumNote').textContent = tx.drumNote(alt);
  drumSel = clamp(drumSel, 1, Math.min(4, max + 1));
  $('stepList').replaceChildren(...[1, 2, 3, 4].map(n => {
    const b = Object.assign(document.createElement('button'), { type: 'button' }), open = n <= max + 1 && own > 0;
    const rep = own ? own / (1 + STEP_UP * (n - 1)) : 0;
    b.append(Object.assign(document.createElement('b'), { textContent: tx.stepN(n) }),
      Object.assign(document.createElement('span'), { textContent: own ? tx.stepSub(Math.round(100 * (1 + STEP_UP * (n - 1))), nf(lang, (alt ? 120 : 60) / rep, 0)) : '' }),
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
  const ac = ensureAudio(), { own } = drumMine();
  if (!ac || !own) return;
  const sch = schedule(ac, ac.destination, { ...drumPlan(drumSel, own), bars: 4 }, ac.currentTime + 0.1, { count: false });
  drumOut = sch.out;
  listenTo = setTimeout(stopDrum, (sch.end - ac.currentTime) * 1000 + 300);
  $('drumListen').textContent = tx.listenStop;
});
// ---------- 4. 저장: 사진 · 분석 영상 · 숫자 표 ----------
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
async function finishRender(rc, src, stopped, failed, chunks, made, kind) {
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
    show('coach');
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
  if (back) { show('coach'); openSheet(); $('sheetMsg').textContent = /webm/.test(type) ? tx.webmNote : ''; }
  if (devOpts && devOpts.save) devSave();
}
async function render(kind = 'short') {
  if (busy || !view.C) return; if (!view.C.open) kind = 'full';   // 여는 장면이 없는 화면(모든 도구)은 잰 토막을 통째로 담는다
  const T = view.T; await view.pause();
  busy = 'rendering'; aborted = false; hiddenStop = false;
  show('work'); workUI('render'); setBar(0); setMsg('rendering'); lock();
  const chunks = [], hold = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
  let rc = null, src = null, snd = null, failed = null, stopped = null, broke = null, made = null;
  try {
    const C = coachFilm(() => (hold.on ? hold : v)), x = cv.getContext('2d'), S0 = C.sets[0]; cv.width = C.W; cv.height = C.H; ratio();
    const plan = kind === 'short' ? reelPlan(C, shot) : null, total = plan ? plan.dur : C.dur + TAIL;
    // 북소리에 맞춰 찍은 한 세트면 곡을 실제로 나온 자리에 다시 얹는다
    let song = null, mus = null;
    if (!plan && take.drum && C.sets.length === 1) {
      const from = S0.src + S0.k0 / S0.A.F, ms = take.drum.m0, pl = drumPlan(take.drum.n, take.drum.rep * (1 + STEP_UP * (take.drum.n - 1)));
      const lead = from - ms - C.t0, pos = lead + pl.bar * Math.max(0, Math.ceil(-lead / pl.bar));   // 저장한 영상의 0초가 곡의 몇 초인가. 여는 장면만큼 앞당기되 마디가 맞게 민다
      try { const buf = await renderMusic({ ...pl, bars: Math.max(1, Math.ceil((pos + C.dur + TAIL) / pl.bar)) }, pos + C.dur + TAIL + 1); if (buf) song = { buf, pos }; } catch (e) { dlog('music error', e); }
    }
    if (!(devOpts && devOpts.rec)) { try { made = await coachFilmed(C, x, plan, t => setBar(t / total), song); } catch (e) { dlog('film', e); console.warn(e); made = null; } if (aborted) throw new Stop(); }   // 안 되면 아래에서 화면을 녹화한다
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
  await finishRender(rc, src, stopped, broke || failed, chunks, made, kind);
  if (screen === 'coach') view.move(T);
}
function openSheet(which) {
  if (!view.C) return; pic = which === 'shot' ? 'shot' : videoBlob ? 'film' : shotBlob ? 'shot' : 'now';
  cardBlob = null; coachPic().catch(e => dlog('pic', e)); $('sheet').hidden = false; $('sheetMsg').textContent = ''; drawSheet();
}
// 저장 창: 그림을 골라 가며 본다(분석 영상 · 연속 사진 · 이 장면)
function drawSheet() {
  const has = !!videoBlob, film = pic === 'film', P = PAGE[lang], tabs = [['film', has], ['shot', !!shotBlob], ['now', true]].filter(o => o[1]);
  $('picTabs').hidden = tabs.length < 2; $('picTabs').replaceChildren(...tabs.map(([id]) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: P.pics[id] }); b.setAttribute('aria-pressed', String(id === pic)); b.addEventListener('click', () => { pic = id; $('sheetMsg').textContent = ''; drawSheet(); }); return b; }));
  { const u = pic === 'shot' ? shotUrl : cardUrl; if (u && $('cardImg').getAttribute('src') !== u) $('cardImg').src = u; $('cardImg').style.visibility = pic === 'now' && !cardBlob ? 'hidden' : ''; $('cardImg').alt = P.pics[film ? 'now' : pic]; }
  $('cardImg').hidden = film; out.hidden = !film; $('makeVideo').hidden = has || isDemo; $('saveCsv').hidden = isDemo; $('sendApp').hidden = !!EMBED; $('sendApp').lastElementChild.textContent = tx.sendAppSub; $('saveVideo').hidden = !film;
  // 영상은 두 가지다: 자랑하기 좋은 짧은 것, 잰 것을 전부 담은 것
  const q = !isDemo && reelPlan(view.C, shot), secs = [q ? Math.round(q.dur) : 0, Math.round(view.C.dur + TAIL)], other = has && filmKind === 'full' ? 'short' : 'full', [m1, m2] = $('makeVideo').children;
  m1.textContent = q ? P.mk(secs[0]) : tx.saveVideo; m2.textContent = q ? P.mkS : tx.saveVideoSub; $('makeFull').dataset.k = other; $('makeFull').textContent = other === 'full' ? P.mkAll(secs[1]) : P.mk(secs[0]); $('makeFull').hidden = !q || (other === 'full' && secs[1] - secs[0] < 4);
  $('saveCardT').textContent = P.picGo; $('saveCardS').textContent = pic === 'shot' ? P.shotS : tx.savePicSub;
  $('saveCard').hidden = film; $('saveCard').disabled = pic === 'now' && !cardBlob; $('saveCard').classList.toggle('primary', !film);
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
$('saveCard').addEventListener('click', () => (pic === 'shot' ? save(shotBlob, `ai-motion-swing-${stamp}.jpg`) : save(cardBlob, `ai-motion-${stamp}.jpg`)));
$('ckShot').addEventListener('click', () => openSheet('shot'));
$('saveVideo').addEventListener('click', () => save(videoBlob, `ai-motion-${stamp}.${ext(videoBlob && videoBlob.type)}`));
$('saveCsv').addEventListener('click', () => { if (view.C) save(new Blob(['\ufeff' + (view.C.free ? freeCSV(view.C.sets[0]) : coachCSV(view.C.sets, take.kg))], { type: 'text/csv' }), `ai-motion-${stamp}.csv`); });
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

// ---------- 예시 결과(힘의집 코치의 실제 영상을 같은 계산으로 잰 값. 영상은 싣지 않는다) ----------
async function openDemo() {
  const my = ++gen, was = screen, b = $('goDemo'); b.textContent = tx.goDemo;
  try {
    const r = await fetch(new URL('../demo/mace.json?v=16', import.meta.url)); if (!r.ok) throw new Error('demo ' + r.status); const d = await r.json();
    if (stale(my) || busy || screen !== was) return;
    entry = null; take = { ex: 'mace', kg: 8, cm: d.cm, view: 'back', drum: null, how: 'demo' }; isDemo = true; vsText = ''; videoBlob = null; stamp = stampNow();
    show('coach');
    dropShot(); if (!await view.open({ demo: true, blank: true, video: d.video, sets: d.sets.map(unpackSet) }, coachOpt()) || stale(my)) return view.close();
    tried(); drawCoach();
  } catch (e) { dlog('demo', e); if (stale(my)) return; if (screen !== was) { view.close(); show('home'); } b.textContent = tx.demoFail; }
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
$('setupNext').addEventListener('click', () => { if (TOOLS[set.ex].felt && set.kg[set.ex] == null) { $('kgHint').textContent = tx.kgPick; $('kgHint').classList.add('ask'); $('kgField').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); return; } ensureAudio(); if (mode === 'cam') openCam(); else fileIn.click(); });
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
$('logBack').addEventListener('click', () => show('home'));
$('drumBack').addEventListener('click', () => { stopDrum(); show(view.C ? 'coach' : 'home'); });
$('drumStart').addEventListener('click', () => { ensureAudio(); stopDrum(); drumN = drumSel; mode = 'cam'; openCam(); });
for (const b of document.querySelectorAll('.lang button')) b.addEventListener('click', () => {
  if (busy || !LANGS.includes(b.dataset.l) || b.dataset.l === lang) return;
  lang = b.dataset.l; tx = texts(lang); applyText();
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
  if (!view.C) return post(`report-${id}.json`, JSON.stringify({ screen, msg: $('msg').textContent, take, log: devLog }, null, 1));
  const C = view.C, sum = C.sets.map(S => (C.free ? { src: S.src, dur: +(S.t1 - S.t0).toFixed(2), view: S.M.view, mode: S.mode, pct: S.pct, peak: +S.peak.toFixed(2), fix: S.M.fix && S.M.fix.q, reps: S.reps.map(r => ({ full: r.full, v: Object.fromEntries(Object.entries(r.v).map(([q, x]) => [q, fin(x) ? +x.toFixed(2) : null])) })) }
    : { id: S.id, src: S.src, dur: +(S.t1 - S.t0).toFixed(2), one: S.A.one, alt: S.A.alt, avg: S.G.avg, scores: S.reps.map(r => r.score), checks: S.reps.map(r => Object.fromEntries(Object.entries(r.c).map(([q, c]) => [q, [Number.isFinite(c.v) ? +c.v.toFixed(2) : null, c.s]]))) }));
  if (!devOpts.nopic) { await coachPic(); await post(`card-${id}.jpg`, cardBlob); }
  await post(`report-${id}.json`, JSON.stringify({ ua: navigator.userAgent, screen, take, avg: C.free ? null : view.average(), heavy: view.heavy(), dur: C.dur, VH: C.VH, sets: sum, log: devLog }, null, 1));
  if (devOpts.video) render();
}
if (DEV) {
  const q = new URLSearchParams(location.search), src = q.get('src');
  devOpts = { t0: +q.get('t0') || 0, t1: +q.get('t1') || 0, auto: q.get('auto') === '1', save: q.get('save') === '1', video: q.get('video') === '1', count: +q.get('count') || 0, take: +q.get('take') || 0, nopic: q.get('nopic') === '1', rec: q.get('rec') === '1', noshot: q.get('noshot') === '1', win: +q.get('win') || 0, j: q.get('j') || '' };
  if (+q.get('cm') && !EMBED) set.cm = +q.get('cm');
  if (EXS.includes(q.get('ex'))) set.ex = q.get('ex');
  if (q.has('kg') && !EMBED) set.kg = { ...set.kg, [set.ex]: +q.get('kg') };
  if (q.has('view')) set.view = q.get('view') === 'front' ? 'front' : 'back';
  window.__dev = { view, hero: stageHero, take: () => take,
    // 읽어 둔 값으로 결과 화면만 연다(시험용)
    coach: async (blob, sets, o = {}) => { gen++; isDemo = false; take = { ex: 'mace', kg: o.kg || 0, cm: o.cm || 170, view: 'back', how: 'file', drum: o.drum || null }; mode = 'file'; v.src = srcUrl = URL.createObjectURL(blob); await new Promise(r => { v.onloadeddata = r; v.load(); }); stamp = stampNow(); const D = { video: { w: v.videoWidth, h: v.videoHeight }, sets, whole: o.whole || 0, read: o.read || 0 }; await takeShot(D, () => true); show('coach'); const good = await view.open(D, coachOpt()); if (good) { logCoach(); drawCoach(); } return good; }, use: (f, o) => useFile(f, o), home: () => goHome(), screen: () => screen, busy: () => busy, video: () => videoBlob, card: () => cardBlob, show, log: () => devLog, openSheet };
  if (q.get('demo') === '1') openDemo().then(() => { if (SCREENS.includes(q.get('screen'))) show(q.get('screen')); });
  else if (src && /^[\w./-]+$/.test(src)) fetch(src).then(r => r.blob()).then(b => useFile(new File([b], src.split('/').pop(), { type: b.type || 'video/mp4' }), devOpts));
  else if (SCREENS.includes(q.get('screen'))) { if (q.get('screen') === 'cam') openCam(); else show(q.get('screen')); }
}
