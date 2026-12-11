// physics.js — 관절 좌표로 무게중심 · 지면을 누르는 힘 · 부위별 부하 · 손 속도를 어림한다.
// 카메라 한 대라 화면 판 안(좌우 · 위아래)의 2D만 다룬다. 앞뒤(카메라 쪽) 방향 힘은 빠진다.
// · 몸 마디 무게 비율 · 무게중심 자리: de Leva(1996) 남성 값(AI 스윙 연구실과 같은 표)
// · 속도 · 가속도: 가우스 무게 국소 2차 맞춤(장 간격이 고르지 않아도 된다, 연구실과 같은 방법)
// · 크기(m): 다리(없으면 팔) 화면 길이와 키(Drillis & Contini 비율, 안 넣으면 170cm)
// · 도구: 손 가까이 무게(케틀벨 · 덤벨 · 원판)는 두 손에 반씩 붙은 점으로 움직임까지 넣는다.
//   끝에 무게(메이스 · 클럽 · 밀 · 방망이)는 도구 머리를 못 따라가므로 무게(가만히 들고 있을 때 힘)만 더한다.
//   이때 몸통을 옆으로 꺾는 힘(골반 높이)에서는 뺀다(머리가 옆으로 얼마나 나가 있는지 모름).
//   (56kg 메이스벨을 손에 붙은 점으로 놓고 공을 직접 따라간 연구실 계산과 맞대니 평균은 같아도 시점이 맞지 않았다: r 0.27)
// · 마디가 제자리에서 도는 몫(관성 모멘트)은 뺀다
// 브라우저와 Node에서 같이 돈다(바깥 라이브러리 없음).
import { median, quantile } from './metrics.js';

export const G = 9.81;
const VIS = 0.5;
const fin = Number.isFinite;

// [이름, 몸무게 대비 비율, 시작점들, 끝점들, 시작 → 끝 사이 무게중심 자리]. 점이 둘이면 가운데
export const SEGS = [
  ['head', 0.0694, [7, 8], [7, 8], 0],          // 두 귀 가운데
  ['trunk', 0.4346, [11, 12], [23, 24], 0.4486],
  ['uarmL', 0.0271, [11], [13], 0.5772], ['uarmR', 0.0271, [12], [14], 0.5772],
  ['farmL', 0.0162, [13], [15], 0.4574], ['farmR', 0.0162, [14], [16], 0.4574],
  ['handL', 0.0061, [15], [19], 0.5], ['handR', 0.0061, [16], [20], 0.5],
  ['thighL', 0.1416, [23], [25], 0.4095], ['thighR', 0.1416, [24], [26], 0.4095],
  ['shankL', 0.0433, [25], [27], 0.4459], ['shankR', 0.0433, [26], [28], 0.4459],
  ['footL', 0.0137, [29], [31], 0.4415], ['footR', 0.0137, [30], [32], 0.4415],
];
const SI = Object.fromEntries(SEGS.map((s, i) => [s[0], i]));
const ARM = { L: ['uarmL', 'farmL', 'handL'], R: ['uarmR', 'farmR', 'handR'] };
const UPPER = ['head', 'trunk', ...ARM.L, ...ARM.R];
const ARM_FRAC = ARM.L.concat(ARM.R).reduce((s, k) => s + SEGS[SI[k]][1], 0);   // 두 팔 0.0988
const UPPER_FRAC = UPPER.reduce((s, k) => s + SEGS[SI[k]][1], 0);                // 골반 위 0.6028
// 이 점들이 다 보여야 그 장의 무게중심을 쓴다(어깨 · 골반 · 무릎 · 발목)
const CORE = [11, 12, 23, 24, 25, 26, 27, 28];

