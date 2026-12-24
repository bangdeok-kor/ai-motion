// center.js — 회차 찾기와 「중심화 %」.
// 중심화 = 세 가지를 함께 본 값(기하평균): 축(몸 가운데가 제자리에 있나) · 궤적(한 회 한 회가 같은 길을 가나) · 리듬(같은 박자로 이어지나).
// 손목 점만 본다. 방망이 자체는 재지 못한다. 2D 화면에서 어림한 값이고, 건강이나 부상을 판단하지 않는다.
// 100%의 기준은 힘의집 시연 영상에서 잰 값이다(아래 REF, 임시 기준). 기준이 바뀌면 STANDARD 이름도 바꾼다.
import { FPS, ok, mid, mean, median, quantile, fillGaps, detrend, movavg, period, analyze } from './metrics.js?v=14';

export const STANDARD = 'himuzip-2026.12a';
// 저크 · 스내치는 세계 정상급 선수의 경기 영상이 기준이다. 기준이 다른 기록끼리는 견주지 않는다
export const stdOf = ex => (ex === 'kjerk' || ex === 'ksnatch' ? 'athlete-2026.12' : STANDARD);
export const MIN_REPS = 8;      // 이보다 적으면 %를 내지 않는다(연습 기록)
export const STEP = 5;          // %는 5 단위로 끊는다
export const NOISE = 10;        // 지난번과 이만큼은 달라야 「올랐어요 · 내렸어요」라고 한다(그 아래는 「비슷함」)
export const NP = 32;           // 한 회 궤적을 32점으로 고르게 다시 뽑는다
const W8 = { axis: 0.2, path: 0.45, rhythm: 0.35 };   // 축은 근거가 약해 가볍게 본다

const fin = Number.isFinite;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lin = (x, good, bad) => (fin(x) ? clamp((bad - x) / (bad - good), 0, 1) : NaN);
const rms = a => Math.sqrt(mean(a.map(x => x * x)));

// 기준값 [100%가 되는 값, 0%가 되는 값].
// 저크 · 스내치(athlete-2026.12): 100% 쪽은 세계 정상급 선수 두 명의 경기에서 재어 나온 값이다(마지막 힘내기 구간은 뺐다. 잰 값은 README 「표준 선수」).
// 나머지는 임시 기준이다(himuzip-2026.12a): 100% 쪽은 힘의집 코치가 뒤에서 찍은 영상 다섯 개(메이스벨 · 페르시안밀 · 인디언클럽, 2026-12)에서 가장 고르게 나온 값 언저리,
// 0% 쪽은 처음 하는 사람 영상이 모이기 전까지 그 값의 대여섯 배로 둔 값이다. 그 다섯 영상은 지금 70~90% 사이로 나온다.
// 기준 영상이 오면 다시 맞추고 STANDARD 이름을 바꾼다. 자세 모델이 바뀌어도 다시 맞춘다.
// 다른 종목도 세계 대회 수준 선수의 영상으로 기준을 넓힌다: 그 영상을 같은 계산으로 재서, 나온 값을 아래 REF의 그 종목 칸에 넣고 stdOf에 이름을 더하면 된다.
export const REF = {
  def: { sway: [0.02, 0.14], path: [0.07, 0.45], time: [4, 30], prof: [0.30, 1.00] },
  // 인디언클럽은 팔의 길이 작아(몸통 길이의 0.2~0.3) 같은 흔들림도 비율로는 크게 잡힌다
  iclub: { path: [0.12, 0.55] },
  mace: {}, meel: {}, cbell: {}, free: {},
  // 스내치는 팔의 길이 커서(엉덩이 뒤 → 머리 위) 같은 흔들림도 비율로는 작게 잡힌다. 저크는 두 번 앉았다 서므로 몸 가운데가 더 움직인다
  ksnatch: { sway: [0.028, 0.16], path: [0.04, 0.30], time: [3.2, 25], prof: [0.40, 1.00] },
  kjerk: { sway: [0.05, 0.22], path: [0.07, 0.40], time: [5, 30], prof: [0.45, 1.10] },
};
// %를 내는 데 필요한 회차. 한 회가 2.5초 넘는 느린 동작(좌우 한 번씩이 1회인 메이스벨 등)은 30초에 8회가 안 들어가 6회로, 케틀벨을 드는 종목(lift)에서 4초가 넘으면(저크) 5회로 본다
export const needReps = (per, lift) => (lift && per >= 4 ? 5 : per >= 2.5 ? 6 : MIN_REPS);
const refOf = ex => ({ ...REF.def, ...(REF[ex] || {}) });

