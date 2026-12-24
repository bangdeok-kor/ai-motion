// coachview.js — 코치 화면의 단추 · 시간 막대 · 멈춘 순간의 무게 · 리포트. 그림은 coach.js, 재생은 player.js, 글은 words.js가 맡는다.
import { makeCoach, PANEL } from './coach.js?v=14';
import { makePlayer, calm } from './player.js?v=14';
import { CHECKS, handAt, isLow, toFix, worstOf } from './grade.js?v=14';
import { fixPlan, paint } from './fixpic.js?v=14';
import { PAGE } from './words.js?v=14';
import { makeFree } from './free.js?v=14';
import { freePage } from './freeview.js?v=14';
import { h, svg } from './dom.js?v=14';
import { arcx, arcCard, lowName } from './arcx.js?v=14';
import { ofSwings } from './center.js?v=14';
import { makeKit, feltPart, jointPart, sources, live, ATHLETE } from './learn.js?v=14';
import { GROUPS } from './tools.js?v=14';

const $ = id => document.getElementById(id), n0 = v => String(Math.round(v)), n1 = v => v.toFixed(1), n2 = v => v.toFixed(2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; };
const TONE = ['r', 'a', 'g'];
let fonts = null;   // 캔버스 글자는 글꼴이 다 온 뒤에 그려야 한다
export const fontsReady = () => (fonts = fonts || Promise.race([Promise.all(['600 20px "AIM KR"', '700 20px "AIM KR"', '800 20px "AIM KR"', '500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"'].map(f => document.fonts.load(f, '가A1'))), new Promise(r => setTimeout(r, 5000))]).catch(() => {}));