// 가우스 무게 국소 2차 맞춤: 시각 tq마다 y ≈ a + b·v + c·v² (v = (t − tq)/σ) → 값 · 속도 · 가속도.
// 앞뒤로 두 장 넘게 있어야 믿는다(끝이나 긴 빈칸에서 밖으로 늘여 짐작하지 않게)
export function lq(ts, ys, tq, sig) {
  const n = ts.length, m = tq.length, R = 3 * sig;
  const P = new Array(m).fill(NaN), V = new Array(m).fill(NaN), A = new Array(m).fill(NaN);
  let lo = 0;
  for (let k = 0; k < m; k++) {
    const t0 = tq[k];
    while (lo < n && ts[lo] < t0 - R) lo++;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, b0 = 0, b1 = 0, b2 = 0, nl = 0, nr = 0, c = 0;
    for (let i = lo; i < n && ts[i] <= t0 + R; i++) {
      const y = ys[i];
      if (!fin(y)) continue;
      const v = (ts[i] - t0) / sig, w = Math.exp(-0.5 * v * v), v2 = v * v;
      s0 += w; s1 += w * v; s2 += w * v2; s3 += w * v2 * v; s4 += w * v2 * v2;
      b0 += w * y; b1 += w * y * v; b2 += w * y * v2;
      if (v < -0.3) nl++; else if (v > 0.3) nr++;
      c++;
    }
    if (c < 5 || nl < 2 || nr < 2) continue;
    const d = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s3 * s2) + s2 * (s1 * s3 - s2 * s2);
    if (!(d > 1e-9)) continue;
    const a = (b0 * (s2 * s4 - s3 * s3) - s1 * (b1 * s4 - s3 * b2) + s2 * (b1 * s3 - s2 * b2)) / d;
    const b = (s0 * (b1 * s4 - s3 * b2) - b0 * (s1 * s4 - s3 * s2) + s2 * (s1 * b2 - b1 * s2)) / d;
    const cc = (s0 * (s2 * b2 - b1 * s3) - s1 * (s1 * b2 - b1 * s2) + b0 * (s1 * s3 - s2 * s2)) / d;
    P[k] = a; V[k] = b / sig; A[k] = 2 * cc / (sig * sig);
  }
  return { P, V, A };
}

const avgPt = (p, ids, asp) => {
  let x = 0, y = 0;
  for (const i of ids) { x += p[i][0] * asp; y += p[i][1]; }
  return [x / ids.length, y / ids.length];
};
const coreOk = p => CORE.every(i => p[i][2] >= VIS);

// 크기(m / 화면 세로 길이 1): 다리(골반 → 무릎 → 발목) 화면 길이의 P90 = 키 × 0.491(Drillis & Contini).
// 다리가 안 보이면 팔(어깨 → 팔꿈치 → 손목) = 키 × 0.332. 키를 안 넣으면 170cm로 본다.
// (MediaPipe 3D 좌표의 크기는 사람마다 맞지 않아 쓰지 않는다: 56kg 영상에서 3D가 본 키 1.44m, 실제 1.82m)
export const DEFAULT_H = 1.70;
export function scaleOf(S, asp, heightM) {
  const H = heightM || DEFAULT_H;
  const chain = (p, ids) => {
    if (!ids.every(i => p[i][2] >= 0.6)) return NaN;
    let l = 0;
    for (let k = 1; k < ids.length; k++) l += Math.hypot((p[ids[k]][0] - p[ids[k - 1]][0]) * asp, p[ids[k]][1] - p[ids[k - 1]][1]);
    return l;
  };
  const legs = [], arms = [];
  for (const { p } of S) {
    for (const ids of [[23, 25, 27], [24, 26, 28]]) { const l = chain(p, ids); if (l > 0.02) legs.push(l); }
    for (const ids of [[11, 13, 15], [12, 14, 16]]) { const l = chain(p, ids); if (l > 0.02) arms.push(l); }
  }
  const base = { H, assumed: !heightM };
  if (legs.length >= 10) return { ...base, s: 0.491 * H / quantile(legs, 0.9), src: 'leg' };
  if (arms.length >= 10) return { ...base, s: 0.332 * H / quantile(arms, 0.9), src: 'arm' };
  return { ...base, s: NaN, src: 'none' };
}