// ---------- 팔의 길: 어깨 가운데 기준, 몸통 길이 = 1 ----------
// 손목을 따라간다. 뒤에서 찍으면 손목이 몸에 가려지는 때가 많아, 그럴 땐 늘 보이는 팔꿈치를 따라간다(결과에 어느 점인지 적는다).
const JOINT = { wrist: { l: 15, r: 16, still: 0.25 }, elbow: { l: 13, r: 14, still: 0.12 } };
function track(an, id) {
  const P = an.frames.map(({ p }) => (p && ok(p, id) && ok(p, 11) && ok(p, 12)
    ? [(p[id][0] - (p[11][0] + p[12][0]) / 2) * an.asp / an.torso, (p[id][1] - (p[11][1] + p[12][1]) / 2) / an.torso] : null));
  return fill(P, Math.round(0.4 * FPS));
}
function fill(P, maxGap) {
  const X = fillGaps(P.map(q => (q ? q[0] : NaN)), maxGap), Y = fillGaps(P.map(q => (q ? q[1] : NaN)), maxGap);
  return X.map((x, i) => (fin(x) && fin(Y[i]) ? [x, Y[i]] : null));
}
const cover = P => P.filter(Boolean).length / Math.max(1, P.length);
function boxOf(P) {
  const V = P.filter(Boolean);
  if (V.length < FPS) return null;
  const xs = V.map(q => q[0]), ys = V.map(q => q[1]);
  const bx = [quantile(xs, 0.03), quantile(xs, 0.97)], by = [quantile(ys, 0.03), quantile(ys, 0.97)];
  return { bx, by, size: Math.hypot(bx[1] - bx[0], by[1] - by[0]) };
}
const sizeOf = P => { const b = boxOf(P); return b ? b.size : 0; };

// 두 손이 한 도구를 같이 잡았나: 둘 다 보인 장에서 두 손목 사이가 늘 가깝다
function gripTrack(L, R) {
  const d = [];
  L.forEach((a, i) => { const b = R[i]; if (a && b) d.push(Math.hypot(a[0] - b[0], a[1] - b[1])); });
  if (d.length < 0.7 * L.length || !(quantile(d, 0.8) < 0.5)) return null;
  return L.map((a, i) => { const b = R[i]; return a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null; });
}

// 오르내림 세기: 아래 문턱(30%) 밑으로 내려갔다가 위 문턱(70%)을 넘으면 한 번, 시각은 가운데(50%)를 지난 때.
// 문턱은 앞뒤 1.5회 분량에서 다시 잡는다(동작이 점점 커지거나 작아져도 놓치지 않게). 거의 안 움직이는 구간은 세지 않는다.
function localCross(y, lag) {
  const n = y.length, h = Math.round(1.5 * lag), v = y.filter(fin);
  const g = quantile(v, 0.9) - quantile(v, 0.1);
  if (!(g > 0)) return [];
  const ev = [];
  let armed = false, cand = NaN;
  for (let i = 1; i < n; i++) {
    const a = y[i - 1], b = y[i];
    if (!fin(a) || !fin(b)) continue;
    const w = [];
    for (let k = Math.max(0, i - h); k <= Math.min(n - 1, i + h); k++) if (fin(y[k])) w.push(y[k]);
    if (w.length < 6) continue;
    w.sort((p, q) => p - q);
    const lo = w[Math.round(0.1 * (w.length - 1))], rg = w[Math.round(0.9 * (w.length - 1))] - lo;
    if (!(rg >= 0.35 * g)) { armed = false; cand = NaN; continue; }
    const L = lo + 0.3 * rg, M = lo + 0.5 * rg, H = lo + 0.7 * rg;
    if (b < L) { armed = true; cand = NaN; }
    if (armed && a < M && b >= M) cand = (i - 1) + (M - a) / (b - a);
    if (armed && fin(cand) && b >= H) { ev.push(cand); armed = false; cand = NaN; }
  }
  return ev;
}

