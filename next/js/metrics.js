// metrics.js — 관절 좌표(MediaPipe Pose 33점)를 다듬는 기본 도구. 회차 · 중심화 계산은 center.js.
// 브라우저와 Node에서 같이 돈다(바깥 라이브러리 없음).
// 좌표는 영상 크기에 대한 0~1 값 [x, y, 보이는 정도], asp = 영상 가로 ÷ 세로.

export const FPS = 15;   // 1초에 15장씩 잰다
export const VIS = 0.5;         // 이보다 덜 보이는 점은 쓰지 않는다

const fin = Number.isFinite;
export const ok = (p, i) => !!p && p[i][2] >= VIS;
export const mid = (p, i, j) => [(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2];
export const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
export function median(a) {
  const s = a.filter(fin).sort((x, y) => x - y), m = s.length >> 1;
  return !s.length ? NaN : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function quantile(a, q) {
  const s = a.filter(fin).sort((x, y) => x - y);
  return s.length ? s[Math.round(q * (s.length - 1))] : NaN;
}

export function angle(a, b, c, asp = 1) {
  const ux = (a[0] - b[0]) * asp, uy = a[1] - b[1], vx = (c[0] - b[0]) * asp, vy = c[1] - b[1];
  return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)) * 180 / Math.PI;
}

// 몸통 기울기: 골반 가운데 → 어깨 가운데 선이 수직에서 벌어진 각도.
// 목이 골반 아래로 잡힌 장은 뼈대를 놓친 것으로 본다(실시간 앱 시험에서 148°로 찍혔던 경우).
export function leanOf(p, asp) {
  if (!(ok(p, 11) && ok(p, 12) && ok(p, 23) && ok(p, 24))) return NaN;
  const n = mid(p, 11, 12), h = mid(p, 23, 24), dx = (n[0] - h[0]) * asp, dy = n[1] - h[1];
  return dy < 0 ? Math.atan2(Math.abs(dx), -dy) * 180 / Math.PI : NaN;
}

// 화면용 정리: 0.3초 이하로 놓친 장은 앞뒤로 메우고, 앞뒤 한 장씩 섞어 떨림을 줄인다
export function prepare(frames) {
  const n = frames.length, P = frames.map(f => (f.p ? f.p.map(q => q.slice()) : null));
  const gap = Math.round(0.3 * FPS);
  for (let i = 0; i < n;) {
    if (P[i]) { i++; continue; }
    let j = i; while (j < n && !P[j]) j++;
    const a = i - 1, b = j;
    if (a >= 0 && b < n && b - a - 1 <= gap) {
      for (let k = i; k < j; k++) {
        const f = (k - a) / (b - a);
        P[k] = P[a].map((q, m) => [q[0] + (P[b][m][0] - q[0]) * f, q[1] + (P[b][m][1] - q[1]) * f, Math.min(q[2], P[b][m][2])]);
      }
    }
    i = j;
  }
  const S = P.map(p => (p ? p.map(q => q.slice()) : null));
  for (let k = 1; k < n - 1; k++) {
    const a = P[k - 1], b = P[k], c = P[k + 1];
    if (!a || !b || !c) continue;
    for (let m = 0; m < b.length; m++) {
      S[k][m][0] = (a[m][0] + 2 * b[m][0] + c[m][0]) / 4;
      S[k][m][1] = (a[m][1] + 2 * b[m][1] + c[m][1]) / 4;
    }
  }
  return frames.map((f, k) => ({ t: f.t, p: S[k] }));
}

// 뒤에서 찍은 영상: MediaPipe는 사람이 카메라를 보고 있다고 여겨 왼쪽 · 오른쪽 이름을 자주 바꿔 붙인다
// (2026-12-15 뒷모습 시험 두 개: 하나는 모든 장, 하나는 장마다 약 20%). 뒤에서 찍었으면 사람의 왼쪽이
// 화면 왼쪽에 와야 하니, 골반(안 보이면 어깨) 순서가 거꾸로인 장은 왼쪽 · 오른쪽 점을 서로 바꾼다.
// 옆모습처럼 두 점이 거의 겹친 장은 앞 장의 판단을 따른다.
const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
export function sideFlips(list, asp) {   // 장마다 왼쪽 · 오른쪽이 거꾸로인가
  let prev = false;
  return list.map(p => {
    if (!p) return prev;
    if (ok(p, 11) && ok(p, 12) && ok(p, 23) && ok(p, 24)) {
      const s = mid(p, 11, 12), h = mid(p, 23, 24), T = Math.hypot((s[0] - h[0]) * asp, s[1] - h[1]);
      const dh = (p[23][0] - p[24][0]) * asp, ds = (p[11][0] - p[12][0]) * asp, m = 0.06 * T;
      if (Math.abs(dh) > m) prev = dh > 0; else if (Math.abs(ds) > m) prev = ds > 0;
    }
    return prev;
  });
}
export function swapSides(p) {
  const q = p.map(x => x.slice());
  for (const [a, b] of PAIRS) { q[a] = p[b].slice(); q[b] = p[a].slice(); }
  return q;
}
export function fixSides(frames, asp, view) {
  if (view !== 'back') return { frames, swapped: 0 };
  const flip = sideFlips(frames.map(f => f.p), asp);
  let swapped = 0;
  const out = frames.map((f, k) => { if (!f.p || !flip[k]) return f; swapped++; return { ...f, p: swapSides(f.p) }; });
  return { frames: out, swapped };
}

