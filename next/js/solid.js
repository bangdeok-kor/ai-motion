// solid.js — 뒤에서 찍은 영상 하나로 몸과 방망이의 앞뒤 자리를 되살린다. 옆 · 위에서 돌려 보는 그림에만 쓰고, 여기서 나온 거리를 숫자로 말하지 않는다.
// 쓰는 사실 여섯: 자루의 길이는 늘 같다 · 멀수록 작게 보인다 · 등 뒤에 있을 때와 몸 앞에 있을 때를 안다(단계) · 방망이는 순간 이동하지 않는다 · 몸을 뚫고 지나가지 않는다 · 머리 뒤로 넘긴 손은 머리보다 앞에 있을 수 없다.
// 좌표(m): x 화면 오른쪽 · y 아래 · z 카메라에서 먼 쪽(몸 앞). 가운데는 두 발 사이, y = 0은 발목 높이.
import { fit } from './swing.js?v=9';
import { phaseAt } from './grade.js?v=9';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), med = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; };
const pc = (a, u) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(u * a.length))] : NaN; };
const JN = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

// A = swings()의 결과, W = 장마다 입체 추정값(J.wld), tall = 세로로 찍은 영상인가, H = 키(m) → 앞뒤 자리만 모은 작은 묶음(예시 파일에 그대로 싼다). 못 하면 null
export function depths(A, W, { tall = false, H = 1.7, D = 0 } = {}) {
  const n = A.n, F = A.F, sc = A.sc, m = s => Math.max(1, Math.round(s * F));
  if (!W || !A.back || W.filter(Boolean).length < 0.6 * n) return null;
  D = D || (tall ? 0.82 : 1.45) * sc;   // 휴대폰 기본 렌즈(26mm 상당, 흔들림 보정으로 조금 잘린 것)로 본 카메라까지의 거리
  const line = (v, w0, s) => fit(v.map(q => [q]), w0, m(s), F).map(o => o.p[0]), smooth = (v, s) => line(fill(v), null, s), wz = (j, s) => smooth(W.map(w => (w ? w[j][2] : NaN)), s);   // 골반 가운데가 0, + = 카메라에서 멀다
  const Z = {}; for (const j of JN) Z[j] = wz(j, j > 22 ? 0.4 : 0.12);
  for (const [a, b] of [[25, 26], [27, 28]]) { const q = (med(Z[a]) + med(Z[b])) / 2; for (const j of [a, b]) Z[j] = Z[j].map(v => 0.5 * v + (a > 26 ? 0 : 0.25 * q)); }   // 다리는 뒤에서 잘 안 보인다. 서 있는 자리로 당겨 둔다
  // 팔: 보이는 길이와 실제 길이의 차이가 앞뒤 기울기다. 앞이냐 뒤냐만 입체 추정에서 가져온다
  const gapZ = {}; for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) for (const [a, b, std] of [[s, e, 0.186 * H], [e, w, 0.146 * H]]) {
    const l = A.P.map(p => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]) * sc), L = clamp(pc(l, 0.9), 0.88 * std, 1.12 * std), sg = smooth(W.map(q => (q ? clamp((q[b][2] - q[a][2]) / 0.06, -1, 1) : NaN)), 0.1), o = gapZ[b] = l.map(v => Math.sqrt(Math.max(0, L * L - v * v)));
    Z[b] = smooth(o.map((v, k) => Z[a][k] + sg[k] * v), 0.1);
  }
  // 방망이가 어깨 아래에 있는 동안 자루는 어깨를 넘어 등 뒤로 늘어져 있다. 그러니 쥔 손은 머리 뒤나 정수리에 있고, 방망이가 어깨 위로 올라온 다음에야 얼굴 앞으로 넘어온다(손이 어깨보다 아래면 묻지 않는다).
  // 입체 추정은 머리 뒤의 손을 앞이라고 자주 답한다. 앞이라고 한 만큼을 이 한계까지 뒤로 밀고, 팔꿈치는 두 뼈의 길이가 맞는 곳으로 옮긴다
  const mid = (w, i) => (w[7][i] + w[8][i]) / 2, hz = smooth(W.map(w => (w ? mid(w, 2) : NaN)), 0.12), high = A.ball.map((b, k) => (A.sho[k][1] - b[1]) * sc), raise = A.grip.map((g, k) => clamp(((A.sho[k][1] - g[1]) * sc + 0.1) / 0.15, 0, 1)), lim = high.map((v, k) => hz[k] + (v < 0.2 ? -0.16 + 0.31 * clamp((v + 0.3) / 0.5, 0, 1) : 0.15 + 5 * (v - 0.2)));
  for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) {
    const holds = k => A.who[k] !== (w === 15 ? 1 : 0); Z[w] = smooth(Z[w].map((v, k) => (holds(k) ? v - raise[k] * Math.max(0, v - lim[k]) : v)), 0.1);
    Z[e] = smooth(Z[e].map((v, k) => { const a = Z[s][k], b = Z[w][k], lo = Math.max(a - gapZ[e][k], b - gapZ[w][k]), hi = Math.min(a + gapZ[e][k], b + gapZ[w][k]); return lo <= hi ? clamp(v, lo, hi) : (lo + hi) / 2; }), 0.08);
  }
  const cx = med(A.ank.map(p => p[0])), y0 = med(A.ank.map(p => p[1])), one = k => (A.who[k] === 0 ? 15 : A.who[k] === 1 ? 16 : 0), zg = smooth(A.grip.map((_, k) => (one(k) ? Z[one(k)][k] : (Z[15][k] + Z[16][k]) / 2)), 0.1);
  // 자루: 손과 끝의 앞뒤 차이 d를 장마다 고른다. 멀리 있는 것은 작게 보이니 그만큼 벌려서 길이를 잰다
  const g = A.grip.map((p, k) => { const q = 1 + zg[k] / D; return [(p[0] - cx) * sc * q, (p[1] - 0.5) * sc * q]; }), bx = A.ball.map(p => (p[0] - cx) * sc), by = A.ball.map(p => (p[1] - 0.5) * sc), long = (k, d) => { const q = 1 + (zg[k] + d) / D, x = bx[k] * q - g[k][0], y = by[k] * q - g[k][1]; return Math.sqrt(x * x + y * y + d * d); };
  const ph = A.ball.map((_, k) => phaseAt(A, k)), base = med(A.hearts.map(h => med([-2, -1, 0, 1, 2].map(i => clamp(h.k + i, 0, n - 1)).map(k => Math.hypot(bx[k] - (A.grip[k][0] - cx) * sc, by[k] - (A.grip[k][1] - 0.5) * sc) * (1 + zg[k] / D)))));   // 가장 낮은 순간에는 자루가 등 뒤에 늘어져 화면과 거의 나란하다. 그때 길이가 자루 길이의 첫 어림이다
  // 방망이 끝이 몸을 뚫고 지나갈 수는 없다: 몸 너비 안에 있으면 등 뒤 단계에서는 등보다 뒤, 앞 단계에서는 가슴보다 앞이다. 옆으로 나가 있을 때는 어느 쪽인지 묻지 않고 매끄럽게 이어지는 쪽을 고른다
  const wide = clamp(med(A.P.map(p => Math.hypot(p[11][0] - p[12][0], p[11][1] - p[12][1]))) * sc / 2, 0.14, 0.26) + 0.08, inside = A.ball.map((b, k) => { const x = Math.abs(b[0] - (A.sho[k][0] + A.hip[k][0]) / 2) * sc; return clamp((wide + 0.1 - x) / 0.2, 0, 1) * clamp((b[1] - A.head[k][1]) * sc / 0.15 + 0.5, 0, 1); });   // 머리 위로 올라간 방망이는 몸과 부딪칠 일이 없다
  const solve = (L, step) => {   // 자루 길이를 L로 놓고 장마다의 앞뒤 차이를 가장 그럴듯하게 이어 본다
    const N = 61, dv = Float64Array.from({ length: N }, (_, i) => (i - 30) / 30 * 0.98 * L), K = []; for (let k = 0; k < n; k += step) K.push(k);
    const go = 9 * step, unit = (dv[1] - dv[0]) * F / (1.5 * step), jump = Float64Array.from({ length: go + 1 }, (_, i) => (i * unit) ** 2), costs = k => Float64Array.from(dv, d => { const e = (long(k, d) - L) / (0.04 * L), z = zg[k] + d, wrong = ph[k] === 0 ? 0.22 - z : ph[k] === 2 ? z + 0.27 : 0; return Math.min(9, e * e) + 14 * inside[k] * clamp(wrong / 0.25, 0, 1) + (ph[k] === 0 ? 3 * clamp(-d / 0.2, 0, 1) : 0); });
    let S = costs(K[0]); const from = [];
    for (let q = 1; q < K.length; q++) { const b = new Int16Array(N), c = costs(K[q]), T = new Float64Array(N); for (let i = 0; i < N; i++) { let v = 1e9; for (let j = Math.max(0, i - go), J = Math.min(N - 1, i + go); j <= J; j++) { const e = S[j] + jump[Math.abs(i - j)]; if (e < v) { v = e; b[i] = j; } } T[i] = v + c[i]; } from.push(b); S = T; }
    const best = Math.min(...S); let i = S.indexOf(best); const pick = [i]; for (let q = K.length - 1; q > 0; q--) { i = from[q - 1][i]; pick.push(i); } return { cost: best / K.length, d: pick.reverse().map(q => dv[q]) };
  };
  // 자루 길이는 하나뿐이다: 여러 길이를 넣어 보고, 전체가 잘 이어지는 길이 가운데 가장 짧은 것을 고른다(너무 길게 잡으면 앞뒤를 지어내도 말이 되어 버린다)
  const tries = [0.9, 0.94, 0.98, 1.02, 1.06, 1.1, 1.14].map(q => solve(q * base, 2).cost), least = Math.min(...tries); let i0 = tries.findIndex(c => c <= 1.25 * least); while (i0 < tries.length - 1 && tries[i0 + 1] < 0.97 * tries[i0]) i0++;
  const L = (0.9 + 0.04 * i0) * base, d0 = solve(L, 1).d;
  // 자루가 화면과 나란할수록 앞뒤 자리는 흐릿하다(조금만 틀려도 크게 달라진다). 그런 장은 무게를 낮추고 앞뒤 장에 맡긴 다음, 몸을 뚫은 곳만 밖으로 민다
  const d1 = line(d0, d0.map(v => 0.06 + (v / L) ** 2), 0.2), push = line(d1.map((v, k) => inside[k] * (ph[k] === 2 ? Math.min(0, -0.25 - zg[k] - v) : ph[k] === 0 ? Math.max(0, 0.2 - zg[k] - v) : 0)), null, 0.12), d = d1.map((v, k) => clamp(v + push[k], -0.98 * L, 0.98 * L));
  // 머리와, 얼굴이 보는 쪽(귀 가운데에서 코로)
  const face = [0, 2].map(i => smooth(W.map(w => (w ? w[0][i] - mid(w, i) : NaN)), 0.15));
  return { D, L, cx, y0, zg, d, hz, fa: face[0].map((v, k) => Math.atan2(v, face[1][k])), z: JN.map(j => Z[j]) };
}