// ---------- 회차 찾기 ----------
// 원을 그리는 동작은 「돈 각도」로 센다: 길의 가운데 둘레를 한 바퀴(2π) 돌 때마다 1회. 빠르기와 상관없다.
// 원이 아니면(위아래 · 좌우로 오가는 동작, 팔꿈치 길) 가장 크게 움직인 방향의 오르내림으로 센다.
// 1회 = 같은 자리로 돌아오기까지 한 바퀴. 좌우를 번갈아 하는 동작은 좌우 한 번씩이 1회다.
function cycles(P, t0, still) {
  const box = boxOf(P);
  if (!box || P.filter(Boolean).length < 3 * FPS) return null;
  const { bx, by, size } = box;
  if (!(size >= still)) return { kind: 'still', events: [], q: 0, size };
  const V = P.filter(Boolean), mx = mean(V.map(q => q[0])), my = mean(V.map(q => q[1]));
  let sxx = 0, sxy = 0, syy = 0;
  V.forEach(q => { sxx += (q[0] - mx) ** 2; sxy += (q[0] - mx) * (q[1] - my); syy += (q[1] - my) ** 2; });
  const th = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(th), uy = Math.sin(th);
  const s1 = detrend(P.map(q => (q ? (q[0] - mx) * ux + (q[1] - my) * uy : NaN)));
  const pr = period(s1);
  // 돈 각도
  const cx = (bx[0] + bx[1]) / 2, cy = (by[0] + by[1]) / 2, rMin = 0.12 * size;
  const u = new Array(P.length).fill(NaN);
  let prev = NaN, acc = 0, first = -1;
  P.forEach((q, i) => {
    if (!q) { prev = NaN; return; }
    const dx = q[0] - cx, dy = q[1] - cy;
    if (Math.hypot(dx, dy) >= rMin) {   // 가운데 가까이에서는 각도를 믿지 않는다
      const a = Math.atan2(dy, dx);
      if (fin(prev)) { let d = a - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; acc += d; }
      prev = a;
      if (first < 0) first = i;
    }
    if (first >= 0) u[i] = acc;
  });
  const turns = Math.abs(acc) / (2 * Math.PI), expect = pr ? (P.length / FPS) / (pr.lag / FPS) : 0;
  const round = turns >= 2 && pr && pr.r >= 0.3 && turns >= 0.7 * expect && turns <= 1.4 * expect;
  let events = [];
  if (round) {
    // 늘 같은 자리(길의 가장 아래쪽)를 지날 때를 그 회의 시작으로 찍는다
    const sg = acc >= 0 ? 1 : -1, a0 = Math.atan2(P[first][1] - cy, P[first][0] - cx);
    let need = sg * (Math.PI / 2 - a0);
    while (need < 0) need += 2 * Math.PI;
    while (need >= 2 * Math.PI) need -= 2 * Math.PI;
    let top = 0, k = 0, pi = first;
    for (let i = first + 1; i < P.length; i++) {
      if (!fin(u[i])) continue;
      const m = sg * (u[i] - u[first]);
      if (m <= top) continue;
      while (need + 2 * Math.PI * k <= m) {
        const f = clamp((need + 2 * Math.PI * k - top) / (m - top), 0, 1);
        events.push(pi + (i - pi) * f); k++;
      }
      top = m; pi = i;
    }
  } else if (pr && pr.r >= 0.3) {
    events = localCross(movavg(s1, Math.max(1, Math.round(pr.lag / 8)) | 1), pr.lag);
  }
  const out = [], gap = pr ? 0.5 * pr.lag : 0.4 * FPS;
  for (const e of events) if (!out.length || e - out[out.length - 1] >= gap) out.push(e);
  return { kind: round ? 'circle' : 'line', events: out.map(e => t0 + e / FPS), q: (round ? 1 : pr ? pr.r : 0) * cover(P), size, r: pr ? pr.r : 0 };
}

// 회차 번호 매기기: 사이가 두 배쯤 벌어진 곳은 한 회를 못 본 것으로 보고 가운데에 빈 회차를 넣는다(그 회는 길 · 박자를 따지지 않는다)
function indexEvents(ev) {
  const P = median(ev.slice(1).map((e, i) => e - ev[i])), out = [{ t: ev[0], g: false }];
  for (let i = 1; i < ev.length; i++) {
    const k = clamp(Math.round((ev[i] - ev[i - 1]) / P), 1, 3);
    for (let j = 1; j < k; j++) out.push({ t: ev[i - 1] + (ev[i] - ev[i - 1]) * j / k, g: true });
    out.push({ t: ev[i], g: false });
  }
  return out;
}

// 한 회(장 a~b)의 길을 NP점으로. 60% 넘게 보인 회차만. mk = 점마다 놓을 자리(0~1, lift.js). 없으면 시간을 고르게 나눈다
function resample(P, a, b, mk) {
  const seg = P.slice(a, b + 1);
  if (seg.length < 5 || seg.filter(Boolean).length < 0.6 * seg.length) return null;
  const F = fill(seg, seg.length);
  let i0 = F.findIndex(Boolean), i1 = F.length - 1;
  while (i1 > 0 && !F[i1]) i1--;
  for (let i = 0; i < i0; i++) F[i] = F[i0];
  for (let i = i1 + 1; i < F.length; i++) F[i] = F[i1];
  const out = [];
  for (let m = 0; m < NP; m++) {
    const x = (mk ? mk[m] : m / (NP - 1)) * (F.length - 1), i = Math.floor(x), f = x - i, A = F[i], B = F[Math.min(i + 1, F.length - 1)];
    out.push([A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]);
  }
  return out;
}
const speedOf = pts => pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]));

// 한 점(한쪽 팔, 또는 두 손이 같이 잡은 도구)의 회차별 길. 회차 경계 E는 모든 점이 같이 쓴다
function trackRows(tr, E, an) {
  const P = tr.P, idx = t => clamp(Math.round((t - an.t0) * FPS), 0, P.length - 1), rows = [];
  for (let k = 0; k + 1 < E.length; k++) {
    const a = idx(E[k].t), b = idx(E[k + 1].t), guess = E[k].g || E[k + 1].g;
    rows.push({ k, a, b, guess, pts: resample(P, a, b, E[k].mk), dev: NaN, pdev: NaN });
  }
  const live = rows.filter(r => r.pts && !r.guess);
  let tmpl = null, size = NaN;
  if (live.length >= 3) {
    tmpl = [];
    for (let m = 0; m < NP; m++) tmpl.push([median(live.map(r => r.pts[m][0])), median(live.map(r => r.pts[m][1]))]);
    const xs = tmpl.map(q => q[0]), ys = tmpl.map(q => q[1]);
    size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    // 한 회 안의 빠르기 흐름(그 회의 평균 빠르기 = 1)
    live.forEach(r => { const s = speedOf(r.pts), m = mean(s); r.sp = m > 0 ? s.map(x => x / m) : null; });
    const sp = live.filter(r => r.sp), prof = sp.length >= 3 ? sp[0].sp.map((_, m) => median(sp.map(r => r.sp[m]))) : null;
    for (const r of live) {
      r.dev = size > 0.6 * JOINT[tr.joint].still ? mean(r.pts.map((q, m) => Math.hypot(q[0] - tmpl[m][0], q[1] - tmpl[m][1]))) / size : NaN;
      r.pdev = prof && r.sp ? rms(r.sp.map((x, m) => x - prof[m])) : NaN;
    }
  }
  return { name: tr.name, joint: tr.joint, kind: tr.kind, rows, tmpl, size };
}

