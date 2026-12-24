// learn.js — 잰 값을 뜻 · 기준 · 할 일로 옮긴다. 체감 무게(지금 → 여기까지 → 까닭 → 훈련)와 관절(잰 각도 → 뜻 → 기준 → 훈련).
// 기준은 힘의집 시연을 이 앱으로 잰 값이고, 카메라 한 대의 오차(10°)까지는 같은 것으로 본다. 기준이 없는 종목은 없다고 말한다. 글은 learnwords.js, 힘 계산은 load.js가 맡는다.
import { h } from './dom.js?v=16';
import { feltOf, peaks, armCm } from './load.js?v=16';
import { TOOLS, lenOf } from './tools.js?v=16';
import { LEARN } from './learnwords.js?v=16';
import { G } from './swing.js?v=16';
import { readTops, unevenOf } from './lift.js?v=16';

const fin = Number.isFinite, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), med = a => { a = a.filter(fin).sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; }, pct = (a, p) => { a = a.filter(fin).sort((x, y) => x - y); return a.length ? a[Math.round(clamp(p) * (a.length - 1))] : NaN; };
const TONE = ['#FF5B6B', '#FFB43C', '#8FE26C'], BONE = '#F5F2EB', CLS = ['r', 'a', 'g'], LIMB = { L: [11, 13, 15, 23], R: [12, 14, 16, 24] }, LEG = { L: [23, 25, 27], R: [24, 26, 28] };
export const FREE_DEG = 10;   // 이만큼은 같은 것으로 본다(카메라 한 대로 잰 각도의 오차)

// 종목마다 볼 관절 셋: [무엇, 기준의 아래, 위, 모자랄 때의 훈련, 넘칠 때의 훈련]. 기준 = 힘의집 시연을 이 앱으로 잰 값(2026-12-24)
//   메이스벨 8kg 세 세트: 팔 들기 144~162° · 접기 50~64° · 기울기 22~26° / 클럽벨 한 편: 펴기 158~166° · 들기 135~158° · 기울기 21~26° · 무릎 117~123° / 페르시안밀 두 편: 접기 32~50° · 들기 118~125° · 기울기 5~6° / 인디언클럽 한 편: 펴기 170° · 기울기 6°
//   프레스의 lock · rest 는 케틀벨 대회의 규칙(팔을 다 펴고 멈춘 것을 한 번으로 센다. Ross 외 2017). 아래 · 위가 없으면 뜻만 말하고 기준은 두지 않는다
//   저크 · 스내치의 표준은 세계 정상급 선수 두 명의 경기 영상을 이 앱으로 잰 값이다(2026-12-24, 잰 값은 README 「표준 선수」). 다른 종목도 선수의 영상이 오면 같은 방법으로 바꾼다
export const AIM = {
  mace: [['raise', 150, 180, 'elbow'], ['fold', 0, 60, '', 'slide'], ['lean', 20, 30, 'shift', 'spear']], cbell: [['open', 160, 180, 'string'], ['raise', 140, 180, 'long'], ['lean', 20, 30, 'shift', 'spear'], ['knee', 0, 125, '', 'shift']],
  meel: [['fold', 0, 50, '', 'step'], ['raise', 115, 125, 'long', ''], ['tall', 0, 8, '', 'spine']], iclub: [['open', 165, 180, 'string'], ['tall', 0, 8, '', 'spear'], ['reach']],
  ksnatch: [['lock', 160, 180, 'throw'], ['rest', 0.4, 9, 'throw'], ['stack', 0, 7, '', 'stack'], ['sway']], kjerk: [['lock', 165, 180, 'toss'], ['rest', 0.6, 9, 'lock'], ['dip1', 10, 14, 'dip', 'dip'], ['dip2', 7, 12, 'toss', 'toss'], ['stack', 0, 7, '', 'stack'], ['sway']], kpress: [['lock', 165, 180, 'press'], ['rest', 0.2, 9, 'lock'], ['sway']], stone: [['squat'], ['sway']], kabade: [['reach'], ['long'], ['sway']], sang: [['reach'], ['dip']], shena: [['dip'], ['sway'], ['squat']], free: [['reach'], ['long'], ['sway']],
};
// 중심화에서 가장 덜 찬 것이 축 · 길 · 박자일 때의 훈련. 힘의집 강의에 그 종목의 훈련이 없으면 비워 둔다
const beat = { axis: '', path: '', rhythm: 'drum' }, club = { axis: 'spear', path: 'plate', rhythm: 'drum' };
export const HOW = {
  kjerk: { axis: 'dip', path: 'toss', rhythm: 'drum' }, kpress: { axis: 'press', path: 'press', rhythm: 'drum' }, stone: { axis: 'knees', path: 'knees', rhythm: 'drum' }, sang: beat,
  mace: { axis: 'spear', path: 'circle', rhythm: 'drum' }, ksnatch: { axis: 'jegi', path: 'throw', rhythm: 'drum' }, meel: { axis: 'spine', path: 'step', rhythm: 'drum' }, iclub: club, cbell: club, kabade: beat, shena: { axis: 'sarna', path: 'sarna', rhythm: 'sarna' }, free: beat,
};
export const ATHLETE = { ksnatch: { even: 3, pace: [18, 25] }, kjerk: { even: 6, pace: [12, 17] } };   // 표준 선수의 회마다 시간 차이(%)와 1분에 든 수
// 앉은 깊이의 표준은 키 175cm일 때의 값이다. 키에 견준 비율로 재므로 이 사람의 키로 바꿔서 쓴다
const UNIT = { rest: 's', dip1: 'cm', dip2: 'cm' }, TOP = ['lock', 'rest', 'stack', 'dip1', 'dip2'];
// 기준에서 이만큼까지는 [기준 안, 기준 가까이]. 표준 선수도 같은 앱으로 쟀으니 저크 · 스내치의 각도는 폭을 좁힌다
const TOL = { rest: [0.05, 0.2], dip1: [1, 4], dip2: [1, 4], stack: [2, 8], even: [1, 4] }, tolOf = (q, ex) => TOL[q] || (ATHLETE[ex] ? [5, 15] : [FREE_DEG, 2 * FREE_DEG]);
const FROM = { open: ['el', 1], long: ['el', 1], fold: ['el', 0], dip: ['el', 0], raise: ['sh', 1], reach: ['sh', 1], knee: ['kn', 0], squat: ['kn', 0] };

