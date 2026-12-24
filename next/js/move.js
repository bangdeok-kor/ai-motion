// move.js — 어느 도구를 어느 쪽에서 찍었든 재는 값: 다듬은 관절 · 관절 각도 · 손(또는 도구 끝)이 지나간 길 · 빠르기 · 높이 · 회차 · 「매번 같은가」 여덟 가지.
// 정답이 있는 운동으로 보지 않는다: 이 사람의 가운데 값에서 회마다 얼마나 벗어났는지만 본다. 화면에 기대지 않는 계산이라 브라우저와 Node에서 같이 돈다.
// 자리의 단위는 영상 세로 길이 = 1(가로는 asp를 곱해 맞춘다). cm는 키로 어림한다.
import { fit, angles, swings } from './swing.js?v=15';
import { analyze } from './metrics.js?v=15';
import { centering, centred, armsOf, unbroken, needReps } from './center.js?v=15';
import { beats } from './beat.js?v=15';
import { hangs } from './load.js?v=15';
import { lifts, LIFTS } from './lift.js?v=15';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), fin = Number.isFinite, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const sorted = a => a.filter(fin).sort((x, y) => x - y), med = a => { a = sorted(a); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; }, pct = (a, p) => { a = sorted(a); return a.length ? a[Math.round(p * (a.length - 1))] : NaN; };
const medW = (v, m) => v.map((_, k) => { const a = v.slice(Math.max(0, k - m), k + m + 1).sort((x, y) => x - y); return a[a.length >> 1]; });
const NP = 32;
// 매끈하게 다듬기: 양 끝은 점대칭으로 이어 붙여서 맞춘다. 끝에서는 한쪽만 보여 곡선이 튀기 쉽다
function ease(x, w, m, F) { const n = x.length, d = Math.min(n - 1, m + 2); if (d < 1) return fit(x, w, m, F); const flip = (a, b) => a.map((v, i) => 2 * a[i] - b[i]), L = Array.from({ length: d }, (_, i) => d - i), pad = v => [...L.map(i => v[i]), ...v, ...L.map((_, i) => v[n - 2 - i])]; return fit([...L.map(i => flip(x[0], x[i])), ...x, ...L.map((_, i) => flip(x[n - 1], x[n - 2 - i]))], pad(w), m, F).slice(d, d + n); }
// 도구 끝으로 나눈 스윙 → 한 바퀴가 시작하는 시각들. 좌우를 번갈아 하면 좌우 한 번씩이 한 바퀴다
function turns(W, t0, F) { const H = W.hearts, L = W.alt ? H.filter(h => (h.dir > 0) === (H[0].dir > 0)) : H, end = H[H.length - 1]; return L.map(h => t0 + h.a / F).concat(W.alt && L[L.length - 1] === end ? [] : [t0 + end.b / F]); }
// 양 끝에서 잘렸거나 거의 못 본 스윙은 뺀다
const trim = L => { let a = 0, b = L.length; while (a < b && !L[a].full) a++; while (b > a && !L[b - 1].full) b--; return L.slice(a, b); };
// 도구 끝이 몸이나 다른 사람에게 가린 잠깐(반 초 안)은 앞뒤의 자리와 빠르기를 이어 메운다. 또렷이 본 장은 그대로 둔다
function bridge(out, F) {
  const n = out.length, see = out.map(o => o.q > 0.3), B = out.map(o => o.head.slice()), v = (k, d) => { const j = clamp(k + 3 * d, 0, n - 1); return j !== k && see[j] ? [0, 1].map(i => (B[k][i] - B[j][i]) / (k - j)) : null; };
  for (let a = 0; a < n; a++) { if (!see[a] || see[a + 1]) continue; let b = a + 1; while (b < n && !see[b]) b++; const L = b - a; if (b < n && L <= 0.5 * F) { const m = [0, 1].map(i => (B[b][i] - B[a][i]) / L), va = v(a, -1) || m, vb = v(b, 1) || m; for (let k = a + 1; k < b; k++) { const u = (k - a) / L, p = u * u * (3 - 2 * u), q = u * (1 - u) * (1 - u), r = -u * u * (1 - u); B[k] = [0, 1].map(i => out[a].head[i] * (1 - p) + out[b].head[i] * p + L * (va[i] * q + vb[i] * r)); } } a = b - 1; }
  return out.map((o, k) => (see[k] ? o : { ...o, head: B[k] }));
}