// ---------- 축: 몸 가운데가 회마다 같은 길을 되풀이하고 제자리를 지키는가 ----------
// 무거운 방망이는 몸이 같이 흔들리기 마련이라고 보고, 흔들림의 크기가 아니라 「매번 같은가」를 본다(만들면서 세운 기준).
// 골반 가운데와 어깨 가운데가 화면에서 지나간 길을 회차별로 겹쳐, 가운데 길에서 벗어난 정도(몸통 길이 = 1)를 잰다.
// 걸어 나가거나 자리를 옮기면 그만큼 벗어난 것으로 잡힌다.
function axisOf(an, EV) {
  const fr = an.frames, T = an.torso, idx = t => clamp(Math.round((t - an.t0) * FPS), 0, fr.length - 1);
  const pt = (i, j) => fill(fr.map(({ p }) => (p && ok(p, i) && ok(p, j) ? [(p[i][0] + p[j][0]) / 2 * an.asp / T, (p[i][1] + p[j][1]) / 2 / T] : null)), Math.round(0.4 * FPS));
  const a0 = idx(EV[0].t), b0 = idx(EV[EV.length - 1].t);
  const tracks = [pt(23, 24), pt(11, 12)].filter(P => cover(P.slice(a0, b0 + 1)) >= 0.6);
  if (!tracks.length) return { raw: NaN, devs: [] };
  const n = EV.length - 1, sum = new Array(n).fill(0), cnt = new Array(n).fill(0), means = [];
  tracks.forEach((P, ti) => {
    const rows = [];
    for (let k = 0; k < n; k++) rows.push(EV[k].g || EV[k + 1].g ? null : resample(P, idx(EV[k].t), idx(EV[k + 1].t), EV[k].mk));
    const live = rows.filter(Boolean);
    if (live.length < 3) return;
    const tmpl = [];
    for (let m = 0; m < NP; m++) tmpl.push([median(live.map(r => r[m][0])), median(live.map(r => r[m][1]))]);
    rows.forEach((r, k) => {
      if (!r) return;
      sum[k] += mean(r.map((q, m) => Math.hypot(q[0] - tmpl[m][0], q[1] - tmpl[m][1]))); cnt[k]++;
      if (!means[k]) means[k] = [mean(r.map(q => q[0])), mean(r.map(q => q[1]))];   // 골반 가운데(못 쓰면 어깨 가운데)
    });
  });
  const devs = sum.map((x, k) => (cnt[k] ? x / cnt[k] : NaN)), live = devs.filter(fin);
  // 처음 1/3과 끝 1/3 사이에 몸 가운데가 옮겨 간 거리
  const mm = means.filter(Boolean), h = Math.max(1, Math.floor(mm.length / 3));
  const avg = a => [mean(a.map(q => q[0])), mean(a.map(q => q[1]))];
  let drift = NaN;
  if (mm.length >= 3) { const A = avg(mm.slice(0, h)), B = avg(mm.slice(-h)); drift = Math.hypot(B[0] - A[0], B[1] - A[1]); }
  return { raw: live.length >= 3 ? median(live) : NaN, devs, drift };
}

// 따라갈 점 고르기: 손목이 내내 보이면 손목, 아니면 팔꿈치. 두 손이 한 도구를 같이 잡았으면 그 가운데 한 점. only = 도구를 쥔 손만 볼 때 'l' · 'r'
export function armsOf(an, only = '') {
  const W = { l: track(an, 15), r: track(an, 16) }, E = { l: track(an, 13), r: track(an, 14) };
  const wOK = s => cover(W[s]) >= 0.8, eOK = s => cover(E[s]) >= 0.6;
  const act = ['l', 'r'].filter(s => !only || s === only).filter(s => (eOK(s) && sizeOf(E[s]) >= JOINT.elbow.still) || (wOK(s) && sizeOf(W[s]) >= JOINT.wrist.still));
  const seen = { wl: cover(W.l), wr: cover(W.r), el: cover(E.l), er: cover(E.r) };
  if (!act.length) return { reason: Math.max(seen.el, seen.er, seen.wl, seen.wr) < 0.6 ? 'hidden' : 'still', seen, tracks: [] };
  const joint = act.every(wOK) ? 'wrist' : 'elbow';
  let tracks = act.filter(s => joint === 'wrist' || eOK(s)).map(s => ({ name: s, joint, P: (joint === 'wrist' ? W : E)[s] }));
  if (joint === 'wrist' && tracks.length === 2) { const G = gripTrack(W.l, W.r); if (G) tracks = [{ name: 'grip', joint, P: G }]; }
  return { reason: tracks.length ? '' : 'hidden', seen, joint, tracks };
}
// 쉬지 않고 이어진 가장 긴 줄. H = 회마다 { a, b }(장). 앞 회의 끝에서 바로 이어지지 않으면 그 사이에 쉰 것이다
export const unbroken = H => { const L = []; for (const h of H) { const p = L[L.length - 1]; if (p && h.a - p[p.length - 1].b <= 1) p.push(h); else L.push([h]); } return L.sort((a, b) => b.length - a.length)[0] || []; };
const score = (comp) => (['axis', 'path', 'rhythm'].every(k => fin(comp[k].s)) ? 100 * Math.exp(['axis', 'path', 'rhythm'].reduce((s, k) => s + W8[k] * Math.log(Math.max(0.02, comp[k].s)), 0)) : NaN);

