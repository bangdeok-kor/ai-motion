// coachview.js — 코치 화면의 단추 · 시간 막대 · 멈춘 순간의 무게 · 리포트. 그림은 coach.js, 재생은 player.js, 글은 words.js가 맡는다.
import { makeCoach, PANEL } from './coach.js?v=8';
import { makePlayer, calm } from './player.js?v=8';
import { CHECKS, handAt } from './grade.js?v=8';
import { PAGE } from './words.js?v=8';

const $ = id => document.getElementById(id), n0 = v => String(Math.round(v)), n1 = v => v.toFixed(1), n2 = v => v.toFixed(2);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), med = a => { a = a.slice().sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; };
const TONE = ['r', 'a', 'g'];
// 요소 만들기: h('p', 'cls' 또는 { 속성 }, ...속)
const h = (tag, a, ...kids) => { const e = document.createElement(tag); if (typeof a === 'string') e.className = a; else if (a) for (const [k, x] of Object.entries(a)) { if (k === 'click') e.addEventListener('click', x); else if (k === 'cls') e.className = x; else if (k === 'text') e.textContent = x; else if (k === 'disabled') e.disabled = x; else e.setAttribute(k, x); } e.append(...kids.flat().filter(x => x != null && x !== '')); return e; };

let fonts = null;   // 캔버스 글자는 글꼴이 다 온 뒤에 그려야 한다
export const fontsReady = () => (fonts = fonts || Promise.race([Promise.all(['600 20px "AIM KR"', '700 20px "AIM KR"', '800 20px "AIM KR"', '500 20px "Barlow Condensed"', '600 20px "Barlow Condensed"', '700 20px "Barlow Condensed"'].map(f => document.fonts.load(f, '가A1'))), new Promise(r => setTimeout(r, 5000))]).catch(() => {}));