// 두 화면의 세트를 같은 모양으로: 모든 도구 화면은 move.js의 M, 메이스벨 코치 화면은 swing.js의 A
function flat(S) {
  const M = S.M; if (M) { const all = M.good.length ? M.good : M.reps, js = M.trails.map(t => t.j), two = js.includes('ball') || js.includes('grip'); return { n: M.n, F: M.F, P: M.P, ang: M.ang, span: M.span, arm: M.arm, sc: M.sc, sp: M.sp, hgt: M.hgt, view: M.view, reps: all, all: S.reps || M.reps, sides: ['L', 'R'].filter((z, i) => two || js.includes(15 + i) || js.includes(13 + i)), ball: M.W && M.W.ball, skew: M.skew, blind: M.blind, more: M.lift ? readTops(M.lift, M) : null, lift: M.lift }; }
  const A = S.A, span = {}; for (const [q, v] of Object.entries(A.ang)) { const f = Array.from(v).filter(fin); span[q] = f.length > 0.3 * A.n ? [pct(f, 0.03), pct(f, 0.97)] : [NaN, NaN]; }
  return { n: A.n, F: A.F, P: A.P, ang: A.ang, span, arm: A.arm, sc: A.sc, view: 'back', reps: S.reps, all: S.reps, sides: ['L', 'R'], ball: A.ball };
}

// ── 체감 무게 ──
// sets = data.sets(모든 도구) 또는 C.sets(코치 화면) · o = { ex, kg, cm, tl 도구 길이(cm), arm 팔 길이(cm, 0이면 키로) }
export function feltPlan(sets, o) {
  if (sets[0] && sets[0].M && sets[0].M.blind) return null;   // 도구를 쥔 손이 화면 밖에 있던 영상
  const t = TOOLS[o.ex] || {}, len = o.tl || t.len || 0, S = sets[0], M = S && S.M, base = { kind: 'calc', len, d: (t.cg || 0) * len / 100, drop: t.drop || 0 }; let q = null;
  // 도구 끝을 따라간 메이스벨: 가장 무거운 순간(등 뒤 맨 아래)이 보인 회만 센다. 앞에서 찍으면 몸에 가려 계산값으로 넘어간다
  if (M && t.felt === 'ball' && M.felt) { const W = M.W, v = W.vel.map(p => Math.hypot(...p) * W.sc), seen = M.good.filter(r => W.hearts.some(e => e.pk >= r.a && e.pk < r.b && fin(M.felt[e.pk]))); q = seen.length > 1 && seen.length >= 0.5 * M.good.length ? peaks(seen, M.felt, v) : null; if (q) for (const r of q.reps) bend(r, W, v); }
  else if (M && (t.felt === 'arm' || t.felt === 'hand')) q = feltOf(M, { mode: t.felt, len, cg: t.cg, arm: o.arm || 0, cm: o.cm });
  else if (!M && S && S.felt) {   // 같은 동작끼리만 견준다: 세트가 여럿이면 회가 많은 세트 가운데 가장 무거웠던 회가 든 세트 하나
    const B = sets.map((s, i) => s.reps.filter(r => r.hi >= 0).map(r => { const x = { r, k: r.hi, x: s.felt[r.hi], v: s.G.sp[r.hi], set: i }; bend(x, s.A, s.G.sp); return x; })), most = Math.max(...B.map(b => b.length)), max = b => Math.max(...b.map(r => r.x)), L = most > 1 ? B.filter(b => b.length > 1 && b.length >= 0.7 * most).reduce((a, b) => (max(b) > max(a) ? b : a)) : []; if (L.length) q = { reps: L, now: med(L.map(r => r.x)), top: L.reduce((a, r) => (r.x > a.x ? r : a)), low: L.reduce((a, r) => (r.x < a.x ? r : a)), n: L.length, set: L[0].set };
  }
  if (!q) return t.drop && M && M.reps.length && !(o.ex === 'mace' && o.kg >= 16) ? base : null;   // 아주 무거운 메이스벨은 맨 위에서 떨어뜨리는 셈과 동작이 다르다
  q.kind = 'mine'; q.mode = t.felt; q.len = len; q.drop = t.drop || 0; q.even = (q.top.x - q.low.x) / q.now < 0.12;
  if (q.up) q.rise = q.reps.filter(r => q.up[r.k]).length > q.n / 2; else { const a = q.top, b = q.low, ok = x => x > 0.05 && x < 1.6; q.why = q.even ? '' : ok(a.o) && ok(b.o) && b.o / a.o > 1.3 ? 'tight' : a.v / b.v > 1.12 ? 'fast' : a.t - b.t > 0.5 ? 'yank' : ''; }
  return q;
}
// 도구를 따라가지 못하는 종목: 팔이 펴져 매달린 순간마다 계산한 무게를 영상 위 숫자판에 잇는다. 무게 · 길이를 고치면 다시 셈한다
export function live(sets, o) { for (const { M } of sets) if (M && !M.W) { const f = (TOOLS[o.ex] || {}).felt, q = f === 'arm' || f === 'hand' ? feltPlan([{ M, reps: M.reps }], o) : null, on = q && q.kind === 'mine'; M.felt = on ? held(q.all, M, f) : null; M.feltWho = on ? q.who : null; M.feltTop = on ? q.top.x : 0; } }
// 스내치를 머리 위에 놓고 멈춰 있는 동안: 손이 버티는 것은 케틀벨 무게 그대로다(1배). 팔이 아래로 매달린 순간만 재므로, 이 동안을 비워 두면 앞 순간의 큰 값이 남아 보인다
const held = (all, M, mode) => { if (mode !== 'arm' || !M.lift) return all; const a = all.slice(); for (const t of M.lift.tops) for (let k = t.x; k <= t.y && k < a.length; k++) if (!fin(a[k])) a[k] = 1; return a; };
// 그 순간 도구 끝이 그린 원의 반지름(o)과, 손이 가는 길 쪽으로 당기거나 민 몫(t, 도구 무게의 몇 배). 원에 붙잡아 두는 힘은 길과 직각이라 t에 들지 않는다
function bend(r, A, sp) { const p = A.pull && A.pull[r.k], u = A.vel[r.k]; if (!p) { r.o = r.t = NaN; return; } const v = [u[0] * A.sc, u[1] * A.sc], s = Math.hypot(...v) || 1e-6, a = [-p[0] * G, (1 - p[1]) * G]; r.v = sp ? sp[r.k] : s; r.o = s * s / (Math.abs(v[0] * a[1] - v[1] * a[0]) / s || 1e-6); r.t = Math.abs(v[0] * p[0] + v[1] * p[1]) / s; }

