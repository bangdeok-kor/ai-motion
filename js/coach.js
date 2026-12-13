// coach.js — 종목별 점검표. 영상에서 잰 값(metrics.js · physics.js)을 종목마다 정한 기준과 견줘 점수와 「다음엔 이렇게」를 낸다.
// 기준 문장은 힘의집 백과(himuzip.com/wiki)의 글에서 가져왔고, 숫자 문턱은 시험 기준이다(README 「점검표」).
// 몸의 관절만 본다. 방망이 자체(핸들 방향 · 그립)는 재지 못한다. 건강이나 부상을 판단하지 않는다.
import { quantile, median } from './metrics.js';

const fin = Number.isFinite;
const VIS = 0.5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// 좋은 쪽 문턱 good에서 1점, 나쁜 쪽 문턱 bad에서 0점, 사이는 곧은 선
const lin = (x, good, bad) => (fin(x) ? clamp((x - bad) / (good - bad), 0, 1) : NaN);
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const sdOf = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };

export const EXERCISES = ['cbell', 'meel', 'mace', 'iclub', 'ksnatch', 'kjerk'];
// [점검 id, 배점]
const PLAN = {
  // 메이스벨은 던지기(2박자)라 머리 · 척추가 기우는 것은 감점하지 않는다
  mace: [['tempo', 30], ['elbowHigh', 25], ['flow', 20], ['fade', 15], ['steady', 10]],
  // 페르시안밀은 들어 올리기(4박자)라 몸의 수직축을 본다
  meel: [['tempo', 25], ['upright', 20], ['small', 20], ['hipTurn', 10], ['shift', 10], ['sides', 15]],
  // 인디언클럽은 몸통을 고정하고 팔만 쓴다
  iclub: [['round', 25], ['flow', 25], ['upright', 15], ['sway', 15], ['pair', 20]],
  cbell: [['elbow', 30], ['tempo', 25], ['upright', 20], ['fade', 25]],
  ksnatch: [['lock', 30], ['tempo', 30], ['fade', 25], ['sway', 15]],
  kjerk: [['lock', 35], ['tempo', 30], ['fade', 20], ['sway', 15]],
};

// 손목이 어깨 가운데에서 얼마나 떨어져 움직였나(몸통 길이 = 1)
function wristPath(an, id) {
  const X = [], Y = [];
  for (const { p } of an.frames) {
    if (!p || p[id][2] < VIS || p[11][2] < VIS || p[12][2] < VIS) continue;
    X.push((p[id][0] - (p[11][0] + p[12][0]) / 2) * an.asp / an.torso);
    Y.push((p[id][1] - (p[11][1] + p[12][1]) / 2) / an.torso);
  }
  return { X, Y };
}
function corr(a, b) {
  const A = [], B = [];
  a.forEach((x, i) => { if (fin(x) && fin(b[i])) { A.push(x); B.push(b[i]); } });
  if (A.length < 10) return NaN;
  const ma = mean(A), mb = mean(B);
  let s = 0, sa = 0, sb = 0;
  A.forEach((x, i) => { s += (x - ma) * (B[i] - mb); sa += (x - ma) ** 2; sb += (B[i] - mb) ** 2; });
  return sa > 0 && sb > 0 ? s / Math.sqrt(sa * sb) : NaN;
}

