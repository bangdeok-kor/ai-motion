// load.js — 체감 무게: 도구를 따라가지 않는 종목에서 손에 걸리는 힘을 도구 무게의 몇 배인지로 어림한다. 뒤 · 앞에서 찍은 메이스벨은 도구 끝을 따라가 더 바로 재므로 swing.js의 값을 쓴다.
//   arm  팔이 펴져 아래로 매달린 순간: 도구는 아래팔의 연장선에 놓인다(팽팽하게 당겨지므로). 손목에서 그 방향으로 d만큼 떨어진 점(도구의 무게중심)이 받는 가속으로 힘을 낸다.
//        등 뒤처럼 팔이 접힌 순간은 도구가 어디를 보는지 알 수 없어 재지 않는다.
//   hand 도구가 손에 붙어 같이 오르내리는 들기 종목: 손목의 가속으로 낸다.
// 맞대 본 값(2026-12-24, 클럽벨 한 영상 스윙 여덟 번): 도구 끝을 직접 따라간 값과 일곱 번이 13% 안, 한 번이 23% 차이.
import { fit, G } from './swing.js?v=16';

const fin = Number.isFinite, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), med = a => { a = a.filter(fin).sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; };
const FORE = 0.146, UPPER = 0.186;   // 키에 견준 아래팔 · 위팔의 길이
export const armCm = cm => Math.round((FORE + UPPER) * cm);   // 어깨에서 손목까지. 키로 어림한 값이고, 결과 화면에서 고칠 수 있다
export const SHOW = [1.05, 6];   // 이 밖의 배수는 잘못 읽은 것으로 보고 버린다

// 손마다: 손목의 자리(m) · 아래팔이 가리키는 쪽 · 그 장을 믿어도 되는가. raw = 가로를 맞춘 관절 자리(세로 = 1)
export function hangs(raw, lost, arm, sc, H, F) {
  const n = raw.length, w = Math.max(1, Math.round(0.07 * F));
  return [[11, 13, 15], [12, 14, 16]].map(([s, e, h]) => {
    const X = raw.map(p => [p[h][0] * sc, p[h][1] * sc]), U = raw.map(p => { const x = (p[h][0] - p[e][0]) * sc, y = (p[h][1] - p[e][1]) * sc, l = Math.hypot(x, y) || 1e-6, z = Math.min(1, l / (FORE * H)); return [x / l * z, y / l * z]; });
    const el = raw.map(p => { const a = [p[s][0] - p[e][0], p[s][1] - p[e][1]], b = [p[h][0] - p[e][0], p[h][1] - p[e][1]], c = (a[0] * b[0] + a[1] * b[1]) / ((Math.hypot(...a) || 1e-6) * (Math.hypot(...b) || 1e-6)); return Math.acos(clamp(c, -1, 1)) * 180 / Math.PI; }), low = raw.map(p => (p[h][1] - p[s][1]) * sc);
    const W = raw.map((p, k) => (lost[k] ? 0.02 : clamp(p[h][2] * p[e][2], 0.05, 1))), seen = raw.map((_, k) => { let q = 1; for (let i = Math.max(0, k - w); i <= Math.min(n - 1, k + w); i++) q = lost[i] ? 0 : Math.min(q, arm[h][i]); return q > 0.5; });
    return { X, U, W, seen, hang: raw.map((_, k) => { if (!seen[k]) return false; for (let i = Math.max(0, k - w); i <= Math.min(n - 1, k + w); i++) if (el[i] < 140) return false; return low[k] > 0.1 * H; }) };
  });
}