// on: { kg(방향) 무게 단추, seen() 처음 멈췄을 때 }
export function coachView(v, on = {}) {
  const film = $('film'), cv = $('filmCv'), line = $('ckLine'), lc = $('ckCv'), play = $('ckPlay'), report = $('report');
  let D = null, C = null, P = PAGE.ko, lang = 'ko', o = {}, dim = null, lit = null, hi = null, lo = null, slow = false, tipOff = false, width = 0;
  const pl = makePlayer(v, cv, { state, time });
  const lead = () => { const L = C.sets.filter(S => S.G.med.tempo > 0); return (L.length ? L : C.sets).reduce((a, S) => (S.reps.length > a.reps.length ? S : a)); };   // 박자를 대표하는 세트: 박자를 잰 세트 가운데 스윙이 가장 많은 것
  const name = S => P.setName(S.A.one, S.A.alt), many = () => C.sets.length > 1, atK = (S, k) => C.timeOf(S, k);
  const say = x => { const t = C.feltSay(x).replace(/^0[.,]0(?!\d)/, '0'); return /^0(?![.,])/.test(t) ? P.near0(t) : P.about(t); };
  // 화면에 다 들어오는 만큼만 영상 쪽을 키운다(아래 단추 줄 몫은 남긴다)
  // 작은 화면에서는 머리글을 위로 밀어 올리고(open) 그 자리까지 쓴다. 단추 줄이 발밑 자를 가리지 않게 하는 셈이다
  let top0 = 0; const fit = top => (innerHeight - top - (film.nextElementSibling.offsetHeight || 64)) / ((film.clientWidth || Math.min(innerWidth, 440)) / 912) - PANEL - 14, tight = () => fit(top0) < 640;
  const room = () => clamp(fit(tight() ? 0 : top0), 560, 1080);

  function build(fresh) {
    const c = makeCoach(D.video || { w: 1280, h: 720 }, D.sets, () => (D.blank ? null : v), { lang, kg: o.kg || 0, cm: o.cm, vh: [Math.min(780, room()), room()] });
    if (c.empty) return false;
    C = c; hi = lo = null; width = innerWidth;
    for (const S of C.sets) for (const r of S.reps) { if (r.hi >= 0 && (!hi || S.felt[r.hi] > hi.v)) hi = { S, k: r.hi, v: S.felt[r.hi] }; if (r.lo >= 0 && (!lo || S.felt[r.lo] < lo.v)) lo = { S, k: r.lo, v: S.felt[r.lo] }; }
    words(); sets(); write(); drawLine(); pl.load(C, { blank: D.blank, fresh }); state(pl.mode); time(pl.T);
    return true;
  }

  // ── 단추 줄 ────────────────────────────────────────────
  function words() {
    film.setAttribute('aria-label', hi ? P.tapHint : P.tapStop); line.setAttribute('aria-label', P.line); $('ckTip').textContent = hi ? P.tapHint : P.tapStop; $('ckSlow').textContent = P.slow;
    $('ckPrev').setAttribute('aria-label', P.prev); $('ckNext').setAttribute('aria-label', P.next); if (!D.demo) $('ckKg').replaceChildren(...kgBox(!o.kg)); $('ckKg').hidden = !!D.demo || !hi;
  }
  function state(m) {
    const paused = m === 'pause'; $('filmGo').hidden = m !== 'wait'; play.classList.toggle('on', m === 'play'); play.setAttribute('aria-label', m === 'play' ? P.pause : P.play);
    $('ckStep').hidden = !paused; $('ckSlow').hidden = paused; if (paused && !tipOff) { tipOff = true; if (on.seen) on.seen(); } $('ckTip').hidden = tipOff;
  }
  function time(t) {
    if (!C) return;
    head(t); [...$('ckSets').children].forEach((b, i) => { const S = C.sets[i]; b.style.setProperty('--p', `${(100 * clamp((t - S.t0) / (S.t2 - S.t0), 0, 1)).toFixed(1)}%`); });
    if (pl.mode === 'pause') moment(t);
  }
  // 멈춘 순간의 무게는 영상 위에 그려진다(coach.js). 여기서는 화면을 읽어 주는 기기에 같은 말을 준다
  function moment(t) {
    const m = C.moment(t), s = m.end > 0 ? '' : m.ok ? `${P.momentH} ${say(m.v)}. ${P.where(m.phase, m.h, n1(m.speed))}` : P.unclear;
    const bad = !m.ok && !(m.end > 0); if (bad) $('ckTip').textContent = P.unclear; $('ckTip').hidden = !bad;   // 무게를 셈하지 못한 순간이면 눈에 보이게 말한다
    $('ckSay').textContent = s; line.setAttribute('aria-valuenow', t.toFixed(2)); line.setAttribute('aria-valuetext', m.ok && !m.end ? say(m.v) : P.none);
  }

  // ── 시간 막대: 체감 무게가 오르내린 모양 그대로다 ─────────────────
  const Wl = () => Math.max(60, line.clientWidth), Hl = 46;
  function drawLine() {
    const r = Math.min(3, devicePixelRatio || 1), W = Wl(), mk = lit => {
      const c = document.createElement('canvas'); c.width = Math.round(W * r); c.height = Hl * r; const x = c.getContext('2d'), X = t => 1 + (W - 2) * t / C.dur, top = Math.max(1.6, hi ? hi.v : 0) * 1.05, Y = q => Hl - 3 - (Hl - 9) * clamp(q / top, 0, 1); x.scale(r, r);
      for (const S of C.sets) {
        x.save(); x.beginPath(); if (x.roundRect) x.roundRect(X(S.t0), 1, X(S.t1) - X(S.t0), Hl - 2, 4); else x.rect(X(S.t0), 1, X(S.t1) - X(S.t0), Hl - 2); x.clip();
        x.fillStyle = lit ? 'rgba(99,205,246,.24)' : 'rgba(255,255,255,.07)'; x.fillRect(X(S.t0), 0, X(S.t1) - X(S.t0), Hl); S.reps.forEach((q, i) => { if (i % 2) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(X(atK(S, q.a)), 0, X(atK(S, q.b)) - X(atK(S, q.a)), Hl); } });
        x.beginPath(); x.moveTo(X(S.t0), Hl); for (let k = S.k0; k < S.n; k++) x.lineTo(X(atK(S, k)), Y(Number.isFinite(S.felt[k]) ? S.felt[k] : 0)); x.lineTo(X(S.t1), Hl); x.closePath(); x.fillStyle = lit ? '#F5F2EB' : 'rgba(255,255,255,.3)'; x.fill(); x.restore();
      }
      return c;
    };
    dim = mk(false); lit = mk(true); lc.width = dim.width; lc.height = dim.height; line.setAttribute('aria-valuemin', '0'); line.setAttribute('aria-valuemax', C.dur.toFixed(2));
  }
  function head(t) {
    if (!dim) return; const x = lc.getContext('2d'), r = lc.height / Hl, X = Math.round((1 + (lc.width / r - 2) * t / C.dur) * r); x.clearRect(0, 0, lc.width, lc.height); x.drawImage(dim, 0, 0); if (X > 0) x.drawImage(lit, 0, 0, X, lc.height, 0, 0, X, lc.height);
    x.fillStyle = '#0D1118'; x.fillRect(X - 2.5 * r, 0, 5 * r, lc.height); x.fillStyle = '#63CDF6'; x.fillRect(X - 1.25 * r, 0, 2.5 * r, lc.height);
  }
  const drag = e => { const b = line.getBoundingClientRect(); pl.move(clamp((e.clientX - b.left - 1) / (b.width - 2), 0, 1) * C.dur); };
  line.addEventListener('pointerdown', e => { if (!C) return; line.setPointerCapture(e.pointerId); drag(e); e.preventDefault(); });
  line.addEventListener('pointermove', e => { if (C && line.hasPointerCapture(e.pointerId)) drag(e); });
  const keys = e => { if (!C) return; const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); pl.nudge(d); } else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pl.toggle(); } };
  line.addEventListener('keydown', keys); film.addEventListener('keydown', keys);
  film.addEventListener('click', () => pl.toggle()); play.addEventListener('click', () => pl.toggle());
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
    box.replaceChildren(...C.sets.map(S => h('button', { type: 'button', click: () => jump(S.t0 + 0.01) }, h('b', 'n', String(S.G.avg)), h('span', '', name(S)))));
  }

  // ── 리포트 ─────────────────────────────────────────────
  // 무게 단추: 여기서 적어도 바로 kg로 바뀐다
  function kgBox(ask) { return [h('span', '', ask ? P.addKg : P.kgL), h('span', 'kg-step', h('button', { type: 'button', 'aria-label': '−', click: () => on.kg(-1) }, '−'), h('output', 'n', o.kg ? (lang === 'es' ? `${o.kg}`.replace('.', ',') : o.kg) + ' kg' : '–'), h('button', { type: 'button', 'aria-label': '+', click: () => on.kg(1) }, '+'))]; }
  const range = (L, f, sep) => { const a = f(Math.min(...L)), b = f(Math.max(...L)); return a === b ? a : a + sep + b; };
  function write() {
    const T = C.T, all = C.sets.flatMap(S => S.reps.map(r => ({ S, r }))), n = all.length, sep = lang === 'ko' ? '~' : '–', num = s => (lang === 'es' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s);
    const pass = CHECKS.filter(q => all.some(({ r }) => r.c[q].s != null) && all.every(({ r }) => r.c[q].s == null || r.c[q].s === 2)), lost = C.sets.flatMap(S => S.G.fix.map(f => ({ ...f, S }))).sort((a, b) => b.lost - a.lost);
    const heads = all.filter(({ r }) => r.c.head.s === 2).map(({ r }) => r.c.head.v), inn = all.filter(({ r }) => r.c.hips.s === 2).length, main = lead(), skip = C.sets.reduce((a, S) => a + S.all.reduce((b, r) => b + (r.missed || 0), 0), 0), avg = Math.round(all.reduce((s, { r }) => s + r.score, 0) / n), fast = Math.max(...C.sets.map(S => S.G.med.speed));
    const para = [lost.length ? P.lost(P.short[lost[0].q], many() ? name(lost[0].S) : '') : P.noLost, heads.length > n / 2 ? P.seesaw(range(heads, n0, sep)) : '', P.hipsIn(inn, n)].filter(Boolean).join(' ');
    const big = (a, u, t) => h('div', '', h('b', 'n', a, u ? h('u', '', u) : ''), h('span', '', t)), felt = hi && C.feltT(hi.v), tempo = main.G.med.tempo;
    const parts = [h('section', '', h('h2', '', P.head(pass.map(q => P.short[q]), n)), h('p', '', para), o.vs ? h('p', 's', o.vs) : '', skip ? h('p', 's', P.skipped(skip)) : '', o.drum ? h('p', 'drum', o.drum) : '', o.part ? h('p', 's', o.part) : '',
      h('div', 'nums', big(String(avg), '', P.nAvg(n)), big(num(n1(fast)), 'm/s', P.nSpeed), felt ? big(felt[0], felt[1], P.nLoad(o.kg)) : '', tempo > 0 ? big(num(n2(tempo)), P.sec, P.nTempo(main.A.alt)) : ''))];
    if (hi && lo) parts.push(h('section', '', h('h2', '', P.feltH), h('p', '', P.feltP(say(hi.v), say(lo.v), hi.S.ph[hi.k], lo.S.ph[lo.k])), h('p', 's', P.feltQ), h('div', 'two', h('button', { type: 'button', cls: 'see', click: () => see(hi.S, hi.k) }, P.seeHeavy), h('button', { type: 'button', cls: 'see', click: () => see(lo.S, lo.k) }, P.seeLight))));
    // 고칠 것: 가장 많이 잃은 점검 셋까지. 같은 점검은 한 번만
    // 속도를 잃은 스윙이 모두 폭도 잃었고 폭이 셋 안에 들면, 속도는 폭 칸에서 함께 말한다
    const one = lost.filter((f, i) => lost.findIndex(g => g.q === f.q) === i), W = one.slice(0, 3).find(f => f.q === 'width'), low = (r, q) => r.c[q].s != null && r.c[q].s < 2, pick = one.filter(f => !(f.q === 'speed' && W && W.S === f.S && f.S.reps.every(r => !low(r, 'speed') || low(r, 'width')))).slice(0, 3);
    if (pick.length) parts.push(h('section', '', h('h2', '', P.fixH(pick.length)), h('ol', 'fixes', ...pick.map(({ q, S }) => {
      const bad = S.reps.filter(r => r.c[q].s != null && r.c[q].s < 2), far = r => (q === 'hips' || q === 'pause' ? -r.c[q].v : q === 'tempo' ? -Math.abs(r.c[q].d) : q === 'width' || q === 'speed' ? r.c[q].d : q === 'head' ? -r.c[q].r : r.c[q].v), w = bad.reduce((a, r) => (far(r) < far(a) ? r : a)), [title, what, cue, goal] = P.fix[q], g = goal(S.G.med);
      return h('li', '', h('div', '', h('h3', '', title), h('p', '', what(P.which((q === 'width' || q === 'speed' ? bad : [w]).map(r => S.reps.indexOf(r) + 1), many() ? name(S) : ''), w.c[q], S.G.med) + (bad.length > 1 && q !== 'width' && q !== 'speed' ? P.more(bad.length) : '') + (q === 'width' && bad.some(r => r.c.speed.s < 2) ? P.also(n0(-100 * Math.min(...bad.map(r => r.c.speed.d)))) : '')), h('p', 'do', cue), g ? h('p', '', g) : '', h('button', { type: 'button', cls: 'see', click: () => seeCheck(S, w, q) }, P.see)));
    }))));
    // 여덟 가지 점검: 스윙마다 네모 하나
    const cols = C.sets.map(S => `repeat(${S.reps.length},minmax(0,1fr))`).join(' 6px '), cells = f => C.sets.flatMap((S, i) => [...(i ? [h('i', '')] : []), ...f(S)]), grid = (cls, kids) => { const g = h('div', cls, ...kids); g.style.gridTemplateColumns = cols; return g; };
    const label = (q, r) => { const c = r.c[q]; return q === 'hands' ? [T.neck, T.ears, T.high][handAt(c.v)] : ''; };
    const value = q => { const L = all.filter(({ r }) => r.c[q].s != null).map(({ r }) => r); if (!L.length) return P.none; if (q === 'hands') return P.val(q, label(q, L.reduce((a, r) => (r.c[q].v < a.c[q].v ? r : a)))); const f = q === 'tempo' || q === 'pause' ? n2 : n0, X = L.map(r => (q === 'width' || q === 'speed' ? (1 + r.c[q].d) * 100 : r.c[q].v)); return num(P.val(q, [f(Math.min(...X)), f(Math.max(...X))])); };
    parts.push(h('section', '', h('h2', '', P.chkH), h('p', '', P.chkP), P.chkS ? h('p', 's', P.chkS) : '', all.some(({ r }) => CHECKS.some(q => r.c[q].s == null)) ? h('p', 's', P.chkGap) : '', h('div', 'checks', many() ? grid('qs heads', cells(S => { const d = h('div', '', name(S)); d.style.gridColumn = `span ${S.reps.length}`; return [d]; })) : '',
      ...CHECKS.map((q, i) => h('div', 'chk-row', h('h3', '', i < 4 ? h('i', 'n', String(i + 1)) : '', T.check[q]), h('span', 'v n', value(q)), h('p', 's', P.aim[q]), grid('qs', cells(S => S.reps.map((r, j) => { const s = r.c[q].s; return h('button', { type: 'button', cls: s == null ? 'x' : TONE[s], disabled: s == null, 'aria-label': P.sq(name(S), j + 1, T.check[q], s == null ? P.none : P.tone[s]), click: () => seeCheck(S, r, q) }); }))))))));
    parts.push(h('section', 'how', h('h2', '', P.howH), ...P.how(o.cm, o.kg).map(s => h('p', 's', s))));
    report.replaceChildren(...parts);
  }
  addEventListener('resize', () => { if (C && D && !film.closest('[hidden]') && innerWidth !== width) build(false); });

  return {
    // data: { sets: [{ src, A, dark }], video: { w, h }, blank, demo } · opt: { lang, kg, cm, vs, drum, part }
    async open(data, opt) { await fontsReady(); D = data; o = { ...opt }; lang = opt.lang; P = PAGE[lang] || PAGE.en; slow = false; $('ckSlow').setAttribute('aria-pressed', 'false'); tipOff = !!opt.tipOff; top0 = film.getBoundingClientRect().top + scrollY; const good = build(true); if (good && tight()) scrollTo(0, top0); return good; },
    set(opt) { if (!C) return; o = { ...o, ...opt }; lang = o.lang; P = PAGE[lang] || PAGE.en; build(false); },
    pause: () => pl.pause(), move: t => pl.move(t), close() { pl.off(); C = D = null; dim = lit = null; },
    get C() { return C; }, get D() { return D; }, get o() { return o; }, get T() { return pl.T; }, get mode() { return pl.mode; }, heavy: () => hi && { t: atK(hi.S, hi.k), v: hi.v },
    average: () => { const L = C.sets.flatMap(S => S.reps.map(r => r.score)); return Math.round(L.reduce((a, b) => a + b, 0) / L.length); }, tempo: () => { const S = lead(); return S.G.med.tempo * (S.A.alt ? 2 : 1); }, med,
  };
}