// 점검마다 { v: 잰 값, s: 0~1 점수 }. 못 재면 s = NaN
function measure(an) {
  const R = an.reps, ph = an.ph || {}, rows = (ph.reps || []).filter(r => fin(r.hand));
  const M = {};
  // 박자: 회차 시간이 얼마나 고른가(%)
  const cv = R.ok && R.used >= 2 ? R.cv : NaN;
  M.tempo = { v: cv, s: lin(cv, 6, 25) };
  // 회차마다 손 최고 속도가 얼마나 고른가(%)
  const hs = rows.slice(1).map(r => r.hand);
  const hcv = hs.length >= 3 ? sdOf(hs) / mean(hs) * 100 : NaN;
  M.steady = { v: hcv, s: lin(hcv, 6, 25) };
  // 뒤로 갈수록 느려지나: 앞 절반과 뒤 절반의 손 최고 속도(%)
  let fade = NaN;
  if (hs.length >= 4) { const h = hs.length >> 1, a = mean(hs.slice(0, h)), b = mean(hs.slice(-h)); fade = a > 0 ? (a - b) / a * 100 : NaN; }
  M.fade = { v: fade, s: lin(fade, 5, 30) };
  // 무게중심 좌우 폭 ÷ 발 폭
  const st = ph.ok && ph.stats ? ph.stats.com : null;
  const sway = st && st.foot > 0 ? st.side / st.foot : NaN;
  M.sway = { v: sway * 100, s: lin(sway, 0.35, 1.0) };
  // 체중 이동: 무게중심이 좌우로 오가는 폭 ÷ 발 폭(있어야 좋다)
  M.shift = { v: sway * 100, s: lin(sway, 0.12, 0.02) };
  // 몸통 기울기(도)
  M.upright = { v: an.leanMax, s: lin(an.leanMax, 6, 25) };
  // 손 궤적 크기와 원에 가까운 정도
  const paths = [wristPath(an, 15), wristPath(an, 16)].filter(w => w.X.length >= 20);
  const ext = paths.map(w => Math.hypot(quantile(w.X, 0.95) - quantile(w.X, 0.05), quantile(w.Y, 0.95) - quantile(w.Y, 0.05)));
  const size = ext.length ? mean(ext) : NaN;
  M.small = { v: size, s: lin(size, 1.6, 3.2) };
  const rounds = paths.map(w => {
    const cx = median(w.X), cy = median(w.Y), r = w.X.map((x, i) => Math.hypot(x - cx, w.Y[i] - cy)), m = mean(r);
    return m > 0.15 ? 1 - sdOf(r) / m : NaN;
  }).filter(fin);
  const round = rounds.length ? mean(rounds) : NaN;
  M.round = { v: round * 100, s: lin(round, 0.75, 0.4) };
  // 멈칫거림: 손이 평소 속도의 1/4 아래로 느려진 시간의 비율(%)
  let stall = NaN;
  if (ph.hand) {
    const fr = ['l', 'r'].map(k => { const v = ph.hand[k].filter(fin); if (v.length < 20) return NaN; const m = median(v); return m > 0.3 ? v.filter(x => x < m / 4).length / v.length * 100 : NaN; }).filter(fin);
    if (fr.length) stall = mean(fr);
  }
  M.flow = { v: stall, s: lin(stall, 4, 25) };
  // 두 팔이 같이 가나: 두 손 높이가 같이(또는 번갈아) 움직이는 정도
  const ly = an.frames.map(({ p }) => (p && p[15][2] >= VIS ? p[15][1] : NaN)), ry = an.frames.map(({ p }) => (p && p[16][2] >= VIS ? p[16][1] : NaN));
  let pair = Math.abs(corr(ly, ry));
  if (!fin(pair) || pair < 0.5) {   // 번갈아 돌리면 반 박자 밀려 있다: 밀어 보며 가장 잘 맞는 값
    const lag = R.ok && fin(R.period) ? Math.round(R.period * 15 / 2) : 0;
    for (let d = 1; d <= lag + 2; d++) { const c = Math.abs(corr(ly.slice(d), ry)); if (fin(c) && !(c <= pair)) pair = c; }
  }
  M.pair = { v: pair * 100, s: lin(pair, 0.8, 0.3) };
  // 좌우 손 최고 속도 차이(%)
  const hm = ph.handMax || {};
  const sides = fin(hm.l) && fin(hm.r) && Math.max(hm.l, hm.r) > 0 ? Math.abs(hm.l - hm.r) / Math.max(hm.l, hm.r) * 100 : NaN;
  M.sides = { v: sides, s: lin(sides, 8, 35) };
  // 골반 회전: 정면에서 본 골반 폭이 줄어드는 정도(%)
  const hw = an.frames.map(({ p }) => (p && p[23][2] >= VIS && p[24][2] >= VIS ? Math.abs(p[23][0] - p[24][0]) : NaN)).filter(fin);
  const turn = hw.length >= 20 && quantile(hw, 0.95) > 0 ? (1 - quantile(hw, 0.05) / quantile(hw, 0.95)) * 100 : NaN;
  M.hipTurn = { v: turn, s: lin(turn, 18, 4) };
  // 팔꿈치: 가장 많이 접혔을 때 각도가 90°에서 얼마나 먼가
  const el = ['lElbow', 'rElbow'].map(k => an.joints[k]).filter(j => j && j.cov >= 0.4 && fin(j.lo)).map(j => j.lo);
  const elbow = el.length ? mean(el) : NaN;
  M.elbow = { v: elbow, s: lin(Math.abs(elbow - 90), 15, 50) };
  // 등 뒤로 넘길 때 팔꿈치가 어깨보다 얼마나 높이 들리나(몸통 길이 = 1, 더 높은 쪽 팔의 위쪽 5%)
  const eh2 = [[13, 11], [14, 12]].map(([e, sh]) => { const d = an.frames.map(({ p }) => (p && p[e][2] >= VIS && p[sh][2] >= VIS ? (p[sh][1] - p[e][1]) / an.torso : NaN)).filter(fin); return d.length >= 20 ? quantile(d, 0.95) : NaN; }).filter(fin);
  const up = eh2.length ? Math.max(...eh2) : NaN;
  M.elbowHigh = { v: up * 100, s: lin(up, 0.3, 0) };
  // 머리 위 고정: 팔꿈치가 가장 펴졌을 때 각도(더 펴진 쪽 팔)
  const eh = ['lElbow', 'rElbow'].map(k => an.joints[k]).filter(j => j && j.cov >= 0.4 && fin(j.hi)).map(j => j.hi);
  const lock = eh.length ? Math.max(...eh) : NaN;
  M.lock = { v: lock, s: lin(lock, 170, 140) };
  return M;
}