// samples: [{t, p}] — 찾은 장 그대로(원래 시각). p = 화면 좌표 33점 [x, y, 보이는 정도](0~1)
// opt: { asp, grid(시각 목록), heightM, bodyKg, toolKg, events(반복 시각), s(크기를 직접 줄 때 · 검산용) }
export function physics(samples, opt) {
  const { asp, grid } = opt;
  const heightM = opt.heightM > 0 ? opt.heightM : null, mb = opt.bodyKg > 0 ? opt.bodyKg : null;
  const mt = mb && opt.toolKg > 0 ? opt.toolKg : 0;   // 몸무게를 모르면 도구 몫을 나눌 수 없어 뺀다
  const toolMode = mt > 0 ? (opt.toolMode === 'end' ? 'end' : 'near') : 'none';
  const mtd = toolMode === 'near' ? mt : 0;            // 손에 붙여 움직임까지 넣는 몫
  const S = samples.filter(s => s && s.p).sort((a, b) => a.t - b.t);
  const out = { ok: false, reason: '', grid, heightM, bodyKg: mb, toolKg: mt, toolMode, toolIgnored: !mb && opt.toolKg > 0 };
  if (S.length < 10) { out.reason = 'few'; return out; }
  const sc = opt.s > 0 ? { s: opt.s, src: 'given', H: heightM, assumed: false } : scaleOf(S, asp, heightM);
  out.scale = sc;
  if (!(sc.s > 0)) { out.reason = 'scale'; return out; }
  const s = sc.s;
  out.s = s;
  const dt = median(S.slice(1).map((x, i) => x.t - S[i].t));
  const sig = Math.min(0.12, Math.max(0.07, 2.4 * (dt > 0 ? dt : 1 / 15)));
  out.sigma = sig;
  const ts = S.map(x => x.t);

  // 손 속도(m/s): 손목 두 점. 몸 아래쪽이 안 보여도 잴 수 있다
  const wr = i => {
    const X = S.map(({ p }) => (p[i][2] >= VIS ? p[i][0] * asp * s : NaN)), Y = S.map(({ p }) => (p[i][2] >= VIS ? -p[i][1] * s : NaN));
    const fx = lq(ts, X, grid, sig), fy = lq(ts, Y, grid, sig);
    return grid.map((_, k) => Math.hypot(fx.V[k], fy.V[k]));
  };
  out.hand = { l: wr(15), r: wr(16) };
  const top = a => { const v = a.filter(fin); return v.length ? Math.max(...v) : NaN; };
  out.handMax = { l: top(out.hand.l), r: top(out.hand.r) };

  // 무게중심: 어깨 · 골반 · 무릎 · 발목이 보이는 장만
  const C = S.filter(x => coreOk(x.p));
  out.cover = C.length / S.length;
  if (C.length < 10 || out.cover < 0.6) { out.reason = 'feet'; return out; }
  const floorY = median(C.map(({ p }) => Math.max(p[29][1], p[30][1], p[31][1], p[32][1])));
  const ox = median(C.map(({ p }) => (p[27][0] + p[28][0]) / 2 * asp));
  out.floorN = floorY; out.ox = ox;
  const toM = q => [(q[0] - ox) * s, (floorY - q[1]) * s];   // 화면(세로 길이 단위) → 바닥 기준 m(오른쪽 · 위가 +)
  const tc = C.map(x => x.t);
  // 마디마다 무게중심 자리 → 맞춤(값 · 가속도)
  const segFit = SEGS.map(([, , A, B, f]) => {
    const X = [], Y = [];
    for (const { p } of C) {
      const a = avgPt(p, A, asp), b = avgPt(p, B, asp), q = toM([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      X.push(q[0]); Y.push(q[1]);
    }
    return { x: lq(tc, X, grid, sig), y: lq(tc, Y, grid, sig) };
  });
  const hipFit = (() => {
    const X = [], Y = [];
    for (const { p } of C) { const q = toM(avgPt(p, [23, 24], asp)); X.push(q[0]); Y.push(q[1]); }
    return { x: lq(tc, X, grid, sig).P, y: lq(tc, Y, grid, sig).P };
  })();
  // 발 폭(받침): 발목 · 뒤꿈치 · 발끝 여섯 점의 좌우 끝
  const footW = [], footC = [];
  for (const { p } of C) {
    const xs = [27, 28, 29, 30, 31, 32].map(i => p[i][0] * asp);
    const a = Math.min(...xs), b = Math.max(...xs);
    footW.push((b - a) * s); footC.push(((a + b) / 2 - ox) * s);
  }

  const n = grid.length, seg = (k, i) => segFit[SI[k]];
  const pos = (f, i) => [f.x.P[i], f.y.P[i]], acc = (f, i) => [f.x.A[i], f.y.A[i]];
  const body = { x: new Array(n).fill(NaN), y: new Array(n).fill(NaN), ax: new Array(n).fill(NaN), ay: new Array(n).fill(NaN) };
  const com = { x: new Array(n).fill(NaN), y: new Array(n).fill(NaN) };   // 몸 + 손 가까이 도구(몸무게를 알 때)
  const grf = { kg: mb ? new Array(n).fill(NaN) : null, ratio: new Array(n).fill(NaN), latKg: mb ? new Array(n).fill(NaN) : null, lat: new Array(n).fill(NaN) };
  const loads = mb ? { shL: new Array(n).fill(NaN), shR: new Array(n).fill(NaN), sh: new Array(n).fill(NaN), hips: new Array(n).fill(NaN), bend: new Array(n).fill(NaN) } : null;
  const head = new Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, ax = 0, ay = 0, good = true;
    for (let j = 0; j < SEGS.length; j++) {
      const f = SEGS[j][1], F = segFit[j];
      const v = [F.x.P[i], F.y.P[i], F.x.A[i], F.y.A[i]];
      if (!v.every(fin)) { good = false; break; }
      x += f * v[0]; y += f * v[1]; ax += f * v[2]; ay += f * v[3];
    }
    if (!good) continue;
    body.x[i] = x; body.y[i] = y; body.ax[i] = ax; body.ay[i] = ay;
    head[i] = seg('head').x.P[i];
    const hL = seg('handL'), hR = seg('handR');
    if (mb) {
      const M = mb + mtd;
      com.x[i] = (mb * x + mtd / 2 * (hL.x.P[i] + hR.x.P[i])) / M;
      com.y[i] = (mb * y + mtd / 2 * (hL.y.P[i] + hR.y.P[i])) / M;
      // 지면 힘 = 몸 m(a − g) + 손 가까이 도구 반씩 m(a손 − g) + 끝에 무게인 도구는 무게만
      const Fy = mb * (ay + G) + mtd / 2 * (hL.y.A[i] + G + hR.y.A[i] + G) + (mt - mtd) * G;
      const Fx = mb * ax + mtd / 2 * (hL.x.A[i] + hR.x.A[i]);
      grf.kg[i] = Fy / G; grf.latKg[i] = Fx / G; grf.ratio[i] = Fy / ((mb + mt) * G); grf.lat[i] = Fx / ((mb + mt) * G);
      // 부위별: 그 자리 위(바깥)쪽 마디들을 움직이는 데 드는 힘 · 꺾는 힘
      const F = k => { const m = SEGS[SI[k]][1] * mb, a = acc(seg(k), i); return [m * a[0], m * (a[1] + G)]; };
      const tool = sd => {
        if (toolMode === 'end') return [0, mt / 2 * G];
        const a = acc(seg(sd === 'L' ? 'handL' : 'handR'), i); return [mtd / 2 * a[0], mtd / 2 * (a[1] + G)];
      };
      const sideF = sd => ARM[sd].map(F).concat([tool(sd)]).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]);
      const FL = sideF('L'), FR = sideF('R'), Fh = F('head'), Ft = F('trunk');
      loads.shL[i] = Math.hypot(...FL) / G; loads.shR[i] = Math.hypot(...FR) / G; loads.sh[i] = loads.shL[i] + loads.shR[i];
      // 골반 = 고관절 위 전체(골반 포함)를 받치고 움직이는 알짜 힘. 허리(요추) 한 곳의 힘이 아니다
      loads.hips[i] = Math.hypot(FL[0] + FR[0] + Fh[0] + Ft[0], FL[1] + FR[1] + Fh[1] + Ft[1]) / G;
      const hx = hipFit.x[i], hy = hipFit.y[i];
      if (fin(hx) && fin(hy)) {
        let Mz = 0;
        for (const k of UPPER) { const q = pos(seg(k), i), f = F(k); Mz += (q[0] - hx) * f[1] - (q[1] - hy) * f[0]; }
        if (toolMode === 'near') for (const sd of ['L', 'R']) { const q = pos(seg(sd === 'L' ? 'handL' : 'handR'), i), f = tool(sd); Mz += (q[0] - hx) * f[1] - (q[1] - hy) * f[0]; }
        loads.bend[i] = Mz / G;   // kg·m, + = 화면 왼쪽으로 돌리려는 쪽을 버팀
      }
    } else {
      com.x[i] = x; com.y[i] = y;
      grf.ratio[i] = (ay + G) / G; grf.lat[i] = ax / G;
    }
  }
  // 계산된 장이 적으면(사람이 구간 일부에만 보임 등) 반쪽 값을 내보내지 않는다 — 시트 · CSV · 영상이 같은 말을 하게
  const okN = body.x.filter(fin).length;
  if (okN < Math.max(5, 0.3 * n)) { out.reason = 'few'; return out; }
  out.body = body; out.com = com; out.grf = grf; out.loads = loads;
  // 그리기용: 무게중심을 화면 좌표(0~1)로
  out.comN = grid.map((_, i) => (fin(com.x[i]) ? [(com.x[i] / s + ox) / asp, floorY - com.y[i] / s] : null));
  out.ok = true;
  out.reason = '';

  // ---- 요약 수치 ----
  const rng = a => quantile(a, 0.98) - quantile(a, 0.02);
  // 무게중심 흔들림은 회차별 표와 같은 방식(처음 ~ 끝 전체 폭)으로 — 한 회차가 전체보다 크게 나오지 않게
  const full = a => { const v = a.filter(fin); return v.length ? Math.max(...v) - Math.min(...v) : NaN; };
  // 최고 · 최저는 그래프에 찍히는 값과 같게 그대로 쓴다(장마다 값은 이미 앞뒤 0.2초쯤을 이어 다듬은 것)
  const hi = a => { const v = a.filter(fin); return v.length ? Math.max(...v) : NaN; };
  const lo = a => { const v = a.filter(fin); return v.length ? Math.min(...v) : NaN; };
  const fw = median(footW), fc = median(footC);
  out.stats = {
    com: {
      side: full(com.x) * 100, up: full(com.y) * 100, head: rng(head) * 100, foot: fw * 100,
      off: Math.max(...com.x.filter(fin).map(x => Math.abs(x - fc))) * 100,
    },
    grf: {
      ratioMax: hi(grf.ratio), ratioMin: lo(grf.ratio),
      kgMax: mb ? hi(grf.kg) : NaN, kgMin: mb ? lo(grf.kg) : NaN, kgStand: mb ? mb + mt : NaN,
    },
    hand: out.handMax,
    loads: mb ? {
      sh: { max: hi(loads.sh), med: median(loads.sh), stand: ARM_FRAC * mb + mt },
      hips: { max: hi(loads.hips), med: median(loads.hips), stand: UPPER_FRAC * mb + mt },
      bend: { max: hi(loads.bend.map(Math.abs)), med: median(loads.bend.map(Math.abs)) },
    } : null,
  };
  return out;
}

