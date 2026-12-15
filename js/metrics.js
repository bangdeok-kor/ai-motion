// metrics.js — 관절 좌표(MediaPipe Pose 33점)로 반복 · 템포 · 관절 각도를 잰다.
// 브라우저와 Node에서 같이 돈다(바깥 라이브러리 없음).
// 좌표는 영상 크기에 대한 0~1 값 [x, y, 보이는 정도], asp = 영상 가로 ÷ 세로.

export const FPS = 15;   // 1초에 15장씩 잰다
const VIS = 0.5;         // 이보다 덜 보이는 점은 쓰지 않는다

// [이름, 끝점, 꼭짓점, 끝점] — 꼭짓점에서 두 끝점이 벌어진 각도(화면에 보이는 2D 각도)
export const JOINTS = [
  ['lShoulder', 23, 11, 13], ['rShoulder', 24, 12, 14],
  ['lElbow', 11, 13, 15], ['rElbow', 12, 14, 16],
  ['lHip', 11, 23, 25], ['rHip', 12, 24, 26],
  ['lKnee', 23, 25, 27], ['rKnee', 24, 26, 28],
];

const fin = Number.isFinite;
const ok = (p, i) => !!p && p[i][2] >= VIS;
const mid = (p, i, j) => [(p[i][0] + p[j][0]) / 2, (p[i][1] + p[j][1]) / 2];
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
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
export function fixSides(frames, asp, view) {
  if (view !== 'back') return { frames, swapped: 0 };
  let prev = false, swapped = 0;
  const out = frames.map(f => {
    const p = f.p;
    if (!p) return f;
    let flip = prev;
    if (ok(p, 11) && ok(p, 12) && ok(p, 23) && ok(p, 24)) {
      const s = mid(p, 11, 12), h = mid(p, 23, 24), T = Math.hypot((s[0] - h[0]) * asp, s[1] - h[1]);
      const dh = (p[23][0] - p[24][0]) * asp, ds = (p[11][0] - p[12][0]) * asp, m = 0.06 * T;
      if (Math.abs(dh) > m) flip = dh > 0; else if (Math.abs(ds) > m) flip = ds > 0;
    }
    prev = flip;
    if (!flip) return f;
    swapped++;
    const q = p.map(x => x.slice());
    for (const [a, b] of PAIRS) { q[a] = p[b].slice(); q[b] = p[a].slice(); }
    return { ...f, p: q };
  });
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

function fillGaps(y, maxGap) {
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
function detrend(y) {
  let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  y.forEach((v, i) => { if (fin(v)) { n++; sx += i; sy += v; sxx += i * i; sxy += i * v; } });
  if (n < 3) return y.map(() => NaN);
  const d = n * sxx - sx * sx, b = d ? (n * sxy - sx * sy) / d : 0, a = (sy - b * sx) / n;
  return y.map((v, i) => (fin(v) ? v - (a + b * i) : NaN));
}

function movavg(y, w) {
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
function crossings(y, lag) {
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

// 반복 세기: 두 손 높이 · 두 손 좌우 · 한 손씩 · 몸 위아래 · 몸통 기울기 가운데
// 가장 규칙적으로 되풀이되는 움직임 하나를 골라 센다(스윙 · 스쿼트 · 힌지 · 컬을 한 방법으로).
export function reps(fr, asp, T) {
  const C = { hands: [], handsX: [], lHand: [], rHand: [], body: [], lean: [] };
  for (const { p } of fr) {
    let hy = NaN, hx = NaN, ly = NaN, ry = NaN, by = NaN, le = NaN;
    if (p && T > 0 && ok(p, 11) && ok(p, 12)) {
      const n = mid(p, 11, 12);
      by = -n[1] / T;
      if (ok(p, 15)) ly = (n[1] - p[15][1]) / T;
      if (ok(p, 16)) ry = (n[1] - p[16][1]) / T;
      if (ok(p, 15) && ok(p, 16)) { hy = (ly + ry) / 2; hx = ((p[15][0] + p[16][0]) / 2 - n[0]) * asp / T; }
      le = leanOf(p, asp) / 45;
    }
    C.hands.push(hy); C.handsX.push(hx); C.lHand.push(ly); C.rHand.push(ry); C.body.push(by); C.lean.push(le);
  }
  const cands = [], live = [];   // cands: 후보마다 움직임 폭 · 규칙성 · 주기(확인용)
  for (const [name, raw] of Object.entries(C)) {
    const y = detrend(fillGaps(raw, Math.round(0.6 * FPS)));
    const amp = quantile(y, 0.9) - quantile(y, 0.1);
    if (!(amp >= 0.1)) { cands.push({ name, amp }); continue; }   // 거의 안 움직인 신호는 빼기(제자리 버티기 등)
    const pr = period(y);
    cands.push({ name, amp, r: pr && pr.r, lag: pr && pr.lag / FPS });
    if (pr) live.push({ name, y, ...pr });
  }
  // 고르기: 규칙성(r)이 가장 높은 신호 하나만 믿지 않고, 같은 주기(12% 안)를 가리키는 다른 신호가 있으면 점수를 더 준다.
  // 짧은 영상에서 신호 하나가 엉뚱한 주기를 높게 가리키는 것을 막는다(56kg 12초: 손 좌우 1.67초 r 0.68 vs 나머지 넷 2.45초).
  let best = null, bestScore = -1;
  const strong = live.filter(c => c.r >= 0.35);
  for (const c of strong) {
    const others = strong.filter(o => o !== c && Math.abs(o.lag - c.lag) / c.lag < 0.12);
    const score = c.r + 0.25 * others.reduce((s2, o) => s2 + o.r, 0);
    if (score > bestScore + 1e-9) { best = c; bestScore = score; }
  }
  if (!best) for (const c of live) if (!best || c.r > best.r) best = c;
  const base = {
    cands, ok: false, events: [], durations: [], used: 0, mean: NaN, sd: NaN, cv: NaN,
    signal: best ? best.name : null, r: best ? best.r : 0, period: best ? best.lag / FPS : NaN,
  };
  if (!best || best.r < 0.35) return base;
  const w = Math.max(1, Math.round(best.lag / 8)) | 1;
  const idx = crossings(movavg(best.y, w), best.lag);
  const t0 = fr.length ? fr[0].t : 0, events = idx.map(i => t0 + i / FPS);
  const d = events.slice(1).map((t, i) => t - events[i]);
  const used = d.length >= 4 ? d.slice(1) : d;   // 네 번 넘게 쟀으면 첫 번(멈춰 있다 시작하는 한 번)은 빼고 평균 · 편차
  const m = used.length ? mean(used) : NaN;
  const sd = used.length >= 2 ? Math.sqrt(mean(used.map(x => (x - m) ** 2))) : NaN;
  // 세 번 넘게 잡혀야 반복으로 본다(두 번은 우연히도 생긴다)
  return { ...base, ok: events.length >= 3, events, durations: d, used: used.length, mean: m, sd, cv: m > 0 ? sd / m * 100 : NaN };
}

export function analyze(raw, asp) {
  const fr = prepare(raw), N = fr.length;
  const torso = torsoOf(fr, asp);
  const ang = Object.fromEntries(JOINTS.map(([id]) => [id, []])), lean = [];
  for (const { p } of fr) {
    for (const [id, a, b, c] of JOINTS) ang[id].push(p && ok(p, a) && ok(p, b) && ok(p, c) ? angle(p[a], p[b], p[c], asp) : NaN);
    lean.push(p ? leanOf(p, asp) : NaN);
  }
  // 가장 크게 움직인 관절 하나를 「주로 움직인 관절」로 화면에 띄운다(5~95% 범위, 40% 넘게 보이고 15° 넘게 움직인 관절만)
  const joints = {};
  let focus = null;
  for (const [id] of JOINTS) {
    const v = ang[id].filter(fin), lo = quantile(v, 0.05), hi = quantile(v, 0.95);
    joints[id] = { cov: N ? v.length / N : 0, lo, hi, range: hi - lo };
    if (joints[id].cov >= 0.4 && joints[id].range >= 15 && (!focus || joints[id].range > joints[focus].range)) focus = id;
  }
  return {
    frames: fr, asp, torso, ang, lean, joints, focus,
    reps: reps(fr, asp, torso),
    poseFrac: N ? raw.filter(f => f.p).length / N : 0,
    leanMax: quantile(lean, 0.95),
    t0: N ? fr[0].t : 0, t1: N ? fr[N - 1].t : 0,
  };
}

// 기록 카드에 넣을 한 장: 주로 움직인 관절이 가장 많이 접힌(어깨는 가장 높이 든) 순간
export function snapIndex(an) {
  const N = an.frames.length;
  if (!N) return 0;
  const full = i => { const p = an.frames[i].p; return !!p && [11, 12, 23, 24].every(j => ok(p, j)); };
  if (!an.focus) {
    for (let d = 0; d < N; d++) for (const i of [(N >> 1) + d, (N >> 1) - d]) if (i >= 0 && i < N && full(i)) return i;
    return N >> 1;
  }
  const j = an.joints[an.focus], target = /Shoulder/.test(an.focus) ? j.hi : j.lo, a = an.ang[an.focus];
  let best = -1, bd = Infinity;
  a.forEach((x, i) => { if (fin(x) && full(i) && Math.abs(x - target) < bd) { bd = Math.abs(x - target); best = i; } });
  return best >= 0 ? best : N >> 1;
}
