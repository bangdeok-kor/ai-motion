// game.js — 리듬 게임 판정. 한 회 한 회를 그 사람 자신의 박자 · 손 속도 · 손 궤적과 견줘
// PERFECT · EXCELLENT · GREAT · GOOD · ALMOST · BAD로 판정하고, 콤보 · 점수 · 등급을 낸다.
// 음악이 없으니 「맞는 박자」는 그 영상에서 고르게 나온 회차들의 가운데 값이다.
// 1회차는 멈춰 있다 시작하는 한 번이라 판정하지 않는다(READY).
import { median } from './metrics.js';

const fin = Number.isFinite;
const VIS = 0.5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lin = (x, good, bad) => (fin(x) ? clamp((x - bad) / (good - bad), 0, 1) : NaN);

export const TIERS = [
  // [이름, 회차 점수 하한, 점수, 콤보 이어짐]
  ['PERFECT', 95, 1000, true],
  ['EXCELLENT', 88, 900, true],
  ['GREAT', 78, 750, true],
  ['GOOD', 65, 550, true],
  ['ALMOST', 50, 300, false],
  ['BAD', 0, 100, false],
];
// 종목마다 무엇을 더 크게 보나: 박자 · 손 속도 · 손 궤적
const WEIGHTS = {
  mace: [0.5, 0.3, 0.2],    // 던지기: 박자가 먼저
  meel: [0.5, 0.2, 0.3],    // 4박자 들어 올리기: 박자와 궤적
  iclub: [0.3, 0.2, 0.5],   // 원: 궤적이 먼저
  cbell: [0.4, 0.3, 0.3],
  ksnatch: [0.4, 0.35, 0.25],
  kjerk: [0.45, 0.3, 0.25],
  none: [0.45, 0.3, 0.25],
};
const NP = 24;   // 한 회 궤적을 24점으로 고르게 다시 뽑는다

export function tierOf(score) { return TIERS.find(t => score >= t[1]) || TIERS[TIERS.length - 1]; }

// 한 손목의 궤적(어깨 가운데 기준, 몸통 길이 = 1)을 [a, b) 장 구간에서 NP점으로
function seg(an, id, a, b) {
  const pts = [];
  for (let i = a; i < b; i++) {
    const p = an.frames[i] && an.frames[i].p;
    if (!p || p[id][2] < VIS || p[11][2] < VIS || p[12][2] < VIS) { pts.push(null); continue; }
    pts.push([(p[id][0] - (p[11][0] + p[12][0]) / 2) * an.asp / an.torso, (p[id][1] - (p[11][1] + p[12][1]) / 2) / an.torso]);
  }
  if (pts.filter(Boolean).length < Math.max(6, pts.length * 0.6)) return null;
  // 빈 장은 앞뒤를 이어 채운다
  for (let i = 0; i < pts.length; i++) if (!pts[i]) {
    let j = i - 1, k = i + 1;
    while (j >= 0 && !pts[j]) j--;
    while (k < pts.length && !pts[k]) k++;
    pts[i] = j < 0 ? pts[k] : k >= pts.length ? pts[j] : [pts[j][0] + (pts[k][0] - pts[j][0]) * (i - j) / (k - j), pts[j][1] + (pts[k][1] - pts[j][1]) * (i - j) / (k - j)];
  }
  const out = [];
  for (let m = 0; m < NP; m++) {
    const x = m / (NP - 1) * (pts.length - 1), i = Math.floor(x), f = x - i, A = pts[i], B = pts[Math.min(i + 1, pts.length - 1)];
    out.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]);
  }
  return out;
}

export function judge(an, ex) {
  const R = an && an.reps, rows = an && an.ph && an.ph.reps;
  if (!R || !R.ok || !rows || rows.length < 3) return null;
  const ev = R.events, t0 = an.t0, idx = t => Math.round((t - t0) * 15);
  const W = WEIGHTS[ex] || WEIGHTS.none;
  // 판정할 회차: 2회차부터(걸린 시간이 있는 회차)
  const live = rows.filter(r => fin(r.dur));
  const P = median(live.map(r => r.dur)), H = median(live.map(r => r.hand).filter(fin));
  // 궤적 본(템플릿): 회차마다 뽑은 궤적의 점별 가운데 값. 두 손 따로
  const paths = rows.map((r, k) => (k ? [15, 16].map(id => seg(an, id, idx(ev[k - 1]), idx(ev[k]) + 1)) : [null, null]));
  const tmpl = [0, 1].map(w => {
    const all = paths.slice(1).map(p => p[w]).filter(Boolean);
    if (all.length < 2) return null;
    const T = [];
    for (let m = 0; m < NP; m++) T.push([median(all.map(a => a[m][0])), median(all.map(a => a[m][1]))]);
    const xs = T.map(q => q[0]), ys = T.map(q => q[1]);
    const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    return size > 0.2 ? { T, size } : null;
  });
  const out = { ex, period: P, reps: [], counts: Object.fromEntries(TIERS.map(t => [t[0], 0])), total: 0, maxCombo: 0, fullCombo: true, avg: NaN, grade: '' };
  let combo = 0;
  rows.forEach((r, k) => {
    if (!k) { out.reps.push({ n: r.n, t: ev[0], tier: 'READY', score: NaN, combo: 0, pts: 0, total: 0 }); return; }
    const beatErr = fin(r.dur) && P > 0 ? (r.dur - P) / P : NaN;
    const beat = lin(Math.abs(beatErr), 0.03, 0.35);
    const speed = fin(r.hand) && H > 0 ? lin(Math.abs(r.hand - H) / H, 0.04, 0.35) : NaN;
    const ds = [0, 1].map(w => {
      const a = paths[k][w], T = tmpl[w];
      if (!a || !T) return NaN;
      return a.reduce((s, q, m) => s + Math.hypot(q[0] - T.T[m][0], q[1] - T.T[m][1]), 0) / NP / T.size;
    }).filter(fin);
    const path = ds.length ? lin(Math.min(...ds), 0.06, 0.45) : NaN;
    let sw = 0, ss = 0;
    [beat, speed, path].forEach((x, i) => { if (fin(x)) { ss += x * W[i]; sw += W[i]; } });
    const score = sw > 0 ? Math.round(ss / sw * 100) : NaN;
    const T = tierOf(fin(score) ? score : 0);
    combo = T[3] ? combo + 1 : 0;
    if (!T[3]) out.fullCombo = false;
    out.maxCombo = Math.max(out.maxCombo, combo);
    const pts = T[2] + (combo > 1 ? 10 * Math.min(combo, 50) : 0);
    out.total += pts;
    out.counts[T[0]]++;
    out.reps.push({
      n: r.n, t: ev[k], tier: T[0], score, combo, pts, total: out.total,
      // 박자보다 빨랐나 느렸나(4% 넘게 벗어났을 때만)
      timing: fin(beatErr) && Math.abs(beatErr) > 0.04 ? (beatErr < 0 ? 'FAST' : 'SLOW') : '',
      parts: { beat, speed, path },
    });
  });
  const judged = out.reps.filter(x => fin(x.score));
  if (!judged.length) return null;
  out.avg = judged.reduce((s, x) => s + x.score, 0) / judged.length;
  out.grade = out.avg >= 93 ? 'S' : out.avg >= 85 ? 'A' : out.avg >= 75 ? 'B' : out.avg >= 60 ? 'C' : 'D';
  out.judged = judged.length;
  return out;
}