// 몸통 길이(목 가운데 ~ 골반 가운데). 영상 세로 길이에 대한 비율. 거리를 잴 때 사람 크기로 나누는 데 쓴다.
export function torsoOf(fr, asp) {
  const d = [];
  for (const { p } of fr) {
    if (!(ok(p, 11) && ok(p, 12) && ok(p, 23) && ok(p, 24))) continue;
    const n = mid(p, 11, 12), h = mid(p, 23, 24);
    if (n[1] < h[1]) d.push(Math.hypot((n[0] - h[0]) * asp, n[1] - h[1]));
  }
  return median(d);
}

export function fillGaps(y, maxGap) {
  const z = y.slice();
  for (let i = 0; i < z.length;) {
    if (fin(z[i])) { i++; continue; }
    let j = i; while (j < z.length && !fin(z[j])) j++;
    if (i > 0 && j < z.length && j - i <= maxGap)
      for (let k = i; k < j; k++) z[k] = z[i - 1] + (z[j] - z[i - 1]) * (k - i + 1) / (j - i + 1);
    i = j;
  }
  return z;
}

// 천천히 한쪽으로 쏠리는 움직임(앞으로 걸어 나옴 등)을 빼서 되풀이만 남긴다
export function detrend(y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  y.forEach((v, i) => { if (fin(v)) { n++; sx += i; sy += v; sxx += i * i; sxy += i * v; } });
  if (n < 3) return y.map(() => NaN);
  const d = n * sxx - sx * sx, b = d ? (n * sxy - sx * sy) / d : 0, a = (sy - b * sx) / n;
  return y.map((v, i) => (fin(v) ? v - (a + b * i) : NaN));
}

export function movavg(y, w) {
  if (w <= 1) return y.slice();
  const h = w >> 1;
  return y.map((v, i) => {
    if (!fin(v)) return NaN;
    let s = 0, c = 0;
    for (let k = i - h; k <= i + h; k++) if (k >= 0 && k < y.length && fin(y[k])) { s += y[k]; c++; }
    return s / c;
  });
}

// 되풀이 주기: 자기 자신과 얼마나 밀어야 다시 겹치는지(자기상관). 0.4~6초 사이(영상 길이의 1/2.5 안)에서
// 가장 높은 봉우리의 85% 넘는 첫 봉우리를 고른다(두 배 주기를 잘못 고르지 않게).
export function period(y) {
  const n = y.length, minL = Math.round(0.4 * FPS), maxL = Math.min(Math.round(6 * FPS), Math.floor(n / 2.5));
  if (maxL < minL + 3) return null;
  const v = y.filter(fin);
  if (v.length < 3 * FPS) return null;
  const m = mean(v), z = y.map(x => (fin(x) ? x - m : NaN));
  const v0 = mean(v.map(x => (x - m) ** 2));
  if (!(v0 > 1e-9)) return null;
  const r = new Array(maxL + 2).fill(NaN);
  for (let L = minL - 1; L <= maxL + 1; L++) {
    let s = 0, k = 0;
    for (let i = 0; i + L < n; i++) { const a = z[i], b = z[i + L]; if (fin(a) && fin(b)) { s += a * b; k++; } }
    if (k >= 2 * FPS) r[L] = s / k / v0;
  }
  const peaks = [];
  for (let L = minL; L <= maxL; L++) if (r[L] > 0 && r[L] >= r[L - 1] && r[L] > r[L + 1]) peaks.push(L);
  if (!peaks.length) return null;
  const top = Math.max(...peaks.map(L => r[L]));
  const L = peaks.find(L => r[L] >= 0.85 * top);
  const a = r[L - 1], b = r[L], c = r[L + 1], q = a - 2 * b + c;
  const off = fin(a) && fin(c) && q < 0 ? 0.5 * (a - c) / q : 0;
  return { r: b, lag: L + off };
}

// 아래 문턱(30%) 밑으로 내려갔다가 위 문턱(70%)을 넘으면 한 번. 시각은 가운데(50%)를 지난 때로 찍는다
// (봉우리 시각보다 덜 흔들린다 — 실시간 앱에서 봉우리 19% → 올라가는 때 7.7%).
export function crossings(y, lag) {
  const v = y.filter(fin);
  if (v.length < 2) return [];
  const lo0 = quantile(v, 0.1), hi0 = quantile(v, 0.9), rg = hi0 - lo0;
  if (!(rg > 0)) return [];
  const lo = lo0 + 0.3 * rg, md = lo0 + 0.5 * rg, hi = lo0 + 0.7 * rg;
  const ev = [];
  let armed = false, cand = null;
  for (let i = 1; i < y.length; i++) {
    const a = y[i - 1], b = y[i];
    if (!fin(a) || !fin(b)) { armed = false; cand = null; continue; }
    if (b < lo) { armed = true; cand = null; }
    else if (armed && cand === null && a < md && b >= md) cand = i - 1 + (md - a) / (b - a);
    if (armed && cand !== null && b > hi) { ev.push(cand); armed = false; cand = null; }
  }
  const out = [];
  for (const x of ev) if (!out.length || x - out[out.length - 1] >= 0.5 * lag) out.push(x);
  return out;
}

// 다듬은 장 묶음: 화면용 뼈대 · 몸통 길이 · 사람이 잡힌 비율. 회차와 중심화는 center.js가 이 위에서 잰다
export function analyze(raw, asp) {
  const fr = prepare(raw), N = fr.length;
  return {
    frames: fr, asp, torso: torsoOf(fr, asp),
    lean: fr.map(f => (f.p ? leanOf(f.p, asp) : NaN)),
    poseFrac: N ? raw.filter(f => f.p).length / N : 0,
    t0: N ? fr[0].t : 0, t1: N ? fr[N - 1].t : 0,
  };
}