// ---------- 어림값: 회 수가 모자란 영상 ----------
// 같은 쪽으로 한 회끼리 둘씩 짝지어 서로 벌어진 만큼을 잰다. √2로 나누면 「가운데 길에서 벗어난 거리」와 같은 눈금이 되고, 회가 적다고 작게 나오지 않는다.
// 다만 짧은 영상에는 길게 이어 갈 때 생기는 흐트러짐이 없다. 그래서 ROUGH_TOP까지만 채우고, 화면에도 어림이라고 적는다.
// segs = 회마다 { t0, t1, side }(번갈아 하면 side = 1 · -1), 좌우 한 번씩을 한 바퀴로 보는 자리는 두 회다
export const ROUGH_TOP = 90;
export function rough(an, segs, ex = 'free', only = '') {
  const none = { pctRaw: NaN, pct: null, comp: {}, n: segs.length }; if (!an || !an.frames.length || !(an.torso > 0) || an.poseFrac < 0.6 || segs.length < 3) return none;
  const { tracks } = armsOf(an, only), ref = refOf(ex), N = an.frames.length, idx = t => clamp(Math.round((t - an.t0) * FPS), 0, N - 1), two = segs.some(s => s.side !== segs[0].side), pairs = [];
  segs.forEach((a, i) => segs.slice(i + 1).forEach((b, j) => { if (a.side === b.side) pairs.push([i, i + 1 + j]); })); if (pairs.length < 2 || !tracks.length) return none;
  const gapOf = R => pairs.map(([i, j]) => (R[i] && R[j] ? mean(R[i].map((q, m) => Math.hypot(q[0] - R[j][m][0], q[1] - R[j][m][1]))) / Math.SQRT2 : NaN)).filter(fin), cut = P => segs.map(s => resample(P, idx(s.t0), idx(s.t1), s.mk));
  // 궤적과 한 회 안의 빠르기 흐름
  const path = [], prof = []; for (const t of tracks) { const R = cut(t.P), size = median(R.filter(Boolean).map(r => Math.hypot(...[0, 1].map(d => Math.max(...r.map(q => q[d])) - Math.min(...r.map(q => q[d])))))); if (!(size > 0.6 * JOINT[t.joint].still)) continue; path.push(...gapOf(R).map(d => d / size)); const S = R.map(r => { if (!r) return null; const s = speedOf(r), m = mean(s); return m > 0 ? s.map(x => x / m) : null; }); prof.push(...pairs.map(([i, j]) => (S[i] && S[j] ? rms(S[i].map((x, m) => x - S[j][m])) / Math.SQRT2 : NaN)).filter(fin)); }
  // 축: 골반 가운데 · 어깨 가운데. 자리를 옮겨 갔으면 그만큼 벌어진다
  const fr = an.frames, T = an.torso, pt = (i, j) => fill(fr.map(({ p }) => (p && ok(p, i) && ok(p, j) ? [(p[i][0] + p[j][0]) / 2 * an.asp / T, (p[i][1] + p[j][1]) / 2 / T] : null)), Math.round(0.4 * FPS)), axis = [pt(23, 24), pt(11, 12)].flatMap(P => gapOf(cut(P)));
  // 박자: 같은 쪽 회의 걸린 시간이 서로 얼마나 다른가. 시작 시각의 어긋남으로 바꾸면(×.627) 위 centering의 눈금과 같다
  // 마지막 회는 다음 회를 들지 않았으니 걸린 시간을 모른다(tail). 박자에서는 뺀다
  const dur = segs.map(s => (s.tail ? NaN : s.t1 - s.t0)), per = median(dur.filter(fin)) * (two ? 2 : 1), gapT = pairs.map(([i, j]) => Math.abs(dur[i] - dur[j])).filter(fin), jit = gapT.length ? 62.7 * mean(gapT) / per : NaN;
  const ra = median(axis), rp = median(path), rf = median(prof), sT = lin(jit, ...ref.time), sP = lin(rf, ...ref.prof), comp = { axis: { s: lin(ra, ...ref.sway), raw: ra }, path: { s: lin(rp, ...ref.path), raw: rp }, rhythm: { s: fin(sP) ? 0.6 * sT + 0.4 * sP : sT, jit, prof: rf, sT, sP } }, pctRaw = score(comp);
  return { n: segs.length, comp, pctRaw, pct: fin(pctRaw) ? clamp(Math.round(pctRaw / STEP) * STEP, 0, ROUGH_TOP) : null };
}