// 회차별 표(반복 사이마다): 걸린 시간 · 손 최고 속도 · 땅을 누르는 힘 최고 · 무게중심 좌우 폭.
// 발이 안 보여 무게중심을 못 냈어도 손 속도까지는 채운다
export function repTable(ph, events, grid) {
  const rows = [], maxF = v => (v.length ? Math.max(...v) : NaN), ev = events || [];
  // 영상의 반복 숫자와 같게 센다: k번째 반복 = (k−1)번째 표시부터 k번째 표시까지.
  // 1번은 시작이 구간 앞이라 걸린 시간을 비운다(영상도 「–」)
  for (let k = 0; k < ev.length; k++) {
    const a = k ? ev[k - 1] : -Infinity, b = ev[k], ix = [];
    grid.forEach((t, i) => { if (t >= a && t < b) ix.push(i); });
    const pick = a => (a ? ix.map(i => a[i]).filter(fin) : []);
    const cx = ph && ph.ok ? pick(ph.com.x) : [];
    rows.push({
      n: k + 1, dur: k ? b - a : NaN,
      hand: ph && ph.hand ? maxF(pick(ph.hand.l).concat(pick(ph.hand.r))) : NaN,
      grf: ph && ph.ok ? maxF(pick(ph.grf.ratio)) : NaN,
      grfKg: ph && ph.ok && ph.grf.kg ? maxF(pick(ph.grf.kg)) : NaN,
      side: cx.length >= 2 ? (Math.max(...cx) - Math.min(...cx)) * 100 : NaN,
    });
  }
  return rows;
}