// 회마다 견주는 여덟 가지. [고름, 조금 다름]의 폭 — 가운데 값과의 차이. rel = 가운데 값에 대한 비율, 아니면 단위 그대로(cm · 도)
// 앞의 셋(길 · 머리 · 골반)은 영상 위의 번호표 1 · 2 · 3이다. more = 가운데 값이 크면 그 비율만큼 폭도 넓어진다(크게 움직이는 운동에서 몇 cm 차이를 흠잡지 않는다)
export const SAME = { path: { lim: [0.10, 0.18] }, head: { lim: [3, 6], more: [0.12, 0.24] }, hips: { lim: [2.5, 5], more: [0.12, 0.24] }, trunk: { lim: [4, 8], more: [0.15, 0.3] }, top: { lim: [5, 10] }, width: { rel: true, lim: [0.08, 0.16] }, tempo: { rel: true, lim: [0.07, 0.14] }, speed: { rel: true, lim: [0.08, 0.16] } };
export const EVEN = Object.keys(SAME);

// J = follow.js의 trace() 결과. H = 키(m). view = front · back · side. ex = 도구
export function movement(J, { ex = 'free', view = 'front', H = 1.7, stage = null } = {}) {
  const asp = J.asp, F = J.fps, n = J.raw.length, f = s => Math.max(1, Math.round(s * F)), lost = J.raw.map(p => !p), flat = p => p.map(z => [z[0] * asp, z[1], z[2]]), raw = J.raw.map(p => p && flat(p));
  let i0 = raw.findIndex(Boolean); if (i0 < 0) return { empty: 'nobody' }; let i1 = n - 1; while (!raw[i1]) i1--;
  for (let k = 0; k < i0; k++) raw[k] = raw[i0]; for (let k = i1 + 1; k < n; k++) raw[k] = raw[i1];
  for (let a = i0, k = i0 + 1; k <= i1; k++) if (!lost[k]) { for (let i = a + 1; i < k; i++) { const u = (i - a) / (k - a); raw[i] = raw[a].map((z, j) => [z[0] + (raw[k][j][0] - z[0]) * u, z[1] + (raw[k][j][1] - z[1]) * u, 0]); } a = k; }
  const vis = j => medW(raw.map(p => p[j][2]), f(0.07)), wt = j => raw.map(p => clamp(p[j][2], 0.15, 1)), sm = (j, s) => ease(raw.map(p => [p[j][0], p[j][1]]), wt(j), Math.max(2, f(s)), F).map(o => o.p), P = raw.map(() => ({}));
  for (const [j, s] of [[0, 0.1], [7, 0.13], [8, 0.13], [11, 0.1], [12, 0.1], [13, 0.07], [14, 0.07], [15, 0.07], [16, 0.07], [23, 0.13], [24, 0.13], [25, 0.1], [26, 0.1], [27, 0.13], [28, 0.13]]) sm(j, s).forEach((p, k) => { P[k][j] = p; });
  const head = P.map(p => [(p[7][0] + p[8][0] + p[0][0]) / 3, (p[7][1] + p[8][1] + p[0][1]) / 3]), sho = P.map(p => mid(p[11], p[12])), hip = P.map(p => mid(p[23], p[24])), ank = P.map(p => mid(p[27], p[28])), T = med(P.map((_, k) => dist(sho[k], hip[k])));
  // 보이는 관절만 그린다(0~1). 가려진 팔 · 다리는 추정기가 지어낸 자리다
  const soft = v => v.map((_, k) => { const s = v.slice(Math.max(0, k - f(0.07)), k + f(0.07) + 1); return s.reduce((a, b) => a + b, 0) / s.length; }), arm = {};
  for (const [j, lim] of [[13, 0.45], [14, 0.45], [15, 0.3], [16, 0.3], [25, 0.35], [26, 0.35], [27, 0.35], [28, 0.35]]) arm[j] = soft(vis(j).map((v, k) => (v < lim ? 0 : 1)));
  for (const [e, w] of [[13, 15], [14, 16], [25, 27], [26, 28]]) arm[w] = arm[w].map((v, k) => Math.min(v, arm[e][k]));
  // 자: 키로 어림한다. 발목까지 보이면 몸 전체로, 아니면 몸통 길이로
  const legs = med(vis(27).map((v, k) => Math.max(v, vis(28)[k]))) > 0.5, up = [...Array(n).keys()].filter(k => !lost[k] && Math.abs(sho[k][0] - hip[k][0]) < 0.25 * T), K = up.length > 8 ? up : [...Array(n).keys()], D = (a, b, p = 0.6) => pct(K.map(k => Math.abs(a[k][1] - b[k][1])), p);
  const est = legs ? [0.288 * H / D(sho, hip), 0.491 * H / D(hip, ank, 0.75), 0.779 * H / D(sho, ank, 0.7), 0.891 * H / D(P.map(p => p[0]), ank, 0.7)] : [0.288 * H / D(sho, hip)]; let sc = med(est);
  // 옆에서 찍혔나: 두 어깨 사이가 몸통 길이에 견줘 아주 좁다(잰 값: 옆 .16, 앞 .47~.57, 뒤 .6쯤)
  const square = med(P.map(p => Math.abs(p[12][0] - p[11][0]))) / T, skew = med(P.map(p => Math.abs(p[24][0] - p[23][0]))) / T < 0.25, side = J.view ? J.view === 'side' : square < 0.33, seenView = side ? 'side' : J.view || (view === 'side' ? 'front' : view);
  // 도구 끝: 길이 튀지 않고 이어진 스윙이 있을 때만 믿는다
  let W = null; if (J.out) { const o = swings({ ...J, out: bridge(J.out, F) }, { H, scale: legs ? 0 : sc }); if (!o.empty) { for (const h of o.hearts) { const L = J.out.slice(h.a, h.b), seen = L.filter(q => q.q > 0.3).length / L.length; h.full = seen > 0.55 && h.k - h.a >= 0.42 * o.T && h.b - h.k >= 0.42 * o.T; } if (o.hearts.filter(h => h.full).length >= Math.min(2, o.hearts.length)) { W = o; sc = o.sc; } } }
  const cm = sc * 100, half = J.raw.filter((_, k) => F < 20 || k % 2 === 0).map((p, i) => ({ t: J.t0 + (F < 20 ? i : 2 * i) / F, p })), an = analyze(half, asp);
  // 회 나누기: 도구 끝을 따라갔으면 스윙마다, 케틀벨을 머리 위로 드는 종목은 맨 위마다(lift.js), 나머지는 온몸이 같은 모양(번갈아 하면 거울 모양)으로 돌아오는 자리마다. 고르게 이어진 가장 긴 줄로 중심화 %를 잰다
  const tool = !!W && W.hearts.length > 1, hoist = !tool && LIFTS.includes(ex) ? lifts(P, sho, hip, T, F, cm, H) : null, blind = !hoist ? '' : !hoist.tops.length ? 'top' : side && hoist.wob > 0.03 ? 'hand' : '', lift = hoist && hoist.reps.length && !blind ? hoist : null, B = tool ? null : lift || beats(P, arm, sho, hip, T, F), rows = B ? B.rows : [], alt = tool ? W.alt : !!B && B.two;
  // blind = 드는 종목인데 'top' 손이 머리 위에 놓인 적이 한 번도 안 보인다(케틀벨이 화면 위로 나갔거나 다른 동작) · 'hand' 옆모습이라 두 손이 서로 가려 자리가 튄다. 이때는 엉뚱한 손을 재게 되므로 %도 표준도 내지 않는다
  const mixed = !!lift && new Set(lift.reps.map(r => r.z)).size > 1, only = !lift ? '' : { L: 'l', R: 'r', B: '' }[mixed ? lift.hands[rows.reduce((a, r, i) => (r.length > rows[a].length ? i : a), 0)] : lift.hand];   // 도구를 쥔 손만 본다. 빈손은 회마다 달라도 된다
  const chain = tool ? trim(unbroken(W.hearts)) : rows.slice().sort((a, b) => b.length - a.length)[0] || [], row = tool ? chain.length : lift ? lift.reps.filter(r => chain.includes(r.a)).length : Math.max(0, chain.length - 1), run = tool ? [] : chain.filter((_, i) => !alt || i % 2 === 0), cuts = tool ? (row > 2 ? turns({ ...W, hearts: chain }, J.t0, F) : null) : run.length > 2 ? run.map(k => J.t0 + k / F) : null;   // row = 쉬지 않고 이어진 회
  const C = cuts ? centering(an, { ex, stage, cuts, only, mk: lift ? chain.map(s => (lift.reps.find(r => r.a === s) || {}).mk) : null }) : { ok: false, reason: 'few', n: 0, pct: null, comp: {}, reps: [], hands: [] }, one = C.ok && C.mode === 'one';
  const hands = [15, 16].map(j => (arm[j].filter(v => v > 0.5).length > 0.5 * n ? j : 0)).filter(Boolean), gap = med(P.map(p => dist(p[15], p[16]))) / T, both = hands.length === 2 && pct(P.map(p => dist(p[15], p[16])), 0.8) < 0.55 * T;
  // 길: 도구 끝 / 두 손이 같이 쥔 자리 / 두 손 / 보이는 한 손 / 손이 안 보이면 팔꿈치
  const line = j => ({ j, X: P.map(p => p[j]), on: arm[j] || P.map(() => 1) }), trails = W ? [{ j: 'ball', X: W.ball, on: W.q.map(q => clamp((q - 0.2) * 4)) }] : both ? [{ j: 'grip', X: P.map(p => mid(p[15], p[16])), on: arm[15].map((v, k) => Math.max(v, arm[16][k])) }] : lift ? [15, 16].filter(j => mixed || lift.hand === 'B' || lift.hand === (j === 15 ? 'L' : 'R')).map(line) : hands.length ? hands.map(line) : [13, 14].map(line);
  const moved = t => { const x = t.X.filter((_, k) => t.on[k] > 0.4); return x.length < F ? 0 : Math.hypot(...[0, 1].map(d => pct(x.map(p => p[d]), 0.95) - pct(x.map(p => p[d]), 0.05))); }; for (const t of trails) { t.size = moved(t); const v = ease(t.X, t.on.map(o => clamp(o, 0.1, 1)), Math.max(2, f(0.1)), F); t.v = v.map(o => Math.hypot(...o.v) * sc); t.h = t.X.map((p, k) => (sho[k][1] - p[1]) * cm); }
  trails.sort((a, b) => b.size - a.size); if (!(trails[0].size > 0)) return { empty: 'arms' }; const main = trails[0], use = trails.filter(t => t.size > 0.45 * main.size);
  const sp = P.map((_, k) => Math.max(...use.map(t => (t.on[k] > 0.3 ? t.v[k] : 0)))), hgt = P.map((_, k) => Math.max(...use.map(t => t.h[k]))), ang = angles(J, P, { 13: arm[13], 14: arm[14], 15: arm[15], 16: arm[16] }, sho, hip, F, cm, H);
  for (const [q, j] of [['knL', 27], ['knR', 28], ['hiL', 25], ['hiR', 26]]) ang[q] = ang[q].map((v, k) => (arm[j][k] > 0.4 ? v : NaN));
  // ── 회차 ──
  const holes = (a, b) => lost.slice(a, b).filter(Boolean).length / Math.max(1, b - a);
  let reps = tool ? W.hearts.map(h => ({ a: h.a, b: h.b, full: h.full, dir: h.dir })) : lift ? lift.reps.map(r => ({ ...r, full: true, dir: r.z === 'L' ? -1 : 1 })) : rows.flatMap((r, j) => r.slice(1).map((e, i) => ({ a: Math.round(r[i]), b: Math.min(n, Math.round(e)), long: (e - r[i]) / F, full: true, dir: alt ? B.sides[j] * (i % 2 ? -1 : 1) : 1 })));
  reps = reps.filter(r => r.b - r.a > 0.25 * F).map(r => ({ ...r, full: r.full && holes(r.a, r.b) < (tool ? 0.4 : 0.25) })); const good = reps.filter(r => r.full);
  const wide = (X, r, d) => { const v = X.slice(r.a, r.b).map(p => p[d]); return Math.max(...v) - Math.min(...v); }, line32 = (r, t) => Array.from({ length: NP }, (_, i) => { const u = r.a + (r.b - 1 - r.a) * (r.mk ? r.mk[i] : i / (NP - 1)), k = Math.floor(u), z = u - k, q = Math.min(n - 1, k + 1), B = main.j === 'ball' ? med(ank.map(p => p[0])) : null, g = k => [t.X[k][0] - (B == null ? sho[k][0] : B), t.X[k][1] - (B == null ? sho[k][1] : 0)], a = g(k), b = g(q); return [a[0] + (b[0] - a[0]) * z, a[1] + (b[1] - a[1]) * z]; });
  for (const r of reps) {
    const s = (X, p) => pct(X.slice(r.a, r.b), p), bend = q => Math.min(...['L', 'R'].map(z => { const v = ang[q + z].slice(r.a, r.b).filter(fin); return v.length > 0.6 * (r.b - r.a) ? pct(v, 0.03) : 999; }));
    r.fast = r.a; for (let k = r.a; k < r.b; k++) if (sp[k] > sp[r.fast]) r.fast = k; r.top = r.a; for (let k = r.a; k < r.b; k++) if (hgt[k] > hgt[r.top]) r.top = k;
    // 점검마다 그 값이 다 드러난 장: 폭은 두 끝을 다 지난 순간, 기울기는 가장 기운 순간, 박자는 회가 끝난 순간. 길은 아래에서 가장 벗어난 자리로 고친다
    const late = g => { let a = r.a, b = r.a; for (let k = r.a; k < r.b; k++) { if (g(k) < g(a)) a = k; if (g(k) > g(b)) b = k; } return Math.max(a, b); }, far = X => { const d = wide(X, r, 0) >= wide(X, r, 1) ? 0 : 1; return late(k => X[k][d]); }, big = use.reduce((a, t) => (wide(t.X, r, 0) > wide(a.X, r, 0) ? t : a)); let bow = r.a; for (let k = r.a; k < r.b; k++) if (Math.abs(ang.trunk[k]) > Math.abs(ang.trunk[bow])) bow = k;
    r.at = { path: r.fast, head: far(head), hips: far(hip), trunk: bow, top: r.top, width: late(k => big.X[k][0]), tempo: r.b - 1, speed: r.fast };
    r.v = { tempo: r.tail ? NaN : r.long || (r.b - r.a) / F, path: NaN, top: s(hgt, 0.98), width: Math.max(...use.map(t => wide(t.X, r, 0))) * cm, trunk: s(ang.trunk, 0.97) - s(ang.trunk, 0.03), head: Math.hypot(wide(head, r, 0), wide(head, r, 1)) * cm, hips: Math.hypot(wide(hip, r, 0), wide(hip, r, 1)) * cm, speed: s(sp, 0.97) };
    r.low = { knee: bend('kn'), hip: bend('hi'), elbow: bend('el') };
  }
  const mids = {};
  if (good.length > 1) {
    // 길: 회마다 32점으로 고르게 뽑아 겹치고, 가운데 길에서 벗어난 거리(길 전체 크기 = 1)
    for (const t of use) for (const S of alt ? [1, -1].map(d => good.filter(r => (r.dir > 0) === (d > 0))) : mixed ? [good.filter(r => r.z === 'B' || r.z === (t.j === 15 ? 'L' : 'R'))] : [good]) { if (S.length < 2) continue; const L = S.map(r => line32(r, t)), m = L[0].map((_, i) => [med(L.map(l => l[i][0])), med(L.map(l => l[i][1]))]); S.forEach((r, i) => { r.off = (r.off || []).concat(L[i].reduce((s, p, q) => s + dist(p, m[q]), 0) / NP / t.size); L[i].forEach((p, q) => { const d = dist(p, m[q]) / t.size; if (d > (r.far || 0)) { r.far = d; r.at.path = Math.round(r.a + (r.b - 1 - r.a) * (r.mk ? r.mk[q] : q / (NP - 1))); } }); r.mid = r.mid || []; r.mid.push({ j: t.j, m }); }); }
    for (const r of good) r.v.path = r.off ? r.off.reduce((a, b) => a + b, 0) / r.off.length : NaN;
    for (const q of EVEN) { const m = q === 'path' ? 0 : med(good.map(r => r.v[q])); mids[q] = m; }
  }
  // 손이 몸에 가려지는 때가 많으면(뒤에서 두 손 도구를 돌릴 때) 손 자리는 읽을 때마다 조금씩 다르다. 손으로 재는 셋은 그만큼 너그럽게 본다
  const sight = main.j === 'ball' ? 1 : med(use.flatMap(t => (t.j === 'grip' ? [15, 16] : [t.j]).flatMap(j => raw.filter((_, k) => !lost[k]).map(p => p[j][2])))), dim = sight < 0.5, loose = q => (dim && (q === 'path' || q === 'width' || q === 'speed') ? 1.6 : 1);
  // 번갈아 하는 동작은 같은 쪽 회끼리 견준다(좌우는 원래 다르게 생겼다)
  const own = (r, q) => { const L = alt || mixed ? good.filter(o => (o.dir > 0) === (r.dir > 0)) : good; return q === 'path' ? 0 : L.length > 1 ? med(L.map(o => o.v[q])) : mids[q]; };
  for (const r of reps) { r.c = {}; for (const q of EVEN) { const m = own(r, q), { rel, more } = SAME[q], lim = SAME[q].lim.map((x, i) => loose(q) * (more && fin(m) ? Math.max(x, more[i] * Math.abs(m)) : x)), v = r.v[q], d = rel ? (v - m) / m : v - m, ok = r.full && fin(d); r.c[q] = { v, m, d, s: ok ? (Math.abs(d) <= lim[0] ? 2 : Math.abs(d) <= lim[1] ? 1 : 0) : null, from: Math.abs(d) / lim[0] }; } }
  // 다음엔 이것 하나: 가장 자주 · 가장 크게 벗어난 것. 셋은 되어야 견준다
  let fix = null; if (good.length > 2) for (const q of EVEN) { if (dim && (q === 'width' || q === 'speed')) continue; const v = good.map(r => Math.min(3, r.c[q].from)).filter(fin), s = v.reduce((a, b) => a + b, 0) / v.length, bad = good.filter(r => r.c[q].s != null && r.c[q].s < 2); if (bad.length && (!fix || s > fix.s)) fix = { q, s, n: bad.length, of: good.length, lo: Math.min(...good.map(r => r.v[q])), hi: Math.max(...good.map(r => r.v[q])), mid: mids[q], worst: bad.reduce((a, r) => (r.c[q].from > a.c[q].from ? r : a)) }; }
  if (fix) fix.k = fix.worst.at[fix.q];   // 가장 벗어난 회에서 그 점검이 드러난 장
  const allEven = good.length > 2 && good.every(r => EVEN.every(q => r.c[q].s == null || r.c[q].s === 2));   // 여덟 가지에 다른 색이 하나도 없다
  // 관절마다 움직인 폭. 가장 많이 움직인 관절에 각도를 적는다
  const span = {}; for (const q of ['el', 'sh', 'kn', 'hi']) for (const z of ['L', 'R']) { const v = ang[q + z].filter(fin); span[q + z] = v.length > 0.35 * n ? [pct(v, 0.03), pct(v, 0.97)] : [NaN, NaN]; } span.trunk = [pct(ang.trunk, 0.03), pct(ang.trunk, 0.97)]; span.sho = [pct(ang.sho, 0.03), pct(ang.sho, 0.97)]; span.hip = [pct(ang.hip, 0.03), pct(ang.hip, 0.97)];
  // 체감 무게: 앞 · 뒤에서 찍은 메이스벨에서 도구 끝이 또렷이 보이는 순간만. 몸에 가린 순간은 비운다
  const felt = W && !side ? W.load.map((v, k) => { let q = 1; for (let i = Math.max(0, k - f(0.1)); i <= Math.min(n - 1, k + f(0.1)); i++) q = Math.min(q, W.q[i]); return q > 0.35 && v < 9 ? v : NaN; }) : null;
  const cen = blind ? null : centred(C, an, good.map(r => ({ t0: J.t0 + r.a / F, t1: J.t0 + r.b / F, side: alt || mixed ? Math.sign(r.dir) : 1, mk: r.mk, tail: r.tail })), ex, only), arms = armsOf(an); if (cen) cen.run = row;   // 회가 모자라면 어림값
  const need = (C.need || needReps(B ? B.turn / F : 0, !!lift)) * (alt ? 2 : 1);   // 번갈아 하면 스윙마다 센다. 중심화 %는 좌우 한 번씩을 한 바퀴로 본다
  return { F, n, i0, i1, t0: J.t0, an, cen, need, least: alt ? 4 : 3, short: good.length < (alt ? 4 : 3), asp, sc, cm, T, H, legs, square, skew, side, view: seenView, turned: seenView !== view, alt, B, lift, P, arm, head, sho, hip, ank, ang, span, trails: use, hands: hangs(raw, lost, arm, sc, H, F), allEven, blind, quiet: !cen && !blind && arms.reason === 'still', by: arms.joint, main: main.j, sp, hgt, felt, pull: W && W.pull, R: J.R, W, reps, good, mids, fix, C, one, both, dim, sight, gap, lost, enough: C.ok && C.pct != null };
}