// 결과 화면에 적는 중심화 { pct, guess(어림인가), n, run(쉬지 않고 이어진 회), comp }: 회가 넉넉하면 아래 centering의 값, 모자라면 어림값. 못 내면 null
export const TOP = 99;   // 다 찼다고 하지 않는다
// 가장 덜 찬 하나만 코치만큼 차면 몇 %인가: { low, to } · 5% 넘게 오르지 않으면 null
export function liftOf(q) { const K = ['axis', 'path', 'rhythm'], low = K.reduce((a, k) => (q.comp[k].s < q.comp[a].s ? k : a)), s = score({ ...q.comp, [low]: { s: 1 } }), to = Math.min(q.guess ? ROUGH_TOP : TOP, STEP * Math.round(s / STEP)); return fin(s) && to - q.pct >= STEP ? { low, to } : null; }
export function centred(C, an, segs, ex, only = '') {
  if (C && C.ok && C.pct != null) return { pct: Math.min(TOP, C.pct), guess: false, n: segs.length, comp: C.comp };
  const q = rough(an, segs, ex, only); return q.pct == null ? null : { pct: q.pct, guess: true, n: q.n, comp: q.comp };
}
// 뒤에서 찍은 메이스벨(swing.js가 이미 읽은 세트들): 세트마다 재어 스윙 수로 평균한다. 저장해 둔 결과와 예시도 같은 숫자로 다시 잰다
export function ofSwings(sets, ex = 'mace') {
  const L = sets.map(({ A }) => {
    const st = Math.max(1, Math.round(A.F / FPS)), fr = []; for (let k = 0; k < A.n; k += st) { const p = Array.from({ length: 33 }, () => [0, 0, 0]); for (const j in A.P[k]) p[j] = [...A.P[k][j], A.arm && A.arm[j] ? A.arm[j][k] : 1]; fr.push({ t: k / A.F, p }); }
    const an = analyze(fr, 1), ok1 = h => h.whole !== false, segs = A.hearts.filter(ok1).map(h => ({ t0: h.a / A.F, t1: h.b / A.F, side: A.alt ? Math.sign(h.dir) : 1 })), H = unbroken(A.hearts).filter(ok1); if (segs.length < 3) return null; if (!H.length) return rest1(null);
    function rest1(C) { const q = centred(C, an, segs, ex); if (q) q.run = H.length; return q; }
    const one = A.alt ? H.filter(h => (h.dir > 0) === (H[0].dir > 0)) : H, end = H[H.length - 1], cuts = one.map(h => h.a / A.F).concat(A.alt && one[one.length - 1] === end ? [] : [end.b / A.F]);
    return rest1(cuts.length > needReps(median(cuts.slice(1).map((c, i) => c - cuts[i]))) ? centering(an, { ex, cuts }) : null);
  }).filter(Boolean), n = L.reduce((s, q) => s + q.n, 0); if (!n) return null;
  const avg = f => L.reduce((s, q) => s + q.n * f(q), 0) / n; return { pct: Math.round(avg(q => q.pct) / STEP) * STEP || 0, guess: L.some(q => q.guess), n, run: Math.max(...L.map(q => q.run)), comp: Object.fromEntries(['axis', 'path', 'rhythm'].map(k => [k, { s: avg(q => q.comp[k].s) }])) };
}