// on: { kg(방향) 무게 단추, tool(len · arm, 방향) 도구 길이 · 팔 길이, drum() 북소리로, seen() 처음 멈췄을 때, again(점검) 이것만 고쳐서 다시 찍기, sure() 뒤에서 찍은 영상이 맞다 }
export function coachView(v, on = {}) {
  const film = $('film'), turnBtn = $('ckTurn'), sides = $('ckSides'), cv = $('filmCv'), line = $('ckLine'), lc = $('ckCv'), play = $('ckPlay'), report = $('report');
  let D = null, C = null, P = PAGE.ko, lang = 'ko', o = {}, dim = null, lit = null, hi = null, slow = false, met = false, tipped = {}, tipKey = '', tipAt = 0, width = 0;
  const pl = makePlayer(v, cv, { state, time });
  const lead = () => { const L = C.sets.filter(S => S.G.med.tempo > 0); return (L.length ? L : C.sets).reduce((a, S) => (S.reps.length > a.reps.length ? S : a)); };   // 박자를 대표하는 세트: 박자를 잰 세트 가운데 스윙이 가장 많은 것
  const name = S => P.setName(S.A.one, S.A.alt), many = () => C.sets.length > 1, atK = (S, k) => C.timeOf(S, k);
  const say = x => { const t = C.feltSay(x).replace(/^0[.,]0(?!\d)/, '0'); return /^0(?![.,])/.test(t) ? P.near0(t) : P.about(t); };
  // 화면에 다 들어오는 만큼만 영상 쪽을 키운다(아래 단추 줄 몫은 남긴다)
  // 작은 화면에서는 머리글을 위로 밀어 올리고(open) 그 자리까지 쓴다. 단추 줄이 발밑 자를 가리지 않게 하는 셈이다
  let top0 = 0; const fit = top => (innerHeight - top - (film.parentElement.nextElementSibling.offsetHeight || 64)) / ((film.clientWidth || Math.min(innerWidth, 440)) / 912) - PANEL - 14, tight = () => fit(top0) < 640;
  const room = () => clamp(fit(tight() ? 0 : top0), 400, 1080);
  // 아주 작은 화면에서는 아래 단추 줄이 영상 끝을 덮는다. 덮인 만큼(--hid) 돌려 보기 단추를 올린다
  const box = film.closest('.film-box'), deck = film.parentElement.nextElementSibling; let hid = -1;
  const place = () => { if (!C || film.closest('[hidden]')) return; const q = Math.max(0, Math.round(film.getBoundingClientRect().bottom - deck.getBoundingClientRect().top)), n = q < 160 ? q : 0; lift(); if (n === hid) return; hid = n; box.style.setProperty('--hid', `${n}px`); };
  // 멈췄을 때의 도움말은 숫자판 맨 아래 줄 자리에 띄운다: 영상 아래쪽은 방망이 끝과 무게가 있는 자리다
  const lift = () => { const f = film.getBoundingClientRect(), e = $('ckTip'); if (f.height && !e.hidden && e.classList.contains('up')) e.style.marginBottom = `${Math.max(10, Math.round(deck.getBoundingClientRect().top - f.top - f.height * (C.YV - 8) / C.H))}px`; };
  // 도움말 한 줄: 영상 아래 끝에 3.5초만 뜬다. 손가락을 대거나 화면을 밀면 바로 사라지고, 한 번 본 말은 다시 띄우지 않는다. stay = 머무는 말
  const untip = () => { if (tipKey && tipKey !== 'stay') { tipped[tipKey] = true; tip(); } };
  function tip(key, s, stay) { const e = $('ckTip'); if (!key || (tipped[key] && !stay)) { clearTimeout(tipAt); tipKey = ''; e.hidden = true; return; } if (tipKey !== key) { clearTimeout(tipAt); tipKey = key; if (!stay) tipAt = setTimeout(untip, 3500); } e.textContent = s; e.hidden = false; const up = key === 'grab'; e.classList.toggle('up', up); if (up) lift(); else e.style.marginBottom = ''; }
  for (const t of ['touchmove', 'wheel']) addEventListener(t, untip, { passive: true });

  // 그리는 쪽: 뒤에서 찍은 메이스벨은 코치 화면(coach.js), 나머지는 모든 도구 화면(free.js). 잘라 본 영상이면 가상 카메라를 거쳐 그린다
  const make = (opt, img = () => v) => (D.free ? makeFree(D.video, D.sets, (S, k) => { const src = img(); return S.cam ? { src, cam: S.cam, T: S.cam.at(k) } : src; }, { ...opt, ex: o.ex }) : makeCoach(D.video || { w: 1280, h: 720 }, D.sets, () => (D.blank ? null : img()), opt));
  // 중심화: 한얼의 ArcX 원본 영상이 내 %까지 차오르고 멈춘다. 말이나 무게만 바꿨으면 처음부터 다시 틀지 않는다
  let arc = null, cen = null; const dial = fresh => {
    const e = $('ckArc'), had = !fresh && !!arc && arc.done; if (arc) arc.off(); arc = null; if (fresh) cen = D.free ? C.sets[0].M.cen : ofSwings(D.sets, 'mace'); e.hidden = !cen; if (!cen) return e.replaceChildren();
    e.replaceChildren(...arcCard(lang, cen, { kit, swing: GROUPS[1][1].includes(o.ex), pro: ATHLETE[o.ex] ? o.ex : '', ...(D.free ? { need: C.sets[0].M.need } : { need: C.sets.some(S => S.A.alt) ? 12 : 8, own: true }) })); arc = arcx(e.querySelector('.arcx'), { to: cen.pct, calm: calm(), quick: had });
  };
  // 뜻 · 기준 · 훈련(learn.js). 중심화 칸이 맨 위라 훈련도 거기서부터 한 번씩만 적는다
  let kit = null; const newKit = () => (kit = makeKit(lang, { set: (key, d) => (key === 'kg' ? on.kg(d) : on.tool && on.tool(key, d)), drum: o.demo || !on.drum ? null : () => on.drum() }));
  function build(fresh) {
    if (D.free) live(D.sets, o);
    const c = make({ lang, kg: o.kg || 0, cm: o.cm, vh: [Math.min(780, room()), room()], open: true, ui: true });
    if (c.empty) return false;
    C = c; hi = null; width = innerWidth; newKit(); if (D.free) { words(); sets(); dial(fresh); const { one, parts } = freePage({ C, D, o, lang, kit, to: k => see(C.sets[0], k), again: q => on.again && on.again(q), sure: () => on.sure && on.sure() }); $('ckOne').replaceChildren(...one.filter(Boolean)); report.replaceChildren(...parts); drawLine(); pl.load(C, { blank: D.blank, fresh }); state(pl.mode); time(pl.T); return true; }
    for (const S of C.sets) for (const r of S.reps) if (r.hi >= 0 && (!hi || S.felt[r.hi] > hi.v)) hi = { S, r, k: r.hi, v: S.felt[r.hi] };
    words(); sets(); dial(fresh); write(); drawLine(); pl.load(C, { blank: D.blank, fresh }); state(pl.mode); time(pl.T);
    return true;
  }

  // 무게를 안 넣고 멈춘 사람: 바로 아래 무게 칸으로 데려간다
  $('ckAdd').addEventListener('click', () => { const e = $('ckKg'); e.classList.remove('ask'); e.scrollIntoView({ block: 'center', behavior: 'smooth' }); void e.offsetWidth; e.classList.add('ask'); });

  // ── 단추 줄 ────────────────────────────────────────────
  function words() {
    film.setAttribute('aria-label', hi ? P.tapHint : P.tapStop); line.setAttribute('aria-label', D.free ? C.T.line : P.line); $('ckSlow').textContent = P.slow;
    turnBtn.style.top = `${(100 * (C.YV + 14) / C.H).toFixed(2)}%`; sides.setAttribute('aria-label', P.sidesA); sides.replaceChildren(...P.sides.map((s, i) => h('button', { type: 'button', 'aria-pressed': 'false', click: () => pl.go(i) }, s))); $('ckPrev').setAttribute('aria-label', P.prev); $('ckNext').setAttribute('aria-label', P.next); $('ckKg').replaceChildren(...kgBox(!o.kg)); $('ckKg').hidden = D.free ? !C.sets.some(S => S.kgOn) : !hi; $('ckAdd').textContent = P.seeKg;
  }
  function state(m) {
    place(); turnBtn.classList.toggle('dim', m === 'flat'); if (m === 'flat') { tip(); sides.hidden = $('ckStep').hidden = $('ckAdd').hidden = true; return; }   // 영상으로 돌아가는 중
    const paused = m === 'pause', turning = m === 'turn' || m === 'hold', going = m === 'play' || m === 'turn' || m === 'open'; $('filmGo').hidden = m !== 'wait'; play.classList.toggle('on', going); play.setAttribute('aria-label', going ? P.pause : P.play);
    const add = paused && !o.kg && !!hi; $('ckAdd').hidden = !add; $('ckStep').hidden = !paused && m !== 'hold'; $('ckSlow').hidden = paused || m === 'hold'; if (paused && !met) { met = tipped.tap = true; if (on.seen) on.seen(); }
    if (m === 'wait') tip(); else if (m === 'open') tip('skip', P.skip); else if (turning) tip('turn', P.turnTip); else if (paused) add ? tip() : tip('grab', D.free ? ({ ball: C.T.grabBall, elbow: C.T.grabElbow }[C.sets[0].mode] || C.T.grab) : P.grabTip); else tip('tap', hi ? P.tapHint : P.tapStop);
    if (add) { const q = C.hook(pl.T); $('ckAdd').classList.toggle('left', !!q && q[0] > C.W * 0.55); }   // 방망이 끝을 가리지 않는 쪽에
    box.classList.toggle('turning', turning); sides.hidden = !turning; turnBtn.hidden = m === 'open' || !C || !C.canTurn; turnBtn.classList.toggle('back', turning); { const back = D && D.blank ? P.flatDemo : P.flat; turnBtn.lastElementChild.textContent = turning ? back : P.turn; turnBtn.setAttribute('aria-label', turning ? back : P.turnA); }
    const f = cv.getBoundingClientRect(), z = C && f.width ? C.W / f.width : 0; box.classList.toggle('slim', paused && z > 0 && C.VH / z - Math.max(0, hid) < 230);   // 영상이 낮게 보이는 화면에서는 멈춘 동안 단추를 그림만 남긴다
    if (C) C.keep = paused && z ? [turnBtn, $('ckAdd')].filter(b => !b.hidden).map(b => { const q = b.getBoundingClientRect(); return [(q.left - f.left) * z - 8, (q.top - f.top) * z - 8, (q.right - f.left) * z + 8, (q.bottom - f.top) * z + 8]; }) : [];
  }
  function time(t) {
    if (!C) return;
    head(t); [...$('ckSets').children].forEach((b, i) => { const S = C.sets[i]; b.classList.toggle('on', t >= S.t0 - 1e-6 && (t < S.t2 - 1e-6 || i === C.sets.length - 1)); });
    if (pl.mode === 'pause' || pl.mode === 'hold') moment(t);
    if (pl.turning) [...sides.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === pl.turning.side)));
  }
  // 멈춘 순간의 무게는 영상 위에 그려진다(coach.js). 여기서는 화면을 읽어 주는 기기에 같은 말을 준다
  function moment(t) {
    const m = C.moment(t); if (C.free) { const s = m.end > 0 ? '' : m.say; $('ckSay').textContent = s; line.setAttribute('aria-valuenow', t.toFixed(2)); line.setAttribute('aria-valuetext', s || P.none); return; } const s = m.end > 0 ? '' : m.ok ? `${P.momentH} ${say(m.v)}. ${P.where(m.phase, m.h, n1(m.speed))}` : P.unclear;
    if (!m.ok && !(m.end > 0)) tip('stay', P.unclear, true); else if (tipKey === 'stay') { tip(); if (pl.mode === 'pause') tip('grab', P.grabTip); }   // 무게를 계산하지 못한 순간이면 눈에 보이게 말한다
    $('ckSay').textContent = s; line.setAttribute('aria-valuenow', (t - C.t0).toFixed(2)); line.setAttribute('aria-valuetext', m.ok && !m.end ? say(m.v) : P.none);
  }

  // ── 시간 막대: 체감 무게가 오르내린 모양 그대로다 ─────────────────
  const Wl = () => Math.max(60, line.clientWidth), Hl = 46;
  function drawLine() {
    const r = Math.min(3, devicePixelRatio || 1), W = Wl(), mk = lit => {
      const c = document.createElement('canvas'); c.width = Math.round(W * r); c.height = Hl * r; const x = c.getContext('2d'), X = t => 1 + (W - 2) * (t - C.t0) / (C.dur - C.t0), top = C.free ? 1.05 * C.sets[0].peak : Math.max(1.6, hi ? hi.v : 0) * 1.05, wave = S => (C.free ? S.sp : S.felt), Y = q => Hl - 3 - (Hl - 9) * clamp(q / top, 0, 1); x.scale(r, r);
      for (const S of C.sets) {
        x.save(); x.beginPath(); if (x.roundRect) x.roundRect(X(S.t0), 1, X(S.t1) - X(S.t0), Hl - 2, 4); else x.rect(X(S.t0), 1, X(S.t1) - X(S.t0), Hl - 2); x.clip();
        x.fillStyle = lit ? 'rgba(99,205,246,.24)' : 'rgba(255,255,255,.07)'; x.fillRect(X(S.t0), 0, X(S.t1) - X(S.t0), Hl); S.reps.forEach((q, i) => { if (i % 2) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(X(atK(S, q.a)), 0, X(atK(S, q.b)) - X(atK(S, q.a)), Hl); } });
        x.beginPath(); x.moveTo(X(S.t0), Hl); for (let k = S.k0; k < S.n; k++) x.lineTo(X(atK(S, k)), Y(Number.isFinite(wave(S)[k]) ? wave(S)[k] : 0)); x.lineTo(X(S.t1), Hl); x.closePath(); x.fillStyle = lit ? '#F5F2EB' : 'rgba(255,255,255,.3)'; x.fill(); x.restore();
      }
      return c;
    };
    dim = mk(false); lit = mk(true); lc.width = dim.width; lc.height = dim.height; line.setAttribute('aria-valuemin', '0'); line.setAttribute('aria-valuemax', (C.dur - C.t0).toFixed(2));
  }
  function head(t) {
    if (!dim) return; const x = lc.getContext('2d'), r = lc.height / Hl, X = Math.round((1 + (lc.width / r - 2) * clamp((t - C.t0) / (C.dur - C.t0), 0, 1)) * r); x.clearRect(0, 0, lc.width, lc.height); x.drawImage(dim, 0, 0); if (X > 0) x.drawImage(lit, 0, 0, X, lc.height, 0, 0, X, lc.height);
    x.fillStyle = '#0D1118'; x.fillRect(X - 2.5 * r, 0, 5 * r, lc.height); x.fillStyle = '#63CDF6'; x.fillRect(X - 1.25 * r, 0, 2.5 * r, lc.height);
  }
  const drag = e => { const b = line.getBoundingClientRect(); pl.move(C.t0 + clamp((e.clientX - b.left - 1) / (b.width - 2), 0, 1) * (C.dur - C.t0)); };
  line.addEventListener('pointerdown', e => { if (!C) return; line.setPointerCapture(e.pointerId); drag(e); e.preventDefault(); });
  line.addEventListener('pointermove', e => { if (C && line.hasPointerCapture(e.pointerId)) drag(e); });
  const keys = e => { if (!C) return; const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); if (pl.turning && e.currentTarget === film) pl.spin(-d * 0.2, 0); else pl.nudge(d); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pl.toggle(); } };
  line.addEventListener('keydown', keys); film.addEventListener('keydown', keys);
  // 방망이 끝을 잡으면 길을 따라 시간을 앞뒤로 돌린다. 잡지 않고 누르면 멈춘다
  let hand = null, slid = false, grab = null;
  const spot = e => { const b = cv.getBoundingClientRect(), z = C.W / b.width; return [(e.clientX - b.left) * z, (e.clientY - b.top) * z, z]; };
  const onMace = e => { const m = pl.mode; if (!C || pl.turning || (m !== 'play' && m !== 'pause')) return null; const q = C.hook(pl.T); if (!q) return null; const p = spot(e); return Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(q[2] + 14 * p[2], (m === 'play' ? 54 : 46) * p[2]) ? [q[0] - p[0], q[1] - p[1]] : null; };
  film.addEventListener('touchstart', e => { if (e.touches.length === 1 && (grab || onMace(e.touches[0]))) e.preventDefault(); }, { passive: false });   // 방망이를 잡은 손가락은 화면을 밀어 올리지 않는다
  film.addEventListener('pointerdown', e => { const off = e.isPrimary && !(e.button > 0) && onMace(e); if (!off) return; grab = { off, x: e.clientX, y: e.clientY, on: false, was: pl.mode }; film.setPointerCapture(e.pointerId); if (grab.was === 'play') pl.move(pl.T, true); });
  film.addEventListener('pointermove', e => {
    if (!grab) { if (e.pointerType === 'mouse' && !hand) film.style.cursor = onMace(e) ? 'grab' : ''; return; } if (!e.isPrimary || (!grab.on && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 6)) return;
    grab.on = true; film.style.cursor = 'grabbing'; turnBtn.classList.add('dim'); tipped.grab = true; if (tipKey !== 'stay') tip(); const p = spot(e); pl.move(C.pullTo(pl.T, [p[0] + grab.off[0], p[1] + grab.off[1]]), true);
  });
  for (const t of ['pointerup', 'pointercancel']) film.addEventListener(t, () => { if (!grab) return; const g = grab; grab = null; slid = true; film.style.cursor = ''; turnBtn.classList.remove('dim'); if (g.on || g.was === 'play') pl.move(pl.T); else if (t === 'pointerup') pl.toggle(); });
  // 돌려 보는 중에는 밀면 돌고, 밀지 않고 누르면 멈춘다
  film.addEventListener('pointerdown', e => { if (grab) return; slid = false; if (!pl.turning || !e.isPrimary) return; hand = { x: e.clientX, y: e.clientY, far: 0 }; film.setPointerCapture(e.pointerId); });
  film.addEventListener('pointermove', e => { if (!hand || !e.isPrimary) return; const dx = e.clientX - hand.x, dy = e.clientY - hand.y; hand.x = e.clientX; hand.y = e.clientY; hand.far += Math.hypot(dx, dy); if (hand.far < 7) return; slid = true; untip(); const w = film.clientWidth || 390; pl.spin(-dx / w * 4.4, dy / w * 2.6); });
  for (const t of ['pointerup', 'pointercancel']) film.addEventListener(t, () => { hand = null; });
  film.addEventListener('click', e => { if (slid && e.detail) { slid = false; return; } slid = false; pl.toggle(); }); play.addEventListener('click', () => pl.toggle());
  turnBtn.addEventListener('click', () => { if (pl.turning) pl.flat(); else { pl.prime(); pl.turn(); } });
  $('ckPrev').addEventListener('click', () => pl.nudge(-1)); $('ckNext').addEventListener('click', () => pl.nudge(1));
  $('ckSlow').addEventListener('click', () => { slow = !slow; $('ckSlow').setAttribute('aria-pressed', String(slow)); pl.slow(slow); });

  // 그 순간으로: 조금 앞에서 틀어 그 장에서 멈춘다
  function jump(t, stop) {
    const r = film.getBoundingClientRect(), far = r.top < -40 || r.top > innerHeight * 0.5; if (far) film.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); pl.prime();
    setTimeout(() => { if (C) pl.start(t, { stop }); }, far && !calm() ? 450 : 0);
  }
  const see = (S, k, lead = 0.8) => jump(Math.max(S.t0, atK(S, k) - lead), atK(S, k));
  const seeCheck = (S, r, q) => { const c = r.c[q]; see(S, c.k, q === 'pause' ? c.v + 0.5 : 0.8); };

  function sets() {
    const box = $('ckSets'); box.hidden = !many(); box.style.gridTemplateColumns = `repeat(${C.sets.length},minmax(0,1fr))`;
    box.replaceChildren(...C.sets.map(S => h('button', { type: 'button', click: () => jump(S.t0 + 0.01) }, h('b', 'n', String(S.G.avg), h('small', '', P.pts)), h('span', '', name(S)))));
  }

  // ── 리포트 ─────────────────────────────────────────────
  // 무게 단추: 여기서 적어도 바로 kg으로 바뀐다
  function kgBox(ask) { const name = o.ex === 'mace' ? P.kgL : P.kgT; return [h('span', '', ask ? P.addKg : name), h('span', 'kg-step', h('button', { type: 'button', 'aria-label': `${name} −`, click: () => on.kg(-1) }, '−'), h('output', 'n', o.kg ? (lang === 'es' ? `${o.kg}`.replace('.', ',') : o.kg) + ' kg' : '–'), h('button', { type: 'button', 'aria-label': `${name} +`, click: () => on.kg(1) }, '+'))]; }
  const low = isLow, worst = worstOf, every = () => C.sets.flatMap(S => S.reps.map(r => ({ S, r }))), picks = () => toFix(C.sets), arm = q => q === 'width' || q === 'speed';
  const bracket = s => { const [, a, b] = s.match(/^(.*?)( \(.*)?$/); return b ? [a, ' ', h('span', 'nb', b.slice(1))] : [a]; };   // 괄호 안은 한 덩어리로 다음 줄에 내린다
  // 다음 세트에 고칠 것 하나: 영상 바로 아래. 말은 힘의집 코치가 쓰는 말(팔힘을 빼고, 온몸으로)만 붙이고, 나머지는 목표만 보인다
  function oneCard({ pick: [f], lost, once }) {
    const said = o.was ? h('p', 's', o.was) : '', [title, , cue, goal] = f ? P.fix[f.q] : [];
    // 그림: 떠 둔 영상 한 장 위에 벗어난 것 하나. 영상이 없는 예시는 되살린 몸 위에
    let pic = ''; if (f) try { const plan = fixPlan(f, D.video || { w: 1280, h: 720 }), cv = document.createElement('canvas'), shot = D.fix && D.fix.key === plan.key ? D.fix.still : null; if (paint(cv, plan, shot, { lang })) pic = h('button', { type: 'button', cls: 'fix-pic', 'aria-label': P.see, click: () => seeCheck(f.S, worst(f), f.q) }, cv); } catch (e) { pic = ''; }
    $('ckOne').replaceChildren(...(f ? [h('p', 's', ...bracket(P.oneL(many() ? name(f.S) : ''))), h('h2', TONE[worst(f).c[f.q].s], title), pic, arm(f.q) ? h('p', '', cue) : '', h('p', '', ...bracket(goal(f.S.G.med))), said, h('div', 'two', o.demo ? '' : h('button', { type: 'button', cls: 'go', click: () => on.again && on.again(f.q) }, P.oneGo), h('button', { type: 'button', cls: 'see', click: () => seeCheck(f.S, worst(f), f.q) }, P.see))]
      : [h('h2', 'g', lost.length ? P.onceH : P.oneOk), h('p', '', lost.length ? P.once(once.map(q => C.T.check[q]).join(', ')) : P.noLost), said, h('div', 'two', o.demo ? '' : h('button', { type: 'button', cls: 'go', click: () => on.again && on.again('') }, P.oneMore), lost.length ? h('button', { type: 'button', cls: 'see', click: () => seeCheck(lost[0].S, worst(lost[0]), lost[0].q) }, P.see) : '')]).filter(Boolean));
  }
  // 스윙 한 번의 무게 곡선. 덜 확실한 곳은 점선이고, 두 점을 누르면 영상이 그 순간으로 간다
  function curve({ S, r }) {
    const W = 344, y0 = 34, y1 = 158, a = r.a, b = Math.min(r.b, S.n) - 1, f = k => S.felt[k], top = f(r.hi) * 1.02, X = k => W * (k - a) / (b - a), Y = v => y1 - (y1 - y0) * clamp(v / top, 0, 1), P2 = k => `${X(k).toFixed(1)} ${Y(f(k)).toFixed(1)}`, ks = Array.from({ length: b - a + 1 }, (_, i) => a + i).filter(k => Number.isFinite(f(k))), dash = k => S.guess[k] > 0.5;
    let sure = '', hazy = ''; for (let i = 1; i < ks.length; i++) { const p = ks[i - 1], k = ks[i]; if (k - p > 1) continue; const s = `M${P2(p)}L${P2(k)}`; dash(k) ? hazy += s : sure += s; }
    const parts = []; for (let k = a; k <= b; k++) { const q = parts[parts.length - 1]; q && q[0] === S.ph[k] ? (q[2] = k) : parts.push([S.ph[k], k, k]); }
    const dot = (k, v, cls, say1, dy) => svg('g', { class: `dot ${cls}`, role: 'button', tabindex: '0', 'aria-label': cls === 'hi' ? P.seeHeavy : P.seeLight, click: () => see(S, k) }, svg('circle', { cx: X(k), cy: Y(f(k)), r: 26, fill: 'transparent' }), svg('circle', { cx: X(k), cy: Y(f(k)), r: cls === 'hi' ? 7 : 5.5, class: 'pt' }), svg('text', { x: clamp(X(k), 30, W - 30), y: Y(f(k)) + dy, 'text-anchor': 'middle', class: 'num' }, say1));
    // 「들고만 있을 때」의 자리: 가장 무거운 산의 바로 아래. 거기는 곡선이 지나가지 않는다. 가장 가벼운 때의 글과 가까우면 그만큼 비켜선다
    const L = r.light && Number.isFinite(f(r.light.k)) ? r.light : null; let ka = r.hi, kb = r.hi; while (ka > a && f(ka - 1) > 1) ka--; while (kb < b && f(kb + 1) > 1) kb++; let xs = (X(ka) + X(kb)) / 2; if (L && Math.abs(xs - X(L.k)) < 96) xs = X(L.k) + (xs < X(L.k) ? -96 : 96); xs = clamp(xs, 66, W - 66);
    const box = svg('svg', { viewBox: `0 0 ${W} 186`, class: 'curve' }, svg('path', { d: `M${X(ks[0])} ${y1}${ks.map(k => `L${P2(k)}`).join('')}L${X(ks[ks.length - 1])} ${y1}Z`, class: 'fill' }), parts.slice(1).map(q => svg('line', { x1: X(q[1]), x2: X(q[1]), y1: y1, y2: y1 + 8, class: 'tick' })), svg('line', { x1: 0, x2: W, y1, y2: y1, class: 'tick' }), svg('line', { x1: 0, x2: W, y1: Y(1), y2: Y(1), class: 'still' }), svg('text', { x: xs, y: Y(1) + 15, 'text-anchor': 'middle' }, `${P.still} ${o.kg ? C.feltT(1).join(lang === 'ko' ? '' : ' ') : '1×'}`),
      svg('path', { d: hazy, class: 'hazy' }), svg('path', { d: sure, class: 'line' }), parts.filter(q => X(q[2]) - X(q[1]) > 34).map(q => svg('text', { x: (X(q[1]) + X(q[2])) / 2, y: y1 + 21, 'text-anchor': 'middle', class: q[0] === 2 ? 'on' : '' }, C.T.phase[q[0]])), L ? dot(L.k, L.v, 'lo', say(L.v), -14) : '', dot(r.hi, f(r.hi), 'hi', say(f(r.hi)), -15));
    for (const g of box.querySelectorAll('.dot')) g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.dispatchEvent(new MouseEvent('click')); } }); return box;
  }
  function write() {
    const T = C.T, all = every(), n = all.length, num = s => (lang === 'es' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s), Q = picks(), { lost, pick, once } = Q; oneCard(Q);
    const pass = CHECKS.filter(q => all.some(({ r }) => r.c[q].s != null) && all.every(({ r }) => r.c[q].s == null || r.c[q].s === 2)), main = lead(), skip = C.sets.reduce((a, S) => a + S.all.reduce((b, r) => b + (r.missed || 0), 0), 0), avg = Math.round(all.reduce((s, { r }) => s + r.score, 0) / n), fast = Math.max(...C.sets.map(S => S.G.med.speed));
    const big = (a, u, t, pre) => h('div', '', h('b', 'n', pre ? h('em', '', pre) : '', a, u ? h('u', '', u) : ''), h('span', '', t)), felt = hi && C.feltT(hi.v), tempo = main.G.med.tempo;
    const cols = C.sets.map(S => `repeat(${S.reps.length},minmax(0,1fr))`).join(' 6px '), cells = f => C.sets.flatMap((S, i) => [...(i ? [h('i', '')] : []), ...f(S)]), grid = (cls, kids) => { const g = h('div', cls, ...kids); g.style.gridTemplateColumns = cols; return g; }, heads = () => (many() ? grid('qs heads', cells(S => { const d = h('div', '', name(S)); d.style.gridColumn = `span ${S.reps.length}`; return [d]; })) : '');
    const parts = [h('section', 'sum', h('h2', '', P.head(pass.map(q => P.short[q]), n)), lost.length ? h('p', '', ...bracket(P.lost(P.short[lost[0].q], many() ? name(lost[0].S) : ''))) : '', o.vs ? h('p', 's', o.vs) : '', skip ? h('p', 's', P.skipped(skip)) : '', o.drum ? h('p', 'drum', o.drum) : '', o.part ? h('p', 's', o.part) : '',
      h('div', 'nums', big(String(avg), '', P.nAvg(n)), big(num(n1(fast)), 'm/s', P.nSpeed(n)), felt ? big(felt[0], felt[1], P.nLoad(o.kg, n), T.about) : '', tempo > 0 ? big(num(n2(tempo)), P.sec, P.nTempo(main.A.alt, many() ? name(main) : '')) : ''))];
    // 체감 무게: 가장 무거웠던 스윙 하나의 곡선, 그 아래 스윙마다 가장 무거웠던 순간
    if (hi) {
      const light = med(all.map(({ r }) => (r.light ? r.light.v : NaN)).filter(Number.isFinite)), i = hi.S.reps.indexOf(hi.r), two = C.sets.some(S => S.A.alt), both = C.sets.some(S => !S.A.one);
      // 셈을 그대로 보인다: 방망이 끝의 빠르기와, 그 빠르기에서 이 배수가 나오는 원의 반지름(빠르기² ÷ 더해진 가속). 곧게 아래로 당길 때만 맞는 말이라 그때만 쓴다
      const work = (() => { const { S, k } = hi, p = S.A.pull && S.A.pull[k], v = S.G.sp[k], r = v * v / (9.8 * (hi.v - 1)); return p && S.guess[k] < 0.5 && p[1] / Math.hypot(...p) > 0.93 && r > 0.25 && r < 1.4 ? v : 0; })();
      parts.push(h('section', '', h('h2', '', P.feltH), h('p', '', P.feltP(say(hi.v), hi.S.ph[hi.k]), light < 1 ? ' ' + P.feltL : ''), curve(hi), h('p', 's', P.feltC(i + 1, many() ? name(hi.S) : '')),
        n > 1 ? [h('h3', 'sub', P.eachH, h('small', '', ` (${P.eachU(o.kg)})`)), heads(), grid(two ? 'qs each way' : 'qs each', cells(S => S.reps.map((r, j) => { const ok = r.hi >= 0, v = ok ? S.felt[r.hi] : 0, b = h('button', { type: 'button', cls: ok ? (r === hi.r ? 'most' : '') : 'x', disabled: !ok, 'aria-label': `${P.which([j + 1], many() ? name(S) : '')}: ${ok ? say(v) : P.none}`, click: () => see(S, r.hi) }, h('b', 'n', ok ? C.feltT(v)[0] : '–'), h('i', ''), two ? svg('svg', { viewBox: '0 0 14 8', class: 'dir' }, S.A.alt ? svg('path', { d: r.dir > 0 ? 'M1 4H13M9.6 .8L13 4L9.6 7.2' : 'M13 4H1M4.4 .8L1 4L4.4 7.2' }) : '') : ''); b.style.setProperty('--h', `${Math.round(100 * v / hi.v)}%`); return b; }))), h('p', 's', P.eachP(two, both))] : '', h('details', 'why', h('summary', '', P.why), work ? h('p', '', num(P.work(n1(work), o.kg, say(hi.v)))) : '', h('p', 's', P.feltQ))));
    }
    // 지금 → 여기까지, 관절의 뜻 · 기준 · 훈련
    { const lo = { lang, snaps: D.snaps, demo: !!D.blank || !!D.demo, bars: false, low: lowName(lang, cen), name: i => (many() ? name(C.sets[i]) : ''), to: (i, k) => see(C.sets[i], k) }; for (const s of [feltPart(kit, C.sets, o, lo), jointPart(kit, C.sets, o, lo)]) if (s) parts.push(s); }
    if (pick.length) parts.push(h('section', '', h('h2', '', P.fixH(pick.length)), h('ol', 'fixes', ...pick.map(f => {
      const { q, S } = f, bad = S.reps.filter(r => low(r, q)), w = worst(f), [title, what, cue, goal] = P.fix[q];
      return h('li', '', h('div', '', h('h3', '', title), h('p', '', what(P.which((arm(q) ? bad : [w]).map(r => S.reps.indexOf(r) + 1), many() ? name(S) : ''), w.c[q], S.G.med) + (bad.length > 1 && !arm(q) ? P.more(bad.length) : '') + (q === 'width' && bad.some(r => r.c.speed.s < 2) ? P.also(n0(-100 * Math.min(...bad.map(r => r.c.speed.d)))) : '')), pick.length > 1 && arm(q) ? h('p', 'do', cue) : '', pick.length > 1 ? h('p', '', ...bracket(goal(S.G.med))) : '', h('button', { type: 'button', cls: 'see', click: () => seeCheck(S, w, q) }, P.see)));
    })), once.length ? h('p', 's', P.once(once.map(q => T.check[q]).join(', '))) : ''));
    // 여덟 가지 점검: 스윙마다 네모 하나
    const label = (q, r) => { const c = r.c[q]; return q === 'hands' ? [T.neck, T.ears, T.high][handAt(c.v)] : ''; };
    const value = q => { const L = all.filter(({ r }) => r.c[q].s != null).map(({ r }) => r); if (!L.length) return P.none; if (q === 'hands') return P.val(q, label(q, L.reduce((a, r) => (r.c[q].v < a.c[q].v ? r : a)))); const f = q === 'pause' ? n2 : n0, X = L.map(r => (q === 'tempo' ? Math.abs(r.c[q].d) * 100 : arm(q) ? (1 + r.c[q].d) * 100 : r.c[q].v));   /* 박자는 세트마다 빠르기가 달라 초로 섞으면 헷갈린다. 중간값과의 차이로 */ return num(P.val(q, [f(Math.min(...X)), f(Math.max(...X))])); };
    parts.push(h('section', '', h('h2', '', P.chkH), h('p', '', P.chkP), P.chkS ? h('p', 's', P.chkS) : '', all.some(({ r }) => CHECKS.some(q => r.c[q].s == null)) ? h('p', 's', P.chkGap) : '', h('div', 'checks', heads(),
      ...CHECKS.map((q, i) => h('div', 'chk-row', h('h3', '', i < 4 ? h('i', 'n', String(i + 1)) : '', T.check[q]), h('span', 'v n', value(q) === P.none ? '' : h('small', '', P.got), value(q)), h('p', 's', P.rule(P.aim[q])), grid('qs', cells(S => S.reps.map((r, j) => { const s = r.c[q].s; return h('button', { type: 'button', cls: s == null ? 'x' : TONE[s], disabled: s == null, 'aria-label': P.sq(name(S), j + 1, T.check[q], s == null ? P.none : P.tone[s]), click: () => seeCheck(S, r, q) }); }))))))));
    parts.push(h('section', 'how', h('h2', '', P.howH), ...P.how(o.cm, o.kg).map(s => h('p', 's', s)), h('details', 'why', h('summary', '', kit.T.srcH), ...sources(lang, 'mace').map(s => h('p', 's', s)))));
    report.replaceChildren(...parts);
  }
  // 영상이 화면 밖으로 밀려나면 그리기를 쉰다(리포트를 읽는 동안 배터리와 열을 아낀다)
  if (window.IntersectionObserver) new IntersectionObserver(L => pl.see(L[L.length - 1].isIntersecting)).observe(film);
  addEventListener('resize', () => { if (C && D && !film.closest('[hidden]')) { if (innerWidth !== width) build(false); hid = -1; place(); } }); addEventListener('scroll', place, { passive: true });

  return { make,
    // data: { sets: [{ src, A, dark }], video: { w, h }, blank, demo } · opt: { lang, kg, cm, vs, drum, part }
    async open(data, opt) { await fontsReady(); D = data; o = { ...opt }; lang = opt.lang; P = PAGE[lang] || PAGE.en; slow = false; pl.slow(false); $('ckSlow').setAttribute('aria-pressed', 'false'); met = !!opt.tipOff; tipped = met ? { tap: true, skip: true } : {}; tip(); top0 = film.getBoundingClientRect().top + scrollY; const good = build(true); if (good && tight()) scrollTo(0, top0); hid = -1; place(); return good; },
    set(opt) { if (!C) return; o = { ...o, ...opt }; lang = o.lang; P = PAGE[lang] || PAGE.en; build(false); },
    pause: () => pl.pause(), move: t => pl.move(t), close() { pl.off(); tip(); if (arc) arc.off(); arc = cen = null; $('ckArc').replaceChildren(); C = D = null; dim = lit = null; },
    get C() { return C; }, get D() { return D; }, get cen() { return cen; }, get o() { return o; }, get T() { return pl.T; }, get mode() { return pl.mode; }, player: pl, heavy: () => (C.free ? { t: atK(C.sets[0], C.sets[0].fast) } : hi && { t: atK(hi.S, hi.k), v: hi.v }),
    // 기록에 남기는 것: 고칠 것으로 꼽은 하나, 점검마다 벗어난 스윙 수(못 잰 점검은 null)
    one: () => (C.free ? (C.sets[0].M.fix || { q: '' }).q : (picks().pick[0] || { q: '' }).q), miss: () => C.free ? null : Object.fromEntries(CHECKS.map(q => { const L = every().filter(({ r }) => r.c[q].s != null); return [q, L.length ? L.filter(({ r }) => low(r, q)).length : null]; })),
    average: () => { const L = C.sets.flatMap(S => S.reps.map(r => r.score)); return Math.round(L.reduce((a, b) => a + b, 0) / L.length); }, tempo: () => { const S = lead(); return S.G.med.tempo * (S.A.alt ? 2 : 1); }, med,
  };
}