export function coach(an, ex) {
  if (!an || !PLAN[ex]) return null;
  const M = measure(an), R = an.reps;
  const checks = PLAN[ex].map(([id, max]) => ({ id, max, v: M[id].v, s: M[id].s, ok: fin(M[id].s), pts: fin(M[id].s) ? Math.round(M[id].s * max) : 0 }));
  const live = checks.filter(c => c.ok), full = live.reduce((s, c) => s + c.max, 0);
  const out = { ex, checks, valid: live.length, score: NaN, pace: R.ok && R.mean > 0 ? 60 / R.mean : NaN, reps: [] };
  // 절반 넘게 재야 점수를 낸다(못 잰 항목은 빼고 100점으로 맞춘다)
  if (full >= 50) out.score = Math.round(live.reduce((s, c) => s + c.s * c.max, 0) / full * 100);
  // 회차별: 박자(그 회차 시간이 가운데 값과 얼마나 같은가) 60 + 손 속도(가운데 값과 얼마나 같은가) 40
  const rows = (an.ph && an.ph.reps) || [];
  const durs = rows.map(r => r.dur).filter(fin), hands = rows.map(r => r.hand).filter(fin);
  if (durs.length >= 2) {
    const md = median(durs), mh = hands.length ? median(hands) : NaN;
    out.reps = rows.map(r => {
      if (!fin(r.dur)) return { n: r.n, score: NaN };
      const a = lin(Math.abs(r.dur - md) / md, 0.05, 0.4), b = fin(r.hand) && mh > 0 ? lin(Math.abs(r.hand - mh) / mh, 0.05, 0.4) : NaN;
      return { n: r.n, score: Math.round((fin(b) ? a * 0.6 + b * 0.4 : a) * 100) };
    });
  }
  // 다음엔 이렇게: 점수가 낮은 순으로 두 개(배점의 70% 아래만)
  out.cues = live.filter(c => c.s < 0.7).sort((a, b) => a.s - b.s).slice(0, 2).map(c => c.id);
  out.best = live.length ? live.slice().sort((a, b) => b.s - a.s)[0].id : null;
  return out;
}