// M = move.js의 결과 · mode = arm · hand · len = 도구 길이(cm) · cg = 손에서 무게중심까지의 거리 ÷ 도구 길이 · arm = 팔 길이(cm)
// 돌려주는 것: 회마다 가장 무거웠던 순간 { r 회, k 장, x 배수, v 그때의 빠르기(m/s), o 도구가 그린 원의 반지름(m) }와 가운데 값 now · 가장 무거운 회 top · 가장 가벼운 회 low
export function feltOf(M, { mode, len = 0, cg = 0, arm = 0, cm = 170 }) {
  if (!M.hands || !(mode === 'arm' || mode === 'hand')) return null;
  const F = M.F, n = M.n, big = arm ? arm / ((FORE + UPPER) * cm) : 1, d = mode === 'arm' ? cg * len / 100 : 0, m = Math.max(2, Math.round((mode === 'hand' ? 0.2 : 1 / 6) * F)), both = mode === 'hand' && M.both, v = new Array(n).fill(NaN), who = new Array(n).fill(-1), fast = new Array(n).fill(NaN), ring = new Array(n).fill(NaN), tug = new Array(n).fill(NaN), up = new Array(n).fill(false);
  const L = both ? [{ X: M.hands[0].X.map((p, k) => [0, 1].map(i => (p[i] + M.hands[1].X[k][i]) / 2)), U: M.hands[0].U, W: M.hands[0].W.map((a, k) => Math.max(a, M.hands[1].W[k])), seen: M.hands[0].seen.map((a, k) => a || M.hands[1].seen[k]), hang: M.hands[0].hang }] : M.hands;
  L.forEach((h, j) => {
    const g = fit(h.X.map((p, k) => [(p[0] + h.U[k][0] * d) * big, (p[1] + h.U[k][1] * d) * big]), h.W, m, F);
    for (let k = m; k < n - m; k++) { if (!(mode === 'arm' ? h.hang[k] : h.seen[k])) continue; const f = [g[k].a[0], g[k].a[1] - G], x = Math.hypot(...f) / G; if (!(x >= 0 && x < SHOW[1])) continue; if (mode === 'arm') { const u = h.U[k], c = -(f[0] * u[0] + f[1] * u[1]) / ((Math.hypot(...f) || 1e-6) * (Math.hypot(...u) || 1e-6)); if (c < 0.82) continue; }   // 당기는 쪽이 팔과 35° 넘게 어긋나면 손을 잘못 읽은 것이다
      if (!(v[k] >= x)) { const [vx, vy] = g[k].v, [ax, ay] = g[k].a, s = Math.hypot(vx, vy) || 1e-6; v[k] = x; who[k] = j; fast[k] = s; ring[k] = s * s / (Math.abs(vx * ay - vy * ax) / s || 1e-6); tug[k] = Math.abs(vx * f[0] + vy * f[1]) / s / G; up[k] = vy < 0; } }
  });
  // 앞뒤로 이어서 읽힌 장만 믿고, 한 장만 튄 값은 앞뒤 장의 가운데 값으로 눌러 둔다
  const calm = v.map((x, k) => (fin(x) && fin(v[k - 1]) && fin(v[k + 1]) ? med([v[k - 1], x, v[k + 1]]) : NaN));
  const q = peaks(M.good, calm, fast, { d, who, all: calm, ...(mode === 'hand' ? { up } : {}) }); if (q) for (const r of q.reps) { r.o = ring[r.k]; r.t = tug[r.k]; } return q;
}
// 회마다 가장 무거웠던 순간. 두 번은 되어야 하고, 절반도 못 읽었으면 내지 않는다
export function peaks(reps, x, fast, more = {}) {
  const L = reps.map(r => { let k = -1; for (let i = r.a; i < r.b; i++) if (fin(x[i]) && (k < 0 || x[i] > x[k])) k = i; return { r, k, x: k < 0 ? NaN : x[k], v: k < 0 ? NaN : fast[k] }; }), ok = L.filter(q => q.x > SHOW[0]);
  return ok.length < 2 || ok.length < 0.5 * L.length ? null : { reps: ok, now: med(ok.map(q => q.x)), top: ok.reduce((a, q) => (q.x > a.x ? q : a)), low: ok.reduce((a, q) => (q.x < a.x ? q : a)), n: ok.length, ...more };
}