// ── 관절 ──
// all = 다 돌려준다(표준 선수와 나란히). 아니면 기준을 벗어난 것부터 셋까지
export function jointPlan(sets, o, all) {
  const X = sets.map(flat), out = [], tall = o.cm ? o.cm / 175 : 1; for (const [q, lo0, hi0, dLo, dHi] of AIM[o.ex] || AIM.free) {
    const lo = UNIT[q] === 'cm' ? Math.round(lo0 * tall) : lo0, hi = UNIT[q] === 'cm' ? Math.round(hi0 * tall) : hi0;
    const it = { q, lo, hi, d: ['', ''], unit: UNIT[q] || '' }, sec = q === 'rest'; let L = [];
    X.forEach((Q, set) => {
      if (TOP.includes(q) && (Q.blind || Q.view === 'side')) return;   // 옆에서는 두 팔이 서로 가려 맨 위를 재지 못한다. 표준도 앞에서 찍은 영상으로 쟀다
      if (q === 'knee' && Q.view === 'side') return;
      if (q === 'lean' || q === 'tall' || q === 'sway') { if (Q.view === 'side') { it.q = 'bow'; it.lo = it.hi = undefined; } const [a, b] = Q.span.trunk, v = Math.abs(a) > Math.abs(b) ? a : b; if (fin(v)) L.push({ z: '', v: Math.abs(v), set, k: at(Q, Q.ang.trunk, v) }); return; }
      if (TOP.includes(q) && Q.more && q !== 'rest') {   // 드는 종목: 맨 위마다 잰 것의 가운데. 비스듬히 찍혔으면 팔 각도는 판정하지 않는다
        if (!Q.more.length || (q === 'lock' && Q.skew)) return; const w = Math.round(0.1 * Q.F), near = (V, z, key) => { const ok = V.map(x => x[0]).filter(fin); if (!ok.length) return; const m = med(ok); L.push({ z, v: m, set, k: V.filter(x => fin(x[0])).reduce((a, x) => (Math.abs(x[0] - m) < Math.abs(a[0] - m) ? x : a))[1] }); };
        if (q === 'lock') { for (const z of ['L', 'R']) near(Q.more.filter(t => t.z === 'B' || t.z === z).map(({ t }) => { const e = Q.ang['el' + z]; let k = t.x; for (let i = Math.max(0, t.x - w); i <= Math.min(Q.n - 1, t.y + w); i++) if (fin(e[i]) && !(e[i] <= e[k])) k = i; return [e[k], k]; }), z); return; }
        near(Q.more.map(t => [q === 'stack' ? Math.abs(t.stack) : t[q], q === 'stack' ? t.km : q === 'dip1' ? t.k1 : t.k2, t]), ''); return;
      }
      if (TOP.includes(q) && !sec && q !== 'lock') return;
      if (q === 'lock' || q === 'rest') {
        if (!Q.hgt) return; const w = Math.round(0.2 * Q.F), tops = Q.more ? Q.more.filter(t => fin(t.hold)).map(t => t.km) : (Q.reps.length ? Q.reps : [{ a: 0, b: Q.n }]).map(r => { let k = r.a; for (let i = r.a; i < r.b; i++) if (Q.hgt[i] > Q.hgt[k]) k = i; return k; }).filter(k => Q.hgt[k] > 35); if (!tops.length) return;   // 회를 못 셌어도 머리 위로 한 번 들었으면 그 순간을 본다(손이 어깨보다 35cm 넘게 위)
        if (sec) { const T = tops.map(k => { let a = k, b = k; const calm = i => i >= 0 && i < Q.n && Q.sp[i] < 0.35 && Q.hgt[i] > 0.7 * Q.hgt[k]; if (!calm(k)) { let j = -1; for (let i = k - w; i <= k + w; i++) if (calm(i)) { j = i; break; } if (j < 0) return 0; a = b = j; } while (calm(a - 1)) a--; while (calm(b + 1)) b++; return (b - a + 1) / Q.F; }), m = med(T); L.push({ z: '', v: m, set, k: tops[T.reduce((a, t, i) => (Math.abs(t - m) < Math.abs(T[a] - m) ? i : a), 0)] }); return; }
        for (const z of Q.sides) { const V = tops.map(k => Math.max(...Array.from(Q.ang['el' + z].slice(Math.max(0, k - w), k + w + 1)).filter(fin), -1)), ok = V.filter(v => v >= 0); if (ok.length) { const m = med(ok); L.push({ z, v: m, set, k: tops[V.reduce((a, v, i) => (Math.abs(v - m) < Math.abs(V[a] - m) ? i : a), 0)] }); } } return;
      }
      const [g, i] = FROM[q], legs = g === 'kn'; for (const z of legs ? ['L', 'R'] : Q.sides) { const v = (Q.span[g + z] || [])[i]; if (fin(v)) L.push({ z, v, set, k: at(Q, Q.ang[g + z], v) }); }
    });
    if (!L.length) continue;
    // 세트가 여럿이면 쪽마다 가운데 값에 가장 가까운 것 하나
    const by = z => { const l = L.filter(x => x.z === z); if (!l.length) return null; const m = med(l.map(x => x.v)); return l.reduce((a, x) => (Math.abs(x.v - m) < Math.abs(a.v - m) ? x : a)); }; it.sides = ['L', 'R', ''].map(by).filter(Boolean);
    const own = it.q === 'bow', heavy = q === 'lean' && o.kg >= 16 ? 60 : hi, [in2, in1] = tolOf(q, o.ex), off = v => (lo == null || own ? 0 : v < lo ? lo - v : v > heavy ? v - heavy : 0); if (!own) it.hi = heavy; it.main = it.sides.reduce((a, x) => (off(x.v) > off(a.v) ? x : a)); const far = off(it.main.v);
    it.s = lo == null || own ? null : far <= in2 ? 2 : far <= in1 ? 1 : 0; it.way = it.s == null || it.s === 2 ? 'ok' : it.main.v < lo ? 'low' : 'high'; it.drill = it.way === 'low' ? dLo : it.way === 'high' ? dHi : ''; out.push(it);
  }
  if (all) return out; // 기준을 벗어난 것부터, 셋까지
  return out.map((x, i) => [x, i]).sort((a, b) => (a[0].s ?? 2) - (b[0].s ?? 2) || a[1] - b[1]).slice(0, 3).map(x => x[0]);
}
const at = (Q, v, x) => { let k = -1; for (let i = 0; i < Q.n; i++) if (fin(v[i]) && (k < 0 || Math.abs(v[i] - x) < Math.abs(v[k] - x))) k = i; return Math.max(0, k); };