// ---------- 합치기 ----------
// opts: { ex, stage: { rep(한 회 초), m0(곡 시작, 영상 시각) } | null, cuts: 회가 나뉘는 시각들(도구 끝을 따라가 이미 나눴을 때), mk: 회마다 견줄 점의 자리(lift.js가 나눴을 때), only: 도구를 쥔 손 }
export function centering(an, opts = {}) {
  const ex = opts.ex || 'free', ref = refOf(ex);
  const base = { ok: false, reason: '', ex, standard: stdOf(ex), n: 0, pct: null, comp: {}, reps: [], hands: [] };
  if (!an || !an.frames.length || !(an.torso > 0) || an.poseFrac < 0.2) return { ...base, reason: 'nobody' };
  const got = armsOf(an, opts.only), { seen, joint } = got; let tracks = got.tracks;
  if (!tracks.length) return { ...base, reason: got.reason, seen };
  for (const tr of tracks) { const c = cycles(tr.P, an.t0, JOINT[joint].still) || { kind: 'none', events: [], q: 0 }; Object.assign(tr, { kind: c.kind, events: c.events, q: c.q }); }
  // 회차 경계는 되풀이가 가장 또렷한 점에서 잡아 모든 점이 같이 쓴다(같으면 오른쪽)
  const best = tracks.slice().sort((a, b) => b.q - a.q || (a.name === 'r' ? -1 : 1))[0];
  if (opts.cuts && opts.cuts.length > 2) { best.events = opts.cuts; for (const t of tracks) if (t.kind === 'none' || t.kind === 'still') t.kind = sizeOf(t.P) < JOINT[joint].still ? 'still' : 'line'; }
  // 되풀이를 못 찾았을 때: 팔이 거의 안 움직였으면(손목만 돌리는 동작 등) 「still」, 아니면 「few」
  if (best.events.length < 3) return { ...base, reason: tracks.every(t => t.kind === 'still') || sizeOf(best.P) < 2.5 * JOINT[joint].still ? 'still' : 'few', seen, joint };
  const EV = opts.mk ? best.events.map((t, i) => ({ t, g: false, mk: opts.mk[i] })) : indexEvents(best.events), per0 = median(best.events.slice(1).map((e, i) => e - best.events[i]));
  tracks = [best, ...tracks.filter(t => t !== best && t.kind !== 'still' && t.kind !== 'none')];
  const hands = tracks.map(tr => trackRows(tr, EV, an));
  // 박자: 회차 시작 시각을 회차 번호에 곧은 선으로 맞추고(기울기 = 자기 박자), 선에서 벗어난 정도를 본다
  const real = EV.map((e, i) => [i, e.t, e.g]).filter(x => !x[2]), slopes = [];
  for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) slopes.push((real[j][1] - real[i][1]) / (real[j][0] - real[i][0]));
  const per = median(slopes) || per0, icpt = median(real.map(x => x[1] - per * x[0]));
  const resOf = i => (EV[i].g ? NaN : EV[i].t - (icpt + per * i));
  const reps = [];
  for (let k = 0; k + 1 < EV.length; k++) {
    const devs = hands.map(h => h.rows[k].dev).filter(fin), pds = hands.map(h => h.rows[k].pdev).filter(fin);
    const dev = devs.length ? mean(devs) : NaN;
    reps.push({ n: k + 1, t0: EV[k].t, t1: EV[k + 1].t, dur: EV[k + 1].t - EV[k].t, guess: EV[k].g || EV[k + 1].g, dev, pdev: pds.length ? mean(pds) : NaN, res: resOf(k + 1), s: fin(dev) ? Math.round(lin(dev, ref.path[0], ref.path[1]) * 100) : NaN });
  }
  const n = reps.length;
  // 궤적
  const devs = reps.map(r => r.dev).filter(fin), pathRaw = devs.length >= 3 ? median(devs) : NaN;
  // 리듬: 회차 사이 박자(60%) + 한 회 안의 빠르기 흐름이 매번 같은가(40%)
  let jit = per > 0 ? rms(real.map(x => x[1] - (icpt + per * x[0]))) / per * 100 : NaN, stage = null;
  if (opts.stage && opts.stage.rep > 0) {
    // 북소리에 맞춰 찍었으면 「맞는 박자」는 북이다. 사람마다 한 회의 어디에서 박을 느끼는지 다르고 스피커도 조금 늦으니,
    // 늘 같은 만큼 어긋난 것(가운데 값)은 빼고, 북과 같은 간격으로 같은 자리에 오는지를 본다
    const P = opts.stage.rep, m0 = fin(opts.stage.m0) ? opts.stage.m0 : an.t0, ph = real.map(x => (x[1] - m0) / P), wrap = x => x - Math.round(x);
    let c = Math.atan2(ph.reduce((s, x) => s + Math.sin(2 * Math.PI * x), 0), ph.reduce((s, x) => s + Math.cos(2 * Math.PI * x), 0)) / (2 * Math.PI);
    c += median(ph.map(x => wrap(x - c)));
    const err = ph.map(x => wrap(x - c) * P);
    jit = rms(err) / P * 100;
    stage = { rep: P, m0: m0 + c * P, sync: c * P, own: per, drift: per > 0 ? (per - P) / P * 100 : NaN };
    real.forEach((x, j) => { if (x[0] > 0 && reps[x[0] - 1]) reps[x[0] - 1].res = err[j]; });
  }
  const pdevs = reps.map(r => r.pdev).filter(fin), profRaw = pdevs.length >= 3 ? median(pdevs) : NaN;
  const sT = lin(jit, ref.time[0], ref.time[1]), sP = lin(profRaw, ref.prof[0], ref.prof[1]);
  const rhythm = fin(sT) && fin(sP) ? 0.6 * sT + 0.4 * sP : sT;
  const ax = axisOf(an, EV);
  reps.forEach((r, k) => { r.adev = ax.devs[k]; });
  const comp = {
    axis: { s: lin(ax.raw, ref.sway[0], ref.sway[1]), raw: ax.raw, drift: ax.drift },
    path: { s: lin(pathRaw, ref.path[0], ref.path[1]), raw: pathRaw },
    rhythm: { s: rhythm, jit, prof: profRaw, sT, sP },
  };
  const pctRaw = score(comp);
  // 몸이 안 보인 장이 많으면 %를 내지 않는다
  const partial = an.poseFrac < 0.8, need = needReps(per, !!opts.mk), enough = n >= need && !partial;
  const out = {
    ...base, ok: true, n, enough, period: per, perMin: per > 0 ? 60 / per : NaN, kind: best.kind, joint, mode: best.name === 'grip' ? 'grip' : hands.length > 1 ? 'two' : 'one', main: best.name,
    comp, pctRaw, partial, need, pct: enough && fin(pctRaw) ? clamp(Math.round(pctRaw / STEP) * STEP, 0, 100) : null, reps, stage, seen,
    hands: hands.map(h => ({ name: h.name, joint: h.joint, kind: h.kind, tmpl: h.tmpl, size: h.size, rows: h.rows.map(r => ({ k: r.k, a: r.a, b: r.b, dev: r.dev, pts: r.pts })) })),
  };
  if (!fin(pctRaw)) out.reason = !fin(comp.axis.s) ? 'noAxis' : !fin(comp.path.s) ? 'noPath' : 'noRhythm';
  // 가장 같은 길 · 가장 벌어진 길
  const live = reps.filter(r => fin(r.dev));
  if (live.length >= 2) {
    out.best = live.slice().sort((a, b) => a.dev - b.dev)[0].n;
    out.worst = live.slice().sort((a, b) => b.dev - a.dev)[0].n;
  }
  // 몇 회부터 길이 벌어졌나: 앞쪽 회차들보다 뚜렷이 벌어진 채로 끝까지 간 첫 회차(4회차 뒤부터 본다)
  out.breakAt = 0;
  for (let i = 3; i < n - 1; i++) {
    const head = reps.slice(0, i).map(r => r.dev).filter(fin), tail = reps.slice(i).map(r => r.dev).filter(fin);
    if (head.length < 3 || tail.length < 2) continue;
    const mh = median(head);
    if (median(tail) > Math.max(1.6 * mh, mh + 0.04) && tail.filter(d => d > 1.3 * mh).length >= 0.75 * tail.length) { out.breakAt = i + 1; break; }
  }
  // 박자가 빨라졌나 · 느려졌나: 앞 절반과 뒤 절반의 한 회 시간
  const durs = reps.filter(r => !r.guess).map(r => r.dur), h = durs.length >> 1;
  out.tempo = h >= 2 ? (mean(durs.slice(-h)) - mean(durs.slice(0, h))) / mean(durs.slice(0, h)) * 100 : 0;
  out.fix = fixOf(out);
  return out;
}