// 장마다 숫자 표(CSV). 쉼표 소수점 없이 늘 점으로
export function toCSV(an, meta = {}) {
  const ph = an.ph || {}, g = an.frames.map(f => f.t), ev = (an.reps && an.reps.ok) ? an.reps.events : [];
  const r = (x, d) => (fin(x) ? x.toFixed(d) : '');
  const P = ph.ok ? ph : {};
  const col = [
    ['t_s', i => r(g[i], 3)],
    ['rep', i => { const k = ev.filter(e => e <= g[i]).length + 1; return k <= ev.length ? String(k) : ''; }],
    ['com_x_cm', i => r(P.com && P.com.x[i] * 100, 1)],
    ['com_y_cm', i => r(P.com && P.com.y[i] * 100, 1)],
    ['grf_ratio', i => r(P.grf && P.grf.ratio[i], 3)],
    ['grf_kg', i => r(P.grf && P.grf.kg && P.grf.kg[i], 1)],
    ['grf_lateral_kg', i => r(P.grf && P.grf.latKg && P.grf.latKg[i], 1)],
    ['shoulder_L_kg', i => r(P.loads && P.loads.shL[i], 1)],
    ['shoulder_R_kg', i => r(P.loads && P.loads.shR[i], 1)],
    ['hips_kg', i => r(P.loads && P.loads.hips[i], 1)],
    ['trunk_side_bend_kgm', i => r(P.loads && P.loads.bend[i], 2)],
    ['hand_L_mps', i => r(ph.hand && ph.hand.l[i], 2)],
    ['hand_R_mps', i => r(ph.hand && ph.hand.r[i], 2)],
    ...['lShoulder', 'rShoulder', 'lElbow', 'rElbow', 'lHip', 'rHip', 'lKnee', 'rKnee'].map(id => [`${id}_deg`, i => r(an.ang[id][i], 1)]),
    ['trunk_lean_deg', i => r(an.lean[i], 1)],
  ];
  const head = [
    '# AI Motion Analysis (AI 동작 분석) — estimates from one video, not a medical or safety assessment',
    `# height_cm=${ph.scale && ph.scale.H ? Math.round(ph.scale.H * 100) : ''}${ph.scale && ph.scale.assumed ? '(assumed)' : ''} body_kg=${ph.bodyKg || ''} tool_kg=${ph.toolKg || ''} tool_mode=${ph.toolMode || ''} scale_from=${ph.scale ? ph.scale.src : ''} sigma_s=${r(ph.sigma, 3)}`,
    '# 2D in the camera plane (front-back forces not included). Segment masses: de Leva 1996. Scale: leg length = 0.491 x height (Drillis & Contini).',
    '# tool_mode near = tool as a point mass split between the hands; end = only the tool weight is added (its swing is not tracked) and it is left out of the side-bend moment.',
    '# shoulder_L/R_kg = net force each shoulder carries for its arm (+ half the tool). hips_kg = net force through both hip joints for everything above them (pelvis included). trunk_side_bend_kgm = side-bending moment about the hip midpoint.',
    '# Smoothing (local quadratic fit, sigma_s) reads fast changes low: about -7% at 0.8 Hz, -21% at 1.5 Hz, -57% at 2.5 Hz with sigma 0.08 s (30 fps), so landings and sharp impacts are under-read.',
    '# rep = the rep in progress, as counted in the video (rep k ends at the k-th count); blank after the last counted rep. Loads are net forces, not muscle or joint-compression forces.',
  ];
  const rows = g.map((_, i) => col.map(([, f]) => f(i)).join(','));
  return head.concat([col.map(c => c[0]).join(',')], rows).join('\n') + '\n';
}
