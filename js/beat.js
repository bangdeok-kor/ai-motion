// beat.js — 되풀이 찾기. 한 관절의 높낮이만 보면 손이 몸에 가려지는 순간마다 엉뚱하게 센다. 그래서 온몸이 같은 모양으로 돌아오는 순간을 찾는다.
// 화면에 기대지 않는 계산이라 브라우저와 Node에서 같이 돈다. 자리의 단위는 부르는 쪽 그대로, 견줄 때는 몸통 길이로 나눈다.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), med = a => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1]; };
const SWAP = { 15: 16, 16: 15, 13: 14, 14: 13, 25: 26, 26: 25 };
export const LIKE = { find: 0.62, keep: 0.6, glass: 0.8 };   // 다름의 크기(0 = 똑같음, 1 = 아무 상관 없음): 되풀이로 볼 폭 · 한 회로 볼 폭 · 거울에 비춘 모습으로 볼 폭

// P = 장마다 다듬은 관절, on = 관절마다 보이는 정도(0~1), sho · hip = 두 어깨 · 두 골반의 가운데, T = 몸통 길이, F = 초당 장 수
// → { T: 한 회(장), rows: 고르게 이어진 줄마다 회가 바뀌는 자리들(장, 소수까지), two: 좌우를 번갈아 하나 } · 되풀이가 없으면 null
export function beats(P, on, sho, hip, T, F) {
  const st = Math.max(1, Math.round(F / 15)), n = Math.floor(P.length / st), f = F / st, X = [], W = [], S = [];
  // 견줄 값: 팔은 어깨에서, 머리는 어깨에서, 무릎은 골반에서, 골반은 천천히 옮겨 간 만큼을 뺀 제자리에서
  const slow = (v, m) => v.map((_, k) => { const a = v.slice(Math.max(0, k - m), k + m + 1); return a.reduce((p, q) => p + q, 0) / a.length; }), add = (j, w, g) => { const x = [0, 1].map(d => Array.from({ length: n }, (_, k) => g(k * st)[d] / T)); X.push(...x); S.push([j]); const o = Array.from({ length: n }, (_, k) => w * clamp(on[j] ? on[j][k * st] : 1, 0.12)); W.push(o, o); };
  for (const j of [15, 16, 13, 14]) add(j, 1, k => [P[k][j][0] - sho[k][0], P[k][j][1] - sho[k][1]]);
  add(0, 0.5, k => [P[k][0][0] - sho[k][0], P[k][0][1] - sho[k][1]]); for (const j of [25, 26]) add(j, 0.6, k => [P[k][j][0] - hip[k][0], P[k][j][1] - hip[k][1]]);
  const hx = slow(hip.map(p => p[0]), Math.round(2 * F)), hy = slow(hip.map(p => p[1]), Math.round(2 * F)); add('hip', 0.8, k => [hip[k][0] - hx[k], hip[k][1] - hy[k]]);
  // 몸이 쉬는 동안은 어느 때와도 비슷하다. 움직이는 동안만 센다
  const step = Array.from({ length: n }, (_, k) => { let s = 0; const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1); X.forEach((x, d) => { s += W[d][k] * (x[b] - x[a]) ** 2; }); return Math.sqrt(s) * f / (b - a || 1); }), busy = slow(step, Math.round(0.7 * f)), top = med(busy.filter(v => v > 0.3 * Math.max(...busy))) || 1, act = busy.map(v => clamp((v / top - 0.25) / 0.35));
  const live = act.reduce((a, b) => a + b, 0); if (live < 2 * f) return null;
  const V = X.map((x, d) => { let a = 0, b = 0; for (let k = 0; k < n; k++) { const w = act[k] * W[d][k]; a += w; b += w * x[k]; } const m = b / (a || 1); let v = 0; for (let k = 0; k < n; k++) v += act[k] * W[d][k] * (x[k] - m) ** 2; return v / (a || 1); });
  // 두 순간의 다름: 1 = 이 사람의 아무 두 순간
  const gap = (i, j) => { let a = 0, b = 0; for (let d = 0; d < X.length; d++) { const w = W[d][i] * W[d][j]; a += w * (X[d][i] - X[d][j]) ** 2; b += w * V[d]; } return [a, 2 * b]; };
  const lag = (L, g = gap) => { let a = 0, b = 0; for (let k = 0; k + L < n; k++) { const w = act[k] * act[k + L]; if (!w) continue; const [p, q] = g(k, k + L); a += w * p; b += w * q; } return b > 0 ? a / b : 9; };
  const lo = Math.round(0.45 * f), hi = Math.min(Math.round(7 * f), Math.floor(n / 1.9)); if (hi < lo + 4) return null; const D = []; for (let L = lo - 1; L <= hi + 1; L++) D[L] = lag(L);
  const dips = []; for (let L = lo; L <= hi; L++) if (D[L] <= D[L - 1] && D[L] <= D[L + 1]) { let up = 0; for (let i = lo - 1; i < L; i++) up = Math.max(up, D[i]); if (D[L] < LIKE.find && up - D[L] > 0.18) dips.push(L); }
  if (!dips.length) return null; const least = Math.min(...dips.map(L => D[L])), P0 = dips.find(L => D[L] <= Math.max(least + 0.1, 1.45 * least)), H = P0 >> 1;
  // 반 바퀴 뒤가 거울에 비춘 모습이면(앞 · 뒤에서 본 좌우 번갈아 하기) 또는 반 바퀴 뒤도 꽤 닮았으면(옆에서 본 좌우 번갈아 하기) 반 바퀴가 스윙 하나다
  const twin = S.map(([j], e) => { const q = S.findIndex(o => o[0] === SWAP[j]); return q < 0 ? e : q; }), glass = (i, j) => { let a = 0, b = 0; for (let e = 0; e < S.length; e++) for (const d of [0, 1]) { const m = 2 * e + d, o = 2 * twin[e] + d, w = W[m][i] * W[o][j]; a += w * (X[m][i] - (d ? 1 : -1) * X[o][j]) ** 2; b += w * V[m]; } return [a, 2 * b]; };
  const half = lag(H), mirror = lag(H, glass), two = mirror < 0.72 && mirror < 0.8 * half ? 'mirror' : half < 0.45 ? 'half' : '';
  // 본: 앞뒤 바퀴와 가장 닮은 한 바퀴. 그 가운데는 가장 느린 순간(멈췄다 가는 자리)으로 잡는다
  const like = (c, s, g = gap) => { let a = 0, b = 0, m = 0; for (let i = -H; i <= H; i++) { const x = c + i, y = s + i; if (x < 0 || y < 0 || x >= n || y >= n) continue; const [p, q] = g(x, y); a += p; b += q; m++; } return m >= 1.5 * H ? a / (b || 1) : 9; };
  let c0 = -1, best = 9; for (let c = H; c < n - H; c++) { if (act[c] < 0.5) continue; const v = [c - P0, c + P0].map(s => like(c, s)).filter(q => q < 9), q = v.length ? v.reduce((a, b) => a + b, 0) / v.length + (v.length < 2 ? 0.05 : 0) : 9; if (q < best) { best = q; c0 = c; } } if (c0 < 0) return null;
  const calm = slow(step, Math.max(1, Math.round(0.08 * f))), rest = k => calm[k] + (two ? calm[k + H < n ? k + H : k - H] || 0 : 0); let c = c0; for (let k = Math.max(0, c0 - H); k <= Math.min(n - 1, c0 + H); k++) if (rest(k) < rest(c)) c = k;
  const seek = g => Array.from({ length: n }, (_, s) => (g === gap && Math.abs(s - c) < 2 ? 0 : like(c, s, g))), A = seek(gap), Z = two === 'mirror' ? seek(glass) : null, one = two ? P0 / 2 : P0;
  // 닮음의 바닥들. 가까이 몰린 것은 더 닮은 쪽만 남긴다
  const pits = (far, side) => { const L = []; for (let s = 0; s < n; s++) if (far[s] < 1 && far[s] <= (far[s - 1] ?? 9) && far[s] <= (far[s + 1] ?? 9) && act[s] > 0.15) { let x = s; const [p, q, r] = [far[s - 1], far[s], far[s + 1]], d = p - 2 * q + r; if (p < 9 && r < 9 && d > 1e-6 && !(side > 0 && Math.abs(s - c) < 2)) x += clamp((p - r) / (2 * d), -0.5, 0.5); L.push({ s: x, v: far[s], side }); } return L; };
  // 가장 닮은 자리에서 앞뒤로 한 회씩 이어 간다. 번갈아 하는 동작은 본과 거울을 차례로 밟는다. 끊기면 남은 자리에서 새 줄을 시작한다
  const all = [...pits(A, 1), ...(Z ? pits(Z, -1) : [])], fits = o => o.v < (o.side < 0 ? LIKE.glass : LIKE.keep), rows = []; let left = all.slice();
  const next = (o, way) => { let q = null, w = 9; for (const t of left) { const g = way * (t.s - o.s) / one; if (g < 0.6 || g > 1.45 || !fits(t) || (two === 'mirror' && t.side === o.side)) continue; const e = t.v + 0.8 * Math.abs(g - 1); if (e < w) { w = e; q = t; } } return q; };
  for (;;) { const from = left.filter(fits).sort((a, b) => a.v - b.v)[0]; if (!from) break; const r = [from]; for (const way of [1, -1]) for (let o = from; (o = next(o, way)); ) way > 0 ? r.push(o) : r.unshift(o); const a = r[0].s - 0.6 * one, b = r[r.length - 1].s + 0.6 * one; left = left.filter(o => o.s < a || o.s > b); if (r.length > 1) rows.push(r); }
  const most = Math.max(0, ...rows.map(r => r.length)); if (most < 2) return null; for (let i = rows.length; i--; ) if (rows[i].length < Math.min(3, most)) rows.splice(i, 1); rows.sort((a, b) => a[0].s - b[0].s);
  // 줄마다 첫 회가 어느 쪽인가(1 = 본과 같은 쪽, -1 = 반대쪽). 쉬었다 다시 시작해도 좌우가 뒤섞이지 않게 한다. 옆모습은 짝수째와 홀수째 가운데 본과 더 닮은 쪽이 1이다
  const mean = L => L.reduce((a, b) => a + b, 0) / (L.length || 1), sides = rows.map(r => (two === 'mirror' ? r[0].side : two !== 'half' || mean(r.filter((_, i) => i % 2 === 0).map(o => o.v)) <= mean(r.filter((_, i) => i % 2).map(o => o.v)) ? 1 : -1));
  return { T: one * st, rows: rows.map(r => r.map(o => o.s * st)), sides, two: !!two, how: two, half, mirror, like: D[P0], turn: P0 * st };
}