// 「다음엔 이것 하나」: 셋 가운데 가장 낮은 것에서, 잰 값으로만 고른다
function fixOf(c) {
  const s = k => (fin(c.comp[k].s) ? c.comp[k].s : 2);
  const low = ['path', 'rhythm', 'axis'].sort((a, b) => s(a) - s(b))[0];
  if (c.partial) return { id: 'partial', low: null, args: [] };
  if (c.n < c.need) return { id: 'few', low: null, args: [c.n, c.need] };
  if (s(low) >= 0.85) return { id: 'allGood', low: null, args: [c.n] };
  if (low === 'path') return c.breakAt ? { id: 'pathBreak', low, args: [c.breakAt, c.breakAt - 1] } : { id: 'pathScatter', low, args: [c.worst || 0] };
  if (low === 'rhythm') {
    if (c.stage) return { id: Math.abs(c.stage.drift) > 4 ? (c.stage.drift < 0 ? 'stageFast' : 'stageSlow') : 'stageJitter', low, args: [] };
    if (c.tempo < -8) return { id: 'tempoFast', low, args: [] };
    if (c.tempo > 8) return { id: 'tempoSlow', low, args: [] };
    return c.comp.rhythm.sT <= c.comp.rhythm.sP || !fin(c.comp.rhythm.sP) ? { id: 'tempoJitter', low, args: [] } : { id: 'flowJitter', low, args: [] };
  }
  // 축: 자리를 옮겨 갔나, 흔들리는 길이 회마다 달랐나
  const a = c.comp.axis, live = c.reps.filter(r => fin(r.adev));
  if (fin(a.drift) && a.drift >= 0.08 && a.drift >= 1.5 * a.raw) return { id: 'axisDrift', low, args: [Math.round(a.drift * 100)] };
  return { id: 'axisScatter', low, args: [live.length ? live.slice().sort((x, y) => y.adev - x.adev)[0].n : 0] };
}

// 숫자 표(CSV)
export function toCSV(an, c) {
  const f = (x, d = 2) => (fin(x) ? x.toFixed(d) : '');
  const rows = [['# AI motion · centering', c.standard], ['# exercise', c.ex], ['# reps', c.n], ['# centering_pct', c.pct == null ? '' : c.pct],
    ['# axis', f(c.comp.axis.s * 100, 0)], ['# path', f(c.comp.path.s * 100, 0)], ['# rhythm', f(c.comp.rhythm.s * 100, 0)], [],
    ['rep', 'start_s', 'end_s', 'duration_s', 'path_gap', 'path_score', 'beat_offset_s']];
  for (const r of c.reps) rows.push([r.n, f(r.t0 - an.t0), f(r.t1 - an.t0), f(r.dur), f(r.dev, 3), fin(r.s) ? r.s : '', f(r.res, 3)]);
  return rows.map(r => r.join(',')).join('\n') + '\n';
}
