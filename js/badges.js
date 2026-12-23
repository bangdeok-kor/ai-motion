// badges.js — 번호표와 팔꿈치 각도 글자의 자리를 한 세트 통째로 한 번에 정한다. 다른 관절 · 방망이 · 고리 · 글자를 덮지 않고, 장이 바뀌어도 튀지 않는다(12/23 검토 AD1).
// F: 장마다 하나, 모두 화면 px
//   { grip:[x,y], ball:[x,y], R, el:[x,y], elOn, elL, elR:[x,y]|null, trunk:[x,y]|null, head:[x,y], neck:[x,y], hipEnd:[x,y], joints:[[id,x,y]...], lines:[[[x,y],[x,y]]...] }
// 돌려주는 것: 장마다 { 1, 2, 3, 4 = 번호표 가운데, L, R = 왼 · 오른 팔꿈치 각도 글자 가운데, crown }
const RB = 24.5, RL = 34, ND = 24, FAR = [62, 84, 106], NEAR = [56, 72, 92], ST = FAR.flatMap((_, l) => Array.from({ length: ND }, (_, d) => [l, d]));
const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t); };
const cut = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
const COS = Array.from({ length: ND }, (_, d) => Math.cos(d * 2 * Math.PI / ND)), SIN = Array.from({ length: ND }, (_, d) => Math.sin(d * 2 * Math.PI / ND));
export function placeBadges(F, { left = 84, right = 996, top = 904, foot = 1800 } = {}) {
  const crown = F.map(o => { const d = Math.hypot(o.head[0] - o.neck[0], o.head[1] - o.neck[1]) || 1; return [o.head[0] + (o.head[0] - o.neck[0]) / d * 55, o.head[1] + (o.head[1] - o.neck[1]) / d * 55]; });
  const mace = F.map(o => { const d = Math.hypot(o.ball[0] - o.grip[0], o.ball[1] - o.grip[1]) || 1; return [o.grip, [o.ball[0] - (o.ball[0] - o.grip[0]) / d * o.R, o.ball[1] - (o.ball[1] - o.grip[1]) / d * o.R]]; });
  // at: 장 → 붙어 있을 점(없으면 null) · others: [자리들, 반지름, 그 자리가 붙은 점] · word: 각도 글자(이음선 없음)
  const run = (at, own, others, { head, word }) => {
    const n = F.length, cost = [], back = [], LEN = word ? NEAR : FAR, rb = word ? RL : RB;
    for (let i = 0; i < n; i++) {
      const o = F[i], a = at(i), row = new Array(ST.length).fill(0);
      if (a) ST.forEach(([l, d], s) => { const b = [a[0] + LEN[l] * COS[d], a[1] + LEN[l] * SIN[d]]; let c = LEN[l] * 0.02; const pen = (dist, need, w) => { const z = need - dist; if (z > 0) c += w * z * z / 100; };
        for (const [id, x, y] of o.joints) if (!own.includes(id)) pen(Math.hypot(b[0] - x, b[1] - y), rb + 16, 6);
        for (const L of o.lines) pen(seg(b, ...L), rb + 8, 2.2); pen(seg(b, ...mace[i]), rb + 10, 4); pen(Math.hypot(b[0] - o.ball[0], b[1] - o.ball[1]), o.R + rb + 6, 4);
        if (head) pen(Math.hypot(b[0] - o.head[0], b[1] - o.head[1]), rb + 44, 2.5); else pen(Math.hypot(b[0] - o.grip[0], b[1] - o.grip[1]), rb + 40, 8); if (o.trunk) pen(Math.hypot(b[0] - o.trunk[0], b[1] - o.trunk[1]), rb + 38, 6);
        for (const [Q, r2, from] of others) if (Q && Q[i]) { pen(Math.hypot(b[0] - Q[i][0], b[1] - Q[i][1]), rb + r2 + 10, 8); if (!word) pen(seg(Q[i], a, b), r2 + 8, 8); if (from) { const e = from(i); if (e) pen(seg(b, e, Q[i]), rb + 6, 5); } }
        if (!word && cut(a, b, ...mace[i])) c += 6; if (b[0] < left + 34 || b[0] > right - 34 || b[1] < top + 70 || b[1] > foot) c += 30; row[s] = c; });
      if (!i) { cost.push(row); back.push(null); continue; }
      const p = cost[i - 1], m = [], fr = [];
      ST.forEach(([l, d], q) => { let best = 1e9, w = 0; for (let dl = -1; dl <= 1; dl++) for (let dd = -2; dd <= 2; dd++) { const l2 = l + dl; if (l2 < 0 || l2 >= LEN.length) continue; const q2 = l2 * ND + (d + dd + ND) % ND, v = p[q2] + 0.35 * dd * dd + 0.5 * dl * dl; if (v < best) { best = v; w = q2; } } m[q] = best + row[q]; fr[q] = w; }); cost.push(m); back.push(fr);
    }
    let q = cost[n - 1].indexOf(Math.min(...cost[n - 1])); const off = []; for (let i = n - 1; i >= 0; i--) { const [l, d] = ST[q]; off[i] = [LEN[l] * COS[d], LEN[l] * SIN[d]]; if (back[i]) q = back[i][q]; }
    return off.map((_, i) => { const a = at(i); if (!a) return null; const w = off.slice(Math.max(0, i - 2), i + 3); return [a[0] + w.reduce((s, v) => s + v[0], 0) / w.length, a[1] + w.reduce((s, v) => s + v[1], 0) / w.length]; });
  };
  const hip = F.map(o => [o.hipEnd[0] + 84, o.hipEnd[1]]), aE = k => (F[k].elOn === false ? null : F[k].el), aG = k => F[k].grip, aC = k => crown[k], aL = k => F[k].elL, aR = k => F[k].elR; let Q1, Q2, Q3, QL, QR;
  for (let i = 0; i < 4; i++) {
    const B = [[Q1, RB, aE], [Q2, RB, aG], [Q3, RB, aC], [hip, RB, null], [QL, RL, null], [QR, RL, null]], but = j => B.filter((_, q) => q !== j);
    QL = B[4][0] = run(aL, [13], but(4), { head: true, word: true }); QR = B[5][0] = run(aR, [14], but(5), { head: true, word: true });
    Q3 = B[2][0] = run(aC, [], but(2), { head: false }); Q2 = B[1][0] = run(aG, [15, 16], but(1), { head: true }); Q1 = B[0][0] = run(aE, [13, 14], but(0), { head: true });
  }
  return F.map((o, i) => ({ 1: Q1[i], 2: Q2[i], 3: Q3[i], 4: hip[i], L: QL[i], R: QR[i], crown: crown[i] }));
}