// 앞뒤 자리 → 입체. q = depths()의 결과(또는 예시 파일에서 푼 것)
export function solid(A, q) {
  if (!q) return null;
  const { D, L, cx, y0 } = q, sc = A.sc, lift = (p, z) => { const m = 1 + z / D; return [(p[0] - cx) * sc * m, (p[1] - 0.5) * sc * m + (0.5 - y0) * sc, z]; };   // 화면 가운데 높이를 카메라 높이로 본다
  const P = A.P.map((p, k) => Object.fromEntries(JN.map((j, i) => [j, lift(p[j], q.z[i][k])]))), grip = A.grip.map((p, k) => lift(p, q.zg[k])), head = A.head.map((p, k) => lift(p, q.hz[k])), face = q.fa.map(a => [Math.sin(a), 0, Math.cos(a)]);
  const ball = A.ball.map((p, k) => { const b = lift(p, q.zg[k] + q.d[k]), g = grip[k], m = L / (Math.hypot(b[0] - g[0], b[1] - g[1], b[2] - g[2]) || 1); return g.map((v, i) => v + (b[i] - v) * (1 + (m - 1) * 0.6)); });
  const y = (a, b) => med(P.map(p => (p[a][1] + p[b][1]) / 2));
  // 믿고 돌려 볼 만한 스윙인가: 끝이 터무니없이 빠르거나 몸에서 너무 멀리 뒤로 가면 앞뒤를 잘못 이은 것이다
  const good = (a, b) => { let v = 0, z = 0; for (let k = Math.max(1, a); k < Math.min(b, A.n); k++) { v = Math.max(v, Math.hypot(...ball[k].map((c, i) => c - ball[k - 1][i])) * A.F); z = Math.min(z, ball[k][2]); } return v < 9 && z > -0.8; };
  const zs = A.hearts.filter(h => good(h.a, h.b)).flatMap(h => ball.slice(h.a, h.b).map(b => b[2])), back = Math.min(-0.3, zs.length ? pc(zs, 0.02) : 0), front = Math.max(0.3, zs.length ? pc(zs, 0.98) : 0);   // 도는 축은 몸이 아니라, 몸과 방망이가 지나는 자리 전체의 가운데다. 옆에서 볼 때 앞으로 뻗은 방망이까지 화면에 꽉 찬다
  // 앞뒤 움직임까지 넣어 셈한 체감 무게(배). 방망이가 카메라 쪽이나 그 반대쪽으로 누워 있을 때는 화면만 본 값보다 참값에 가깝다(test/v9/load3d.mjs)
  const near = fit(ball, null, Math.max(1, Math.round(0.2 * A.F)), A.F), raw = near.map(o => Math.hypot(o.a[0], o.a[1] - 9.81, o.a[2]) / 9.81), load = raw.map((_, k) => { let s = 0, w = 0; for (let i = -3; i <= 3; i++) if (raw[k + i] !== undefined) { s += (4 - Math.abs(i)) * raw[k + i]; w += 4 - Math.abs(i); } return s / w; });
  // 그리는 길은 앞뒤 0.2초를 2차 곡선으로 이은 자리다(굽은 곳을 깎지 않는다). 어림이 큰 몸 앞쪽은 0.36초로 더 매끈하게
  const wide = fit(ball, null, Math.max(1, Math.round(0.36 * A.F)), A.F), soft = A.ratio ? ball.map((_, k) => { let s = 0; for (let i = -4; i <= 4; i++) s += clamp((0.94 - A.ratio[clamp(k + i, 0, A.n - 1)]) / 0.1, 0, 1); return s / 9; }) : ball.map(() => 0), path = ball.map((_, k) => near[k].p.map((v, i) => v + (wide[k].p[i] - v) * soft[k]));
  // 손이 자루를 쥐게 고쳐 그릴 때 쓰는 값: 팔 길이(세트 가운데 값), 두 손으로 쥘 때 방망이 끝에 가까운 손
  const far3 = (a, b) => med(P.map(p => Math.hypot(...p[a].map((v, i) => v - p[b][i])))), bone = Object.fromEntries([[11, 13, 15], [12, 14, 16]].map(([s, e, w]) => [w, [far3(s, e), far3(e, w)]])), top = med(P.map((p, k) => { const u = ball[k].map((v, i) => (v - grip[k][i]) / L); return u.reduce((s, v, i) => s + v * (p[15][i] - p[16][i]), 0); })) > 0 ? 15 : 16;
  return { D, L, P, grip, haft: haftOf(A).map((p, k) => lift(p, q.zg[k])), ball: path, head, face, load, speed: near.map(o => Math.hypot(...o.v)), good, bone, top, who: A.who, wear: q.wear || null, eye: (0.5 - y0) * sc, pivot: [0, (y(11, 12) + y(23, 24)) / 2, (back + front) / 2], floor: med(P.map(p => Math.max(p[27][1], p[28][1]))) + 0.06, cx };
}
// 자루를 그리기 시작하는 자리. 셈에 쓰는 손(A.grip)은 추적기가 고른 한쪽 손목일 때가 많아, 두 손으로 쥐면 그린 선이 진짜 자루 옆으로 8cm쯤 비낀다.
// 그릴 때만 두 손목이 다 보이는 장에서 그 가운데(거기서 방망이 쪽으로 손바닥만큼)로 옮긴다. 숫자는 바뀌지 않는다
export function haftOf(A) {
  if (A.haft || A.one) return (A.haft ||= A.grip);
  const off = A.grip.map((g, k) => {
    const P = A.P[k], a = A.arm ? Math.min(A.arm[15][k], A.arm[16][k]) : 1, u = clamp((a - 0.3) / 0.4, 0, 1); if (u <= 0) return [0, 0];
    const m = [0, 1].map(d => (P[15][d] + P[16][d]) / 2), d = Math.hypot(A.ball[k][0] - m[0], A.ball[k][1] - m[1]) || 1, w = Math.min(0.5, 0.08 / A.sc / d); return m.map((v, i) => (v + (A.ball[k][i] - v) * w - g[i]) * u);
  });
  // 손목 하나가 가려졌다 나타날 때 선이 튀지 않게 앞뒤 네 장을 섞는다
  return (A.haft = A.grip.map((g, k) => { let x = 0, y = 0, n = 0; for (let j = Math.max(0, k - 4); j <= Math.min(off.length - 1, k + 4); j++) { const f = 5 - Math.abs(j - k); x += f * off[j][0]; y += f * off[j][1]; n += f; } return [g[0] + x / n, g[1] + y / n]; }));
}
// 체감 무게(배)와 어림에 기댄 몫. 길을 놓친 스윙은 말하지 않는다(NaN). 자루가 화면과 나란하면(등 뒤를 지날 때) 화면에서 바로 셈하고,
// 앞뒤로 누워 짧게 보일수록(몸 앞) 앞뒤까지 되살린 길로 셈한다. guess(0~1)가 크면 숫자를 흐리게 쓴다. r.turn = 앞뒤까지 되살려 돌려 볼 수 있는 스윙
export function feel(A, Q, reps) {
  reps.forEach(r => { r.turn = !!Q && Q.good(r.a, Math.min(r.b, A.n)); });
  const inn = Array.from({ length: A.n }, (_, k) => reps.find(o => k >= o.a && k < o.b)), deep = inn.map((_, k) => { let s = 0; for (let i = -4; i <= 4; i++) s += inn[clamp(k + i, 0, A.n - 1)]?.turn ? 1 : 0; return s / 9; }), guess = inn.map((_, k) => (A.ratio ? clamp((0.94 - A.ratio[k]) / 0.1, 0, 1) : 0));
  return { guess, felt: inn.map((r, k) => (r && r.loadOk ? (Q ? A.load[k] + (Q.load[k] - A.load[k]) * guess[k] * deep[k] : A.load[k]) : NaN)) };
}
function fill(v) { const o = v.slice(); let last = o.find(Number.isFinite); for (let i = 0; i < o.length; i++) if (Number.isFinite(o[i])) last = o[i]; else o[i] = last ?? 0; return o; }