// 결과 화면을 열기 전에 떠 둘 장들: [[세트, 장]] (겹치는 것은 하나로)
export function moments(sets, o) {
  const f = feltPlan(sets, o), L = [...(f && f.kind === 'mine' ? (f.even ? [f.top] : [f.top, f.low]) : []).map(r => [r.set || 0, r.k]), ...jointPlan(sets, o).map(it => [it.main.set, it.main.k])];
  return L.filter((a, i) => L.findIndex(b => b[0] === a[0] && Math.abs(b[1] - a[1]) < 2) === i);
}
const stillOf = (snaps, set, k) => { let best = null; for (const s of snaps || []) if (s.set === set && Math.abs(s.k - k) <= 3 && (!best || Math.abs(s.k - k) < Math.abs(best.k - k))) best = s; return best; };

// ── 그림: 올린 영상의 그 순간을 네모로 오려, 잰 곳만 선과 숫자로 ──
const BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PT = '"AIM KR","Apple SD Gothic Neo","Noto Sans KR",sans-serif', SIDE = 480;
function draw(snap, Q, k0, { js, more = [], bones, rod, tone = BONE, big, small, mark, arc, demo, z0 = 40 }) {
  const k = snap ? snap.k : k0, P = Q.P[k], pts = js.map(j => P[j]).filter(Boolean).concat(more), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), hd = P[0], hh = Math.abs((P[11][1] + P[12][1]) / 2 - hd[1]); if (js.includes(0)) ys.push(hd[1] - 0.9 * hh);
  const w = Math.max(...xs) - Math.min(...xs), t = Math.max(...ys) - Math.min(...ys), fw = snap ? snap.cv.width / snap.cv.height : 9, lim = snap ? Math.min(1, fw) : 9, want = Math.max(w * 1.24, t * 1.34), s = want < 1.2 * lim ? Math.min(want, lim) : want, keep = (c, len) => (s <= len ? clamp(c, s / 2, len - s / 2) : len / 2), cx = keep((Math.max(...xs) + Math.min(...xs)) / 2, fw), cy = keep((Math.max(...ys) + Math.min(...ys)) / 2 + 0.09 * s, snap ? 1 : 9), z = SIDE / s, cv = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE }), x = cv.getContext('2d', { alpha: false }), pr = p => [(p[0] - cx + s / 2) * z, (p[1] - cy + s / 2) * z];
  x.fillStyle = '#0D1118'; x.fillRect(0, 0, SIDE, SIDE); x.lineCap = x.lineJoin = 'round'; x.imageSmoothingQuality = 'high';
  if (snap) { const [ox, oy] = pr([0, 0]); x.drawImage(snap.cv, ox, oy, snap.cv.width / snap.cv.height * z, z); x.fillStyle = 'rgba(13,17,24,.1)'; x.fillRect(0, 0, SIDE, SIDE); } else if (!demo) return null;
  const ln = (a, col, w, dash) => { x.save(); for (const [c, g] of [['rgba(6,9,14,.6)', w + 5], [col, w]]) { x.strokeStyle = c; x.lineWidth = g; if (dash) x.setLineDash(dash); x.beginPath(); a.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.stroke(); } x.restore(); }, dot = (p, r, col) => { x.beginPath(); x.arc(...p, r + 3, 0, 7); x.fillStyle = 'rgba(6,9,14,.7)'; x.fill(); x.beginPath(); x.arc(...p, r, 0, 7); x.fillStyle = col; x.fill(); };
  if (!snap) for (const [a, b] of [[11, 12], [11, 23], [12, 24], [23, 24], [11, 13], [13, 15], [12, 14], [14, 16], [23, 25], [25, 27], [24, 26], [26, 28]]) if (P[a] && P[b]) ln([pr(P[a]), pr(P[b])], 'rgba(245,242,235,.3)', 4);
  if (!snap) { x.beginPath(); x.arc(...pr([hd[0], hd[1] - 0.12 * hh]), 0.46 * hh * z, 0, 7); x.strokeStyle = 'rgba(245,242,235,.3)'; x.lineWidth = 4; x.stroke(); } if (rod) ln(rod(P).map(pr), BONE, 5);
  if (mark) for (const m of mark(P)) ln(m.map(pr), TONE[2], 6, [3, 13]);
  for (const b of bones(P)) ln(b.map(pr), tone, 9); if (arc) { const [c, a, b] = arc(P).map(pr), q = p => Math.atan2(p[1] - c[1], p[0] - c[0]), r = clamp(0.42 * Math.min(Math.hypot(a[0] - c[0], a[1] - c[1]), Math.hypot(b[0] - c[0], b[1] - c[1])), 26, 62); let d = q(b) - q(a); d = Math.atan2(Math.sin(d), Math.cos(d)); x.beginPath(); x.arc(...c, r, q(a), q(a) + d, d < 0); x.strokeStyle = tone; x.lineWidth = 5; x.stroke(); dot(c, 9, tone); }
  for (const p of more) dot(pr(p), 15, tone);
  const g = x.createLinearGradient(0, SIDE - 150, 0, SIDE); g.addColorStop(0, 'rgba(13,17,24,0)'); g.addColorStop(1, 'rgba(13,17,24,.72)'); x.fillStyle = g; x.fillRect(0, SIDE - 150, SIDE, 150); const far = more.length ? pr(more[0]) : null, rt = far && far[1] > SIDE - 220 && far[0] < SIDE * 0.52;   // 숫자는 도구 반대쪽에
  const say = (s, X, Y, size, wt, col) => { x.font = /[가-힣]/.test(s) ? `${wt >= 700 ? 700 : 600} ${Math.round(size * 0.86)}px ${PT}` : `${wt} ${size}px ${BC}`; x.textAlign = rt ? 'right' : 'left'; if (rt) X = SIDE - X; x.lineJoin = 'round'; x.strokeStyle = 'rgba(9,12,18,.75)'; x.lineWidth = size * 0.11; x.strokeText(s, X, Y); x.fillStyle = col; x.fillText(s, X, Y); return x.measureText(s).width; };
  if (small) say(small, 24, SIDE - 104, z0, 600, BONE); if (big) say(big, 22, SIDE - 28, 84, 700, tone); return cv;
}

