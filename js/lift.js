// lift.js — 케틀벨을 머리 위로 드는 종목(저크 · 프레스 · 스내치)의 회 세기.
// 「온몸이 같은 모양으로 돌아오는 자리」로 세면 한 회가 4~5초인 저크는 짧은 영상에서 놓치고, 스내치는 등 뒤로 올라가는 빈손을 맨 위로 잘못 본다.
// 그래서 대회에서 세듯이 센다: 몸이 서 있고 손이 머리 위에 놓인 때가 맨 위이고, 맨 위 한 번이 한 회다. 한 회의 경계는 들기 시작한 순간이다.
const fin = Number.isFinite, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), med = a => { a = a.filter(fin).sort((x, y) => x - y); return a.length ? (a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 : NaN; };
export const LIFTS = ['kjerk', 'kpress', 'ksnatch'];
const NP = 32, PART = { swing: [10, 2, 10, 10], rack: [13, 3, 11, 5] };   // 한 회를 견줄 32점을 네 토막에 나눠 놓는다: 올리기 · 맨 위 · 내리기 · 아래. 쉬는 시간이 회마다 달라도 같은 자리끼리 견준다

// P = 장마다 다듬은 관절(세로 = 1), sho · hip = 두 어깨 · 두 골반의 가운데, T = 몸통 길이, F = 초당 장 수, cm = 세로 1이 몇 cm인가, H = 키(m)
// → { T: 한 회(장), rows: 이어진 줄마다 들기 시작한 자리들, hands: 줄마다 쓴 손, tops: 맨 위들, reps, hand: 가장 많이 쓴 손 } · 맨 위가 둘이 안 되면 rows가 비어 있다
export function lifts(P, sho, hip, T, F, cm, H) {
  const n = P.length, A = 33.2 * H, tall = k => (hip[k][1] - sho[k][1]) / T, h = { L: P.map(p => (p[11][1] - p[15][1]) * cm / A), R: P.map(p => (p[12][1] - p[16][1]) * cm / A) }, U = P.map((_, k) => (tall(k) > 0.7 ? Math.max(h.L[k], h.R[k]) : 0));   // 팔 길이 = 1. 숙인 동안 등 뒤로 올라간 빈손은 세지 않는다
  // 맨 위: 팔 길이의 0.58을 넘으면 시작, 0.48 아래로 내려가면 끝(비스듬히 · 아래에서 찍으면 곧게 편 팔도 0.7쯤으로 보인다)
  const seg = []; for (let k = 0; k < n; k++) if (U[k] > 0.58) { let b = k; while (b < n && U[b] > 0.48) b++; const p = seg[seg.length - 1]; if (p && k - p.b < 0.15 * F) p.b = b; else seg.push({ a: k, b }); k = b; }
  const tops = seg.map(({ a, b }) => {
    const at = z => med(h[z].slice(a, b)), l = at('L'), r = at('R'), z = Math.min(l, r) > 0.45 ? 'B' : l > r ? 'L' : 'R', w = z === 'B' ? k => (h.L[k] + h.R[k]) / 2 : k => h[z][k]; let k = a; for (let i = a; i < b; i++) if (w(i) > w(k)) k = i;
    const top = w(k); let x = k, y = k; while (x > a && w(x - 1) > top - 0.09) x--; while (y < b - 1 && w(y + 1) > top - 0.09) y++; return { k, z, w, top, a, b, x, y, cutL: a === 0, cutR: b >= n };
  }).filter(t => t.b - t.a > 0.08 * F);
  // 두 맨 위 사이에서 손이 가장 낮았던 자리와, 거기서 들기 시작한 순간
  tops.forEach((t, i) => {
    const p = tops[i - 1], from = p ? p.b : 0; let m = from; for (let k = from; k < t.a; k++) if (t.w(k) < t.w(m)) m = k; t.low = t.a > from ? t.w(m) : NaN; t.m = m; let s = t.a; const lim = t.low + 0.15 * (t.top - t.low); while (s > m && t.w(s) > lim) s--; t.s = s; t.ok = t.a > from && t.top - t.low > 0.35;   // 손이 충분히 내려왔다 올라간 것만 한 회
  });
  // 손이 잠깐 가려져 한 번이 둘로 갈라진 것은 앞의 맨 위에 붙인다: 보통 내려가던 데까지 안 내려온 것
  const deep = med(tops.filter(t => t.ok).map(t => t.low)), real = []; for (const t of tops) { const p = real[real.length - 1]; if (p && !(t.ok && t.low < deep + Math.max(0.3, 0.2 * (p.top - deep)))) { if (t.z === p.z) { p.b = t.b; p.y = Math.max(p.y, t.top > p.top - 0.12 ? t.y : p.y); p.cutR = t.cutR; } } else real.push(t); }
  const lowM = med(real.map(t => t.low)), first = real[0]; if (first && !(first.ok && (real.length < 2 || first.low < lowM + 0.25))) first.part = true;   // 들고 있는 채로 시작한 영상의 첫 번
  for (const t of real) { const lim = lowM + 0.15 * (t.top - lowM); let d = t.y; while (d < n && t.w(d) > lim) d++; t.d = d < n ? d : -1; }   // 다 내려온 순간. 영상이 먼저 끝났으면 -1
  // 이어진 줄: 손이 바뀌거나, 보통 간격의 두 배 반 넘게 쉬면 나눈다
  const S = real.filter(t => !t.part), gap = med(S.slice(1).map((t, i) => t.s - S[i].s)), rows = []; for (const t of S) { const r = rows[rows.length - 1], p = r && r[r.length - 1]; if (p && p.z === t.z && t.s - p.s < 2.5 * gap) r.push(t); else rows.push([t]); }
  const rest = med(S.slice(1).map((t, i) => (S[i].d > 0 ? t.s - S[i].d : NaN))), swing = lowM < -0.35, part = PART[swing ? 'swing' : 'rack'], reps = [];
  for (const r of rows) r.forEach((t, i) => {
    const nx = r[i + 1], b = nx ? nx.s : t.d > 0 ? Math.min(n - 1, Math.round(t.d + (fin(rest) ? rest : 0.3 * F))) : -1; if (b < 0) return;
    const M = [t.s, t.x, t.y, clamp(t.d > 0 ? t.d : b, t.y, b), b], L = b - t.s, at = []; part.forEach((c, j) => { const last = j === part.length - 1; for (let q = 0; q < c; q++) at.push(clamp((M[j] + (M[j + 1] - M[j]) * q / (last ? c - 1 : c) - t.s) / L, 0, 1)); });
    reps.push({ a: t.s, b, mk: at, z: t.z, tail: !nx, up: t });
  });
  const by = z => S.filter(t => t.z === z).length, hand = ['B', 'R', 'L'].reduce((a, z) => (by(z) > by(a) ? z : a));
  // 들고 있는 동안 손 자리가 한 장 사이에 얼마나 튀나(팔 길이 = 1). 옆에서 찍으면 두 손이 서로 가려 왼손 · 오른손이 뒤바뀌며 튄다
  const jump = ['L', 'R'].flatMap(z => h[z].map((v, k) => (k > 1 && k < n - 2 && v > 0.3 ? Math.abs(v - (h[z][k - 2] + h[z][k + 2]) / 2) : NaN)));
  return { wob: med(jump), T: gap, turn: gap, rows: rows.map(r => r.map(t => t.s)), hands: rows.map(r => r[0].z), tops: real, reps, hand, swing, h, A, how: 'lift', two: false, sides: rows.map(r => (r[0].z === 'L' ? -1 : 1)) };
}
// 맨 위마다 더 재는 것들(표준 선수와 견주는 값). Q = lifts()의 결과 · M = move.js의 결과
//   dip1 퍼스트딥: 밀어 올리기 전에 앉은 깊이(cm) · dip2 세컨딥: 받으며 다시 앉은 깊이(cm). 0은 그 회의 맨 위에서 다 선 골반 높이
//   stack 고정한 팔이 수직에서 벌어진 각(바깥이 +) · hold 맨 위에 머문 시간(초). k1 · k2 · km = 그 순간의 장
export function readTops(Q, M) {
  const { P, hip, F, n, cm, view, skew } = M, Y = k => hip[k][1], step = 2.5 / cm, side = view === 'side' || skew; return Q.tops.filter(t => !t.part).map(t => {
    const mid = Math.round((t.x + t.y) / 2), base = med(Array.from({ length: Math.max(1, t.y - mid + 1) }, (_, i) => Y(Math.min(n - 1, mid + i)))), z = t.z === 'B' ? [15, 16] : [t.z === 'L' ? 15 : 16], out = { t, z: t.z, km: mid, base, hold: t.cutR ? NaN : (t.y - t.x + 1) / F };
    // 들기 시작한 자리에서 거꾸로 가며 가장 가까운 낮은 곳을 찾는다: 앞 회를 받으며 앉은 것까지 넘어가지 않게
    let k1 = Math.min(n - 1, t.s + Math.round(0.12 * F)); for (let i = k1; i >= Math.max(0, t.s - F); i--) { if (Y(i) > Y(k1)) k1 = i; else if (Y(k1) - Y(i) > step && i < t.s) break; }
    let e = k1; for (let i = k1; i <= Math.min(n - 1, t.x + Math.round(0.1 * F)); i++) if (Y(i) < Y(e)) e = i; let k2 = e; for (let i = e; i <= Math.min(n - 1, t.y, t.x + Math.round(0.6 * F)); i++) if (Y(i) > Y(k2)) k2 = i;
    out.k1 = k1; out.k2 = k2; out.dip1 = Math.max(0, (Y(k1) - base) * cm); out.dip2 = Math.max(0, (Y(k2) - base) * cm); out.stack = side ? NaN : med(z.map(j => { const a = P[mid][j - 4], b = P[mid][j], o = P[mid][j === 15 ? 12 : 11]; return Math.atan2((b[0] - a[0]) * Math.sign(a[0] - o[0]), a[1] - b[1]) * 180 / Math.PI; })); return out;
  });
}
// 회마다 걸린 시간이 얼마나 다른가(%). 이어진 줄 안에서만 본다
export const unevenOf = Q => { const g = Q.rows.flatMap(r => r.slice(1).map((s, i) => s - r[i])), m = med(g); return g.length >= 3 ? 100 * Math.sqrt(g.reduce((a, x) => a + (x - m) ** 2, 0) / g.length) / m : NaN; };