// ── 화면 ──
// kit: 한 번 펼친 훈련은 다시 적지 않는다. to(세트, 장) = 그 순간으로 · on = { set(무엇, 방향), drum() }
export function makeKit(lang, on = {}) {
  const T = LEARN[lang] || LEARN.en, used = new Set();
  return { T, on, drill(id, open = true) {
    const d = T.drill[id]; if (!d || used.has(id)) return ''; used.add(id);
    return h('details', { cls: 'drill', ...(open ? { open: '' } : {}) }, h('summary', '', h('small', '', T.drillH), d[0]), h('ol', '', ...d[1].map(s => h('li', '', s))), h('p', 's', `${T.again} ${d[2]}`, id === 'drum' ? '' : ` ${T.first}`), id === 'drum' && on.drum ? h('button', { type: 'button', cls: 'see', click: on.drum }, T.drumGo) : '');
  } };
}
const loc = (s, lang) => (lang === 'es' ? String(s).replace(/(\d)\.(\d)/g, '$1,$2') : String(s));

// name(세트) = 세트가 여럿일 때 그 이름
export function feltPart(kit, sets, o, { lang, snaps, to, demo, bars = true, name }) {
  const q = feltPlan(sets, o); if (!q) return null; const T = kit.T, W = T.felt, kg = o.kg || 0, num = v => (v < 9.95 ? (Math.round(v * 10) / 10).toFixed(1).replace(/\.0$/, '') : String(Math.round(v))), val = x => loc(kg ? num(x * kg) : x.toFixed(1), lang), unit = kg ? 'kg' : T.x, say = x => (kg ? `${T.about}\u00a0${val(x)}${lang === 'ko' ? '' : '\u00a0'}kg` : `${val(x)}${T.x}`), kgS = loc(kg, lang), X = sets.map(flat), idx = r => X[r.set || 0].all.indexOf(r.r) + 1;
  const row = (name, x, cls, tag) => { const b = h('b', ''), e = h('div', `lad ${cls || ''}`, h('span', '', name, tag ? h('small', '', tag) : ''), h('i', '', b), h('span', 'n', val(x), h('u', '', unit))); b.style.width = `${clamp(100 * x / most, 2, 100)}%`; return e; }, wide = n => 1 + (q.drop - 1) * q.d / (q.d + n / 100), study = o.ex === 'ksnatch' ? 3.8 : 0;
  const most = Math.max(q.now || 0, q.drop, study, q.top ? q.top.x : 0, 1) * 1.02, parts = [];
  if (q.kind === 'calc') parts.push(h('h2', '', W.calc, h('small', 'tag', W.calcTag)), h('p', '', W.calcP(kg ? kgS : 0, say(q.drop))), h('div', 'lads', row(W.hold, 1, 'x'), row(W.still, q.drop, 'c'), row(W.wide(10), wide(10), 'c'), row(W.wide(20), wide(20), 'c')), h('p', 's', o.ex === 'mace' ? W.maceWhy : W.calcWhy));
  else {
    const pic = (r, name, tone) => { const Q = X[r.set || 0], S = sets[r.set || 0], hand = q.who && q.who[r.k], H = S.M && S.M.hands, tool = Q.ball ? Q.ball[r.k] : q.mode === 'arm' && H ? [0, 1].map(i => (H[hand].X[r.k][i] + H[hand].U[r.k][i] * q.d) / Q.sc) : Q.P[r.k][hand === 1 ? 16 : 15], arm = q.mode === 'ball' ? null : LIMB[hand === 1 ? 'R' : 'L'], c = draw(stillOf(snaps, r.set || 0, r.k), Q, r.k, { js: [0, 11, 12, 13, 14, 15, 16, 23, 24], more: [tool], tone, big: loc(kg ? `${val(r.x)} kg` : `${val(r.x)}×`, lang), small: T.nth(idx(r)), demo, rod: arm ? null : P => [[(P[15][0] + P[16][0]) / 2, (P[15][1] + P[16][1]) / 2], tool], bones: P => (arm ? [[P[arm[0]], P[arm[1]], P[arm[2]], tool]] : [[P[11], P[13], P[15]], [P[12], P[14], P[16]]]) }); return c ? h('button', { type: 'button', cls: 'snap', 'aria-label': `${name}, ${T.nth(idx(r))}, ${say(r.x)}`, click: () => to(r.set || 0, r.k) }, c, h('span', '', name)) : ''; };
    const pics = [pic(q.top, W.heavy, TONE[1]), q.even ? '' : pic(q.low, W.light, TONE[2])].filter(Boolean), cm = v => Math.round(v * 100), sp = v => loc(v.toFixed(1), lang), A = idx(q.top), B = idx(q.low);
    parts.push(h('h2', '', q.even ? W.even : W.down), h('p', '', W.now(kg ? kgS : 0, say(q.now), q.n, name && q.set != null ? name(q.set) : ''), q.even ? ` ${W.evenP}` : ''), pics.length ? h('div', 'snaps', ...pics) : '', q.even ? '' : h('p', 'can', W.can(B, say(q.low.x))), q.why === 'tight' ? h('p', '', W.tight(A, cm(q.top.o), B, cm(q.low.o))) : q.why === 'fast' ? h('p', '', W.fast(A, sp(q.top.v), B, sp(q.low.v))) : q.why === 'yank' ? h('p', '', W.yank(A, B)) : q.up ? h('p', '', W.upDown(q.rise)) : '',
      h('div', 'lads', row(W.hold, 1, 'x'), row(W.mine, q.now, 'm'), q.even ? '' : row(W.best, q.low.x, 'g'), q.drop ? row(W.still, q.drop, 'c', W.calcTag) : '', study ? row(W.study, study, 'c', '24 kg') : ''));
    if (bars && q.reps.length > 2 && q.reps.length < 25) { const g = h('div', 'qs each', ...q.reps.map(r => { const b = h('button', { type: 'button', cls: r === q.top ? 'most' : r === q.low ? 'least' : '', 'aria-label': `${T.nth(idx(r))}: ${say(r.x)}`, click: () => to(r.set || 0, r.k) }, h('b', 'n', val(r.x)), h('i', '')); b.style.setProperty('--h', `${Math.round(100 * r.x / q.top.x)}%`); return b; })); g.style.gridTemplateColumns = `repeat(${q.reps.length},minmax(0,1fr))`; parts.push(g); }
  }
  // 내 도구에 맞추기: 고치면 다시 읽지 않고 셈만 다시 한다
  const step = (name, v, key) => h('div', 'set', h('span', '', name), h('span', 'kg-step', h('button', { type: 'button', 'aria-label': `${name} −`, click: () => kit.on.set(key, -1) }, '−'), h('output', 'n', v), h('button', { type: 'button', 'aria-label': `${name} +`, click: () => kit.on.set(key, 1) }, '+'))), tool = TOOLS[o.ex] || {};
  if (kit.on.set) parts.push(h('div', 'sets3', h('h3', '', W.setH), step(W.kg, kg ? `${kgS} kg` : W.none, 'kg'), tool.len && (q.kind === 'calc' || q.mode === 'arm') ? step(W.len, `${q.len} cm`, 'len') : '', q.mode === 'arm' ? step(W.arm, `${o.arm || armCm(o.cm)} cm`, 'arm') : ''));
  const loose = { mace: 'slide', meel: 'step', ksnatch: 'seesaw' }[o.ex] || 'string', id = q.kind === 'calc' ? loose : q.why === 'fast' ? 'drum' : q.why ? loose : q.up && !q.rise && !q.even ? 'soft' : ''; if (id) parts.push(kit.drill(id));
  parts.push(h('details', 'why', h('summary', '', W.howH), ...W.how[q.kind === 'calc' ? 'calc' : q.mode].map(s => h('p', 's', s)), q.mode === 'hand' ? '' : h('p', 's', W.law), o.ex === 'ksnatch' ? h('p', 's', loc(W.snatch, lang)) : '')); return h('section', 'learn', ...parts.filter(Boolean));
}

// 잰 값과 기준을 말로
const sayOf = (it, v, W, lang) => (it.unit === 's' ? loc(v.toFixed(1), lang) + W.sec : it.unit === 'cm' ? `${Math.round(v)} cm` : it.unit === '%' ? `${Math.round(v)}%` : it.unit === 'n' ? String(Math.round(v)) : `${Math.round(v)}°`);
const aimOf = (it, W, lang) => (it.unit === 's' ? W.aimS(loc(it.lo, lang)) : it.unit === 'cm' ? W.aimC(it.lo, it.hi) : it.unit === '%' ? W.aimC(0, it.hi, '%') : it.unit === 'n' ? W.aimC(it.lo, it.hi, '') : W.aim(it.lo, it.hi));
const bare = s => s.replace(/^[a-z]+: /, '');   // 영어 · 스페인어의 「mark:」 「marca:」는 표준 표에서 뺀다
// 표준 선수와 나란히: 줄마다 초록 띠 = 표준, 점 = 나. 누르면 그 순간으로 간다
const SPAN = { lock: [90, 180], rest: [0, 2], stack: [0, 30], dip1: [0, 26], dip2: [0, 26], even: [0, 20], pace: [0, 36] };
export function stdRows(sets, o) {
  const A = ATHLETE[o.ex], X = sets.map(flat), Q = X[0]; if (!A || Q.blind) return []; const L = jointPlan(sets, o, true).filter(it => it.s != null && SPAN[it.q]); if (!Q.lift) return L;
  const ev = unevenOf(Q.lift), pace = fin(Q.lift.T) ? 60 * Q.F / Q.lift.T : NaN; if (fin(ev)) L.push({ q: 'even', lo: 0, hi: A.even, unit: '%', s: ev <= A.even + TOL.even[0] ? 2 : ev <= A.even + TOL.even[1] ? 1 : 0, sides: [{ z: '', v: ev }], main: { v: ev } }); if (fin(pace)) L.push({ q: 'pace', lo: A.pace[0], hi: A.pace[1], unit: 'n', s: null, sides: [{ z: '', v: pace }], main: { v: pace } }); return L;
}
// 다른 앱에 넘기는 관절 · 표준 항목: { q 무엇, side '' · 'L' · 'R', v 잰 값, unit 'deg' · 's' · 'cm' · '%' · 'n', lo · hi 기준(없으면 null), s 2 안 · 1 가까이 · 0 밖 · null 판정 안 함 }
export const marksOf = (sets, o) => { const L = jointPlan(sets, o, true), S = ATHLETE[o.ex] ? stdRows(sets, o) : [], r = x => +x.toFixed(2); return [...L, ...S.filter(it => !L.some(x => x.q === it.q))].flatMap(it => it.sides.map(x => ({ q: it.q, side: x.z, v: r(x.v), unit: it.unit || 'deg', lo: it.lo ?? null, hi: it.unit === 's' ? null : it.hi ?? null, s: it.s ?? null }))); };
function stdTable(sets, o, { W, lang, to }) {
  const S = W.std, rows = stdRows(sets, o); if (!rows.length) return ''; return h('div', 'stds', ...rows.map(it => {
    const [a, b] = SPAN[it.q], x = v => 100 * clamp((v - a) / (b - a)), band = h('b', ''), hi = it.unit === 's' ? b : Math.min(b, it.hi), bar = h('i', '', band, ...it.sides.map(s => { const d = h('s', ''); d.style.left = `${x(s.v)}%`; return d; })), say = it.sides.map(s => `${s.z ? `${W[s.z]} ` : ''}${sayOf(it, s.v, W, lang)}`).join(' · '), go = it.main.k != null; band.style.left = `${x(it.lo)}%`; band.style.width = `${Math.max(2, x(hi) - x(it.lo))}%`;
    return h(go ? 'button' : 'div', { cls: `std ${it.s == null ? 'x' : CLS[it.s]}`, ...(go ? { type: 'button', click: () => to(it.main.set, it.main.k), 'aria-label': `${S.q[it.q]}: ${S.me} ${say}, ${S.pro} ${bare(aimOf(it, W, lang))}` } : {}) }, h('span', '', S.q[it.q]), h('b', 'n', say), bar, h('small', '', `${S.pro} ${bare(aimOf(it, W, lang))}`));
  }));
}

// 각도 하나를 그 순간의 그림 · 잰 값 · 뜻 · 기준 · 훈련으로
// low = 중심화에서 가장 덜 찬 것의 이름(있으면 다음 할 일로 말한다)
export function jointPart(kit, sets, o, { lang, snaps, to, demo, low }) {
  let L = jointPlan(sets, o); const T = kit.T, W = T.joint, X = sets.map(flat); if (!L.length || X[0].blind) return null; const rule = o.ex === 'kpress', pro = ATHLETE[o.ex], marked = L.some(it => it.s != null), fine = marked && L.filter(it => it.s != null).every(it => it.s === 2); if (pro) L = fine ? L.slice(0, 1) : L.filter(it => it.s !== 2 && it.s != null);   // 표에 이미 있으니 카드는 벗어난 것만, 다 맞으면 고정한 순간 하나만
  const miss = pro && (X[0].view === 'side' || X[0].skew) ? AIM[o.ex].map(a => a[0]).filter(q => TOP.includes(q) && !stdRows(sets, o).some(it => it.q === q)) : [];   // 비스듬히 · 옆에서 찍혀 견주지 못한 항목
  const card = it => {
    const w = W.q[it.q], m = it.main, Q = X[m.set], sec = !!it.unit, col = it.s == null ? BONE : TONE[it.s], one = v => sayOf(it, v, W, lang), dip = it.q === 'dip1' || it.q === 'dip2', plumb = it.q === 'stack', top = dip ? (Q.more.find(t => t[it.q === 'dip1' ? 'k1' : 'k2'] === m.k) || {}).base : 0, z = m.z || (plumb && Q.more ? { L: 'L', R: 'R', B: 'L' }[(Q.more.find(t => t.km === m.k) || {}).z] : '') || 'L', [s, e, h1, hp] = LIMB[z], [a, b, c] = LEG[z], legs = it.q === 'knee' || it.q === 'squat', trunk = ['lean', 'tall', 'sway', 'bow'].includes(it.q), up = it.q === 'raise' || it.q === 'reach', mid = (P, i, j) => [(P[i][0] + P[j][0]) / 2, (P[i][1] + P[j][1]) / 2];
    // 초록 점선 = 기준이면 놓였을 자리: 지금 선을 모자란 만큼 돌린다
    const spin = (c0, p, deg) => { const t = deg * Math.PI / 180, d = [p[0] - c0[0], p[1] - c0[1]]; return [c0[0] + d[0] * Math.cos(t) - d[1] * Math.sin(t), c0[1] + d[0] * Math.sin(t) + d[1] * Math.cos(t)]; }, need = it.way === 'low' ? it.lo - m.v : it.way === 'high' ? it.hi - m.v : 0, turn = (c0, p, q) => { const f = Math.sign((p[0] - c0[0]) * (q[1] - c0[1]) - (p[1] - c0[1]) * (q[0] - c0[0])) || 1; return spin(c0, q, f * need); };
    const bones = P => (dip ? [[P[23], P[25], P[27]], [P[24], P[26], P[28]], [[mid(P, 23, 24)[0], top], mid(P, 23, 24)]] : plumb ? [[P[s], P[e], P[h1]]] : legs ? [[P[a], P[b], P[c]]] : trunk ? [[mid(P, 23, 24), mid(P, 11, 12)]] : up ? [[P[hp], P[s], P[e]]] : [[P[s], P[e], P[h1]]]), arc = P => (legs ? [P[b], P[a], P[c]] : trunk ? [mid(P, 23, 24), [mid(P, 23, 24)[0], mid(P, 23, 24)[1] - 0.2], mid(P, 11, 12)] : up ? [P[s], P[hp], P[e]] : [P[e], P[s], P[h1]]), mark = P => { if (dip) { const c = mid(P, 23, 24), w = 0.9 * Math.abs(P[11][1] - P[23][1]); return [[[c[0] - w, top], [c[0] + w, top]]]; } if (plumb) return [[P[s], [P[s][0], P[h1][1]]]]; const [c0, p, q] = arc(P); return [...(trunk ? [[c0, [c0[0], mid(P, 11, 12)[1]]]] : []), ...(need && !sec ? [[c0, turn(c0, p, q)]] : [])]; };
    const pic = draw(stillOf(snaps, m.set, m.k), Q, m.k, { js: legs || dip ? [11, 12, 23, 24, 25, 26, 27, 28] : [0, 11, 12, 13, 14, 15, 16, 23, 24], bones, arc: sec || plumb ? null : arc, mark, tone: col, big: one(m.v), small: m.z ? W[m.z] : '', demo, z0: 50 });
    const vals = it.sides.length > 1 ? it.sides.map(x => `${W[x.z]} ${one(x.v)}`).join(' · ') : one(m.v);
    return h('article', `jc ${it.s == null ? 'x' : CLS[it.s]}`, pic ? h('button', { type: 'button', cls: 'snap', 'aria-label': `${w.t}, ${w.at} ${vals}`, click: () => to(m.set, m.k) }, pic) : '', h('div', '', h('h3', '', w.t), h('p', 'v', h('small', '', w.at), h('b', 'n', ...it.sides.map(x => h('span', '', x.z ? h('i', '', W[x.z]) : '', one(x.v))))), it.s == null ? '' : h('p', 'chip', (pro ? W.toneP : W.tone)[it.s], h('span', '', pro ? bare(aimOf(it, W, lang)) : aimOf(it, W, lang))), h('p', 's', w.mean, it.s == null ? '' : ` ${w[it.way]}`)), it.drill ? kit.drill(it.drill) : '');
  };
  return h('section', 'learn joints', h('h2', '', pro ? W.std.h : W.h), h('p', 's', pro ? W.std.p[o.ex] : !marked ? (o.ex === 'free' ? W.noneF : W.none) : rule ? W.pRule : W.p), pro ? stdTable(sets, o, { W, lang, to }) : '', miss.length ? h('p', 's', W.std.miss(miss.map(q => W.std.q[q]).join(lang === 'ko' ? ' · ' : ', '), X[0].view === 'side')) : '', h('div', 'jcs', ...L.map(card)), fine ? h('p', 'can', pro ? W.std.good(low || '', miss.length > 0) : W.good(low || '')) : '');
}

// 관절 아홉 곳의 표에 얹는 세로 선: 건강한 성인이 평균으로 움직일 수 있는 끝(CDC, 20~44세 남녀의 평균을 다시 평균). 안쪽 각으로 바꾼 값
export const ROM = { el: [33, NaN], sh: [NaN, 170], hi: [48, NaN], kn: [40, NaN] };
// 근거: 이 화면에서 실제로 쓴 것만
export const sources = (lang, ex) => { const s = (LEARN[lang] || LEARN.en).src, L = [TOOLS[ex] && TOOLS[ex].drop ? s.law : '', s.rom, ATHLETE[ex] ? s.pro : '', ['ksnatch', 'kjerk', 'kpress'].includes(ex) ? s.snatch : '', ex === 'ksnatch' ? s.elite : '', ['mace', 'cbell', 'meel', 'iclub'].includes(ex) ? s.coach : '', HOW[ex].axis ? s.lesson : '']; return L.filter(Boolean); };
export { lenOf, armCm };
