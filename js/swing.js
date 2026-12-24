// swing.js — 장마다 찾은 관절과 방망이 끝 → 스윙 하나하나(가장 낮은 순간이 가운데) · 빠르기 · 손에 걸리는 무게 · 관절 각도.
// 화면에 기대지 않는 계산이라 브라우저와 Node에서 같이 돈다. 자리의 단위는 영상 세로 길이 = 1(가로는 asp를 곱해 맞춘다). cm는 키로 어림한다.
export const G = 9.81;
const PASS = 1;      // 가장 낮은 순간에 이만큼은 빨라야 스윙(m/s)
const REST = 1.8;    // 앞 스윙과 이 세트 박자의 이만큼 넘게 떨어지면 그 사이에 쉰 것이다
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const med = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; };
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), span = a => Math.max(...a) - Math.min(...a);

// 튼튼한 국소 2차 맞춤: 자리 · 속도 · 가속도 (튄 장은 스스로 무게를 줄인다). 「튀었다」의 자는 가운데 값과 위쪽 20% 값을 같이 본다: 가만히 선 장이 많은 영상에서 움직이는 장이 튄 것으로 몰리지 않게
export function fit(x, w0, m, F, it = 4) {
  const n = x.length, D = x[0].length, out = x.map(() => ({ p: [], v: [], a: [] })); let rw = new Float64Array(n).fill(1);
  for (let q = 0; q < it; q++) {
    for (let k = 0; k < n; k++) {
      const a = Math.max(0, k - m), b = Math.min(n, k + m + 1), S = [0, 0, 0, 0, 0], Y = Array.from({ length: D }, () => [0, 0, 0]);
      for (let i = a; i < b; i++) { const u = (i - k) / F, z = 1 - Math.pow(Math.abs(i - k) / (m + 1), 3), w = z * z * z * (w0 ? w0[i] : 1) * rw[i]; let c = w; for (let j = 0; j < 5; j++) { S[j] += c; c *= u; } for (let d = 0; d < D; d++) { Y[d][0] += w * x[i][d]; Y[d][1] += w * u * x[i][d]; Y[d][2] += w * u * u * x[i][d]; } }
      const [s0, s1, s2, s3, s4] = S, det = s0 * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s2 * s3) + s2 * (s1 * s3 - s2 * s2) || 1e-12;
      for (let d = 0; d < D; d++) {
        const [y0, y1, y2] = Y[d];
        out[k].p[d] = (y0 * (s2 * s4 - s3 * s3) - s1 * (y1 * s4 - y2 * s3) + s2 * (y1 * s3 - y2 * s2)) / det;
        out[k].v[d] = (s0 * (y1 * s4 - y2 * s3) - y0 * (s1 * s4 - s2 * s3) + s2 * (s1 * y2 - s2 * y1)) / det;
        out[k].a[d] = 2 * (s0 * (s2 * y2 - s3 * y1) - s1 * (s1 * y2 - s2 * y1) + y0 * (s1 * s3 - s2 * s2)) / det;
      }
    }
    const r = x.map((v, k) => Math.hypot(...v.map((c, d) => c - out[k].p[d]))), q = r.slice().sort((a, b) => a - b), s = Math.max(1.48 * q[n >> 1], 0.7 * q[Math.floor(0.8 * (n - 1))]) + 1e-6; rw = r.map(v => 1 / Math.pow(Math.max(1, v / (1.5 * s)), 2));
  }
  return out;
}
const corr = (a, b) => { const n = a.length, ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n; let x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { x += (a[i] - ma) * (b[i] - mb); y += (a[i] - ma) ** 2; z += (b[i] - mb) ** 2; } return x / Math.sqrt(y * z || 1); };
const medW = (v, m) => v.map((_, k) => med(v.slice(Math.max(0, k - m), k + m + 1)));
// 순간 튐 거르기: 앞뒤 m장의 가운데 값에서 lim보다 벗어난 점은 가운데 값으로 바꾼다
const calm = (X, m, lim) => { const a = medW(X.map(p => p[0]), m), b = medW(X.map(p => p[1]), m); return X.map((p, k) => (Math.hypot(p[0] - a[k], p[1] - b[k]) > lim ? [a[k], b[k]] : p)); };

// J = read.js의 track() 결과. H = 키(m). 못 재면 { empty: 까닭 }
export function swings(J, { H = 1.7, scale = 0 } = {}) {
  const A = J.asp, F = J.fps, n = J.out.length, t = J.out.map(o => o.t), f = s => Math.max(1, Math.round(s * F)), none = why => ({ empty: why, hearts: [], n, F, t });   // 창은 모두 초로 정한다(초당 장수가 달라도 같은 길이)
  const lost = J.raw.map(p => !p); if (n < f(1.5) || lost.filter(Boolean).length > 0.4 * n) return none('nobody');
  const flat = p => p.map(z => [z[0] * A, z[1]]), raw = J.raw.map(p => p && flat(p));
  for (let i = 0; i < n; i++) if (!raw[i]) { let a = i - 1, b = i + 1; while (a >= 0 && !raw[a]) a--; while (b < n && lost[b]) b++; const pa = a >= 0 ? raw[a] : null, pb = b < n ? flat(J.raw[b]) : null; raw[i] = !pa ? pb : !pb ? pa : pa.map((z, j) => [z[0] + (pb[j][0] - z[0]) * (i - a) / (b - a), z[1] + (pb[j][1] - z[1]) * (i - a) / (b - a)]); }
  const vis = j => medW(J.raw.map(p => (p ? p[j][2] : 0)), f(0.05)), S = X => fit(X, null, f(0.13), F).map(o => o.p), S2 = X => fit(X, null, f(0.07), F).map(o => o.p);
  const head = S(raw.map(p => [(p[7][0] + p[8][0] + p[0][0]) / 3, (p[7][1] + p[8][1] + p[0][1]) / 3])), ear = S(raw.map(p => mid(p[7], p[8]))), sho = S(raw.map(p => mid(p[11], p[12]))), hip = S(calm(raw.map(p => mid(p[23], p[24])), f(0.35), 0.035)), ank = S(calm(raw.map(p => mid(p[27], p[28])), f(0.35), 0.03));
  const P = raw.map(() => ({})), put = (j, X) => X.forEach((p, k) => { P[k][j] = p; });
  for (const j of [0, 11, 12, 13, 14, 15, 16]) put(j, S2(raw.map(p => p[j])));
  { const hw = S(calm(raw.map(p => [(p[24][0] - p[23][0]) / 2, (p[24][1] - p[23][1]) / 2]), f(0.35), 0.012)); put(23, hip.map((p, k) => [p[0] - hw[k][0], p[1] - hw[k][1]])); put(24, hip.map((p, k) => [p[0] + hw[k][0], p[1] + hw[k][1]])); }
  for (const j of [25, 26, 27, 28]) put(j, S(calm(raw.map(p => p[j]), f(0.35), 0.025)));
  // 자: 키로 어림한다(곧게 선 장에서 어깨~골반 · 골반~발목 · 어깨~발목 · 코~발목)
  let K = [...Array(n).keys()].filter(k => Math.abs(sho[k][0] - hip[k][0]) < 0.03); if (K.length < 5) K = [...Array(n).keys()];
  const D = (a, b) => med(K.map(k => Math.abs(a[k][1] - b[k][1]))), est = [0.288 * H / D(sho, hip), 0.491 * H / D(hip, ank), 0.779 * H / D(sho, ank), 0.891 * H / D(raw.map(p => p[0]), ank)], sc = scale || med(est);
  const B = J.out.map(o => [o.head[0] * A, o.head[1]]), w = J.out.map(o => clamp(o.q, 0.15, 1)), bf = fit(B, w, f(1 / 6), F), bp = fit(B, w, f(0.1), F).map(o => o.p);
  // 손이 느끼는 무게 ÷ 방망이 무게 = |가속도 - 중력| ÷ 중력, 그리고 손이 당겨지는 쪽(가만히 들고 있으면 1배, 아래쪽)
  const load = bf.map(o => Math.hypot(o.a[0] * sc, o.a[1] * sc - G) / G), pull = bf.map(o => [-(o.a[0] * sc) / G, 1 - o.a[1] * sc / G]);
  const len = J.out.map((o, k) => dist(bp[k], [o.grip[0] * A, o.grip[1]])), L95 = len.slice().sort((a, b) => a - b)[Math.floor(n * 0.95)], ratio = fit(len.map(v => [v / L95]), null, f(0.1), F).map(o => o.p[0]);
  // 스윙: 방망이 끝이 골반 쪽까지 내려가 가장 낮은 순간. 어깨 위에서 떨어져 진자처럼 지나가고(초속 3~4.5m) 다시 어깨 위로 올라와야 스윙이다.
  // 늘어뜨린 채 서 있기 · 내려놓기 · 들고 걸어오기는 가장 낮은 곳에서 거의 멈춰 있거나 어깨 위로 올라오지 않아서 세지 않는다
  const y = bp.map(p => p[1]), low = [], e0 = f(1 / 6), e1 = f(0.4), rise = f(2), edge = f(0.7), e2 = f(0.1), over = (a, b) => { for (let i = Math.max(0, a); i <= Math.min(n - 1, b); i++) if (y[i] < sho[i][1]) return true; return false; };
  const fast = k => { const a = Math.max(0, k - e2), b = Math.min(n - 1, k + e2); return Math.hypot(...[0, 1].map(d => bf[k].v[d] - (hip[b][d] - hip[a][d]) * F / (b - a))) * sc; };   // 몸이 움직이는 빠르기를 뺀 방망이 끝의 빠르기
  for (let k = e0; k < n - e0; k++) { let ok = y[k] > sho[k][1] + 0.45 * (hip[k][1] - sho[k][1]); for (let i = Math.max(0, k - e1); ok && i <= Math.min(n - 1, k + e1); i++) if (y[i] > y[k] || (y[i] === y[k] && i < k)) ok = false; if (ok && fast(k) > PASS && (k < edge || over(k - rise, k)) && (k > n - 1 - edge || over(k, k + rise))) low.push(k); }
  if (!low.length) return none('still');
  const back = P.reduce((s, p) => s + Math.sign(p[12][0] - p[11][0]), 0) / n > 0.5;   // 등을 보이고 섰나(앞에서 찍으면 등 뒤가 몸에 가려 힘을 말하지 않는다)
  const T = low.length > 1 ? Math.round(med(low.slice(1).map((k, i) => k - low[i]))) : f(1.7), near = (p, q) => q - p <= REST * T, hearts = low.map((k, i) => {
    // 스윙과 스윙의 경계는 두 순간의 가운데. 처음 · 끝과 쉬었던 자리에서는 반 박자까지만 그 스윙으로 본다
    const a = i && near(low[i - 1], k) ? Math.round((low[i - 1] + k) / 2) : Math.max(0, k - Math.round(T / 2)), b = i < low.length - 1 && near(k, low[i + 1]) ? Math.round((k + low[i + 1]) / 2) : Math.min(n, k + Math.round(T / 2)), pick = (X, c = 0) => X.slice(a, b).map(p => p[c]);
    const whole = k - a >= 0.42 * T && b - k >= 0.42 * T && lost.slice(a, b).filter(Boolean).length < 0.1 * (b - a);   // 앞뒤가 잘리지 않고 끝까지 보인 스윙만 폭을 말한다
    let pk = k; for (let j = Math.max(0, k - f(0.23)); j <= Math.min(n - 1, k + f(0.23)); j++) if (load[j] > load[pk]) pk = j;
    const bx = span(pick(bp)), hx = span(pick(head)), px = span(pick(hip)), vp = Math.hypot(...bf[pk].v) * sc, dg = dist(bp[pk], [J.out[pk].grip[0] * A, J.out[pk].grip[1]]) * sc;
    const step = Math.max(...B.slice(a, b).map((p, i) => (a + i ? dist(p, B[a + i - 1]) : 0))) * sc * F, off = Math.max(...B.slice(a, b).map((p, i) => dist(p, bp[a + i]))) * sc, clean = step < 11.5 && off < 0.24;   // 길이 튀지 않았나: 한 장 사이 빠르기 · 다듬은 길과 벌어진 거리
    const ok = back && F >= 25 && clean && ratio[pk] >= 0.88 && load[pk] / (1 + vp * vp / (G * dg)) < 2.2;   // F = 재는 간격(1초에 몇 번). 이 앱은 늘 30이라 F >= 25는 다른 간격으로 부를 때를 위한 빗장이다. 영상 자체의 장수는 J.real에 있다(12/23: 9초 영상을 24 · 20 · 15장으로 낮춰도 3.77배가 3.82 · 3.84 · 3.91배)
    return { ok, clean, whole, k, t: t[k], a, b, dir: bf[k].v[0] > 0 ? 1 : -1, pk, load: load[pk], v: Math.hypot(...bf[k].v) * sc, ball: bx * sc, head: hx * sc, hip: px * sc, r: corr(pick(bp), pick(head)), gap: Math.max(...[-2, -1, 0, 1, 2].map(d => dist(P[clamp(k + d, 0, n - 1)][15], P[clamp(k + d, 0, n - 1)][16]))) * sc, q: J.out.slice(Math.max(0, k - 8), k + 9).reduce((s, o) => s + o.q, 0) / 17 };
  });
  if (hearts.filter(h => h.clean).length < hearts.length / 2) for (const h of hearts) h.clean = h.ok = false;   // 절반도 못 따라간 영상이면 나머지 길도 믿지 않는다
  const alt = hearts.length > 1 && hearts.slice(1).filter((h, i) => h.dir !== hearts[i].dir).length / (hearts.length - 1) > 0.5, one = hearts.filter(h => h.gap > 0.28).length >= Math.max(1, hearts.length * 0.35);
  // 보이는 팔만 그린다: 가려진 팔은 추적기가 몸통 위에 짧게 지어낸다. 두 손으로 하나를 쥐면 두 손목은 붙어 있어야 한다
  const V = {}; for (const j of [13, 14, 15, 16]) V[j] = vis(j);
  const U = 0.186 * H / sc, bad = t.map((_, k) => {
    const o = {}, g = dist(P[k][15], P[k][16]) * sc, wk = V[15][k] < V[16][k] ? 15 : 16;
    for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) { const a = dist(P[k][s], P[k][e]), b = dist(P[k][e], P[k][w]); o[e] = V[e][k] < 0.5 || (a < 0.45 * U && b < 0.45 * U); o[w] = o[e] || V[w][k] < 0.22 || (!one && w === wk && g > 0.3); if (o[w]) o[e] = true; }
    return o;
  });
  const soft = h => h.map((_, k) => { const s = h.slice(Math.max(0, k - 2), k + 3); return s.reduce((a, v) => a + v, 0) / s.length; });
  const arm = {}; for (const j of [13, 14, 15, 16]) arm[j] = soft(medW(bad.map(o => (o[j] ? 0 : 1)), f(0.07)));
  // 한 손이면 쥔 쪽(0 = 화면 왼쪽 손, 1 = 오른쪽 손, -1 = 두 손): 방망이를 따라간 손 후보로 정하고, 가운데로 잡힌 장은 가까운 손목으로
  const who = !one ? t.map(() => -1) : medW(J.out.map((o, k) => (o.hold === 1 ? 0 : o.hold === 2 ? 1 : dist(P[k][15], bp[k]) < dist(P[k][16], bp[k]) ? 0 : 1)), f(0.2));
  // 손바닥 가운데 = 손목에서 방망이 쪽으로 키의 4.5%(약 8cm). 손목 점을 그대로 쓰면 손이 실제보다 그만큼 높게 나온다(손잡이를 직접 찾은 값과 견줘 정함)
  const palm = S2(J.out.map((o, k) => { const g = [o.grip[0] * A, o.grip[1]], d = dist(g, bp[k]) || 1, u = Math.min(0.5, 0.045 * H / sc / d); return [g[0] + (bp[k][0] - g[0]) * u, g[1] + (bp[k][1] - g[1]) * u]; }));
  return { back, F, n, t, sc, est, ratio, arm, who, q: J.out.map(o => o.q), shin: med(ank.map(p => p[1])) > 0.975 ? 0.3 : 1, grip: palm, P, ball: bp, vel: bf.map(o => o.v), load, pull, head, ear, sho, hip, ank, hearts, alt, one, T, R: J.R, ang: angles(J, P, arm, sho, hip, F, sc * 100, H), r: corr(bp.map(p => p[0]), head.map(p => p[0])), rh: corr(bp.map(p => p[0]), hip.map(p => p[0])) };
}

// ---------- 관절 각도(장마다, 도). 안 보이는 팔은 NaN ----------
// elL · elR 팔꿈치(180 = 다 편 팔) · shL · shR 팔을 든 각도(0 = 옆구리에 붙임, 180 = 머리 위) · trunk 몸통 기울기(+ 화면 오른쪽) · sho · hip 어깨선 · 골반선 기울기(+ 오른쪽이 내려감) · knL · knR 무릎
export const ANGLES = ['elL', 'elR', 'shL', 'shR', 'trunk', 'sho', 'hip', 'knL', 'knR'];
const between = (u, v) => { let d = 0, a = 0, b = 0; for (let i = 0; i < u.length; i++) { d += u[i] * v[i]; a += u[i] * u[i]; b += v[i] * v[i]; } return Math.acos(clamp(d / Math.sqrt(a * b || 1), -1, 1)) * 180 / Math.PI; };
const sub = (a, b) => a.map((v, i) => v - b[i]), rank = (X, p) => { const s = X.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
// 뒤에서 찍으면 팔이 앞뒤로도 접힌다. 자세 추정의 입체값은 손이 목 뒤로 넘어갈 때 팔꿈치를 60도쯤 더 펴진 것으로 본다(12/23 확인: 보이는 아래팔 길이로는 나올 수 없는 각도).
// 그래서 팔 길이(그 영상에서 가장 길게 보인 길이, 키로 정한 범위 안)와 화면에 보이는 길이의 차이로 깊이를 되살려 셈한다. 앞뒤 방향만 입체 추정에서 가져온다.
export function angles(J, P, arm, sho, hip, F, cm, H) {
  const n = P.length, out = {}, W = J.wld || [], dim = W.filter(Boolean).length > 0.6 * n;
  const three = f => fillSmooth(P.map((_, k) => (W[k] ? f(W[k]) : NaN)), F), flat = f => fillSmooth(P.map((p, k) => f(p, k)), F), bend = (a, b, c) => (dim ? three(w => between(sub(w[a], w[b]), sub(w[c], w[b]))) : flat(p => between(sub(p[a], p[b]), sub(p[c], p[b]))));
  const depth = (a, b) => (dim ? fillSmooth(P.map((_, k) => (W[k] ? (W[k][b][2] - W[k][a][2]) * 100 : NaN)), F) : P.map(() => 9));   // + = b가 a보다 카메라에서 멀다
  for (const [s, e, w, h, q] of [[11, 13, 15, 23, 'L'], [12, 14, 16, 24, 'R']]) {
    const v2 = (p, a, b) => [(p[a][0] - p[b][0]) * cm, (p[a][1] - p[b][1]) * cm], len = (a, b) => P.map(p => Math.hypot(...v2(p, a, b))), lu = len(s, e), lf = len(w, e), seen = X => X.filter((_, k) => arm[e][k] > 0.5);
    const real = (X, std) => { const o = seen(X); return clamp(o.length > 20 ? rank(o, 0.9) : std, 0.88 * std, 1.12 * std); }, U = real(lu, 18.6 * H), L = real(lf, 14.6 * H), zu = depth(s, e), zf = depth(e, w), mp = bend(s, e, w);
    const geo = P.map((p, k) => { const u = v2(p, s, e), f = v2(p, w, e), uz = Math.sqrt(Math.max(0, U * U - lu[k] ** 2)) * clamp(zu[k] / 6, 0, 1), fz = Math.sqrt(Math.max(0, L * L - lf[k] ** 2)); return Math.acos(clamp((u[0] * f[0] + u[1] * f[1] - uz * fz * clamp(zf[k] / 5, -1, 1)) / ((Math.hypot(lu[k], uz) || 1) * Math.max(L, lf[k])), -1, 1)) * 180 / Math.PI; });
    // 아래팔이 화면 안쪽을 곧장 가리키면(짧게 보이면) 두 어림의 가운데를 쓴다
    out['el' + q] = fillSmooth(geo.map((g, k) => { const m = clamp((lf[k] / L - 0.45) / 0.3, 0, 1); return Number.isFinite(mp[k]) ? m * g + (1 - m) * (g + mp[k]) / 2 : g; }), F);
    out['sh' + q] = flat((p, k) => { const u = v2(p, e, s), t = v2(p, h, s); return Math.acos(clamp((u[0] * t[0] + u[1] * t[1]) / (Math.max(U, lu[k]) * (Math.hypot(...t) || 1)), -1, 1)) * 180 / Math.PI; });
  }
  out.knL = bend(23, 25, 27); out.knR = bend(24, 26, 28); out.hiL = bend(11, 23, 25); out.hiR = bend(12, 24, 26);   // hi = 골반에서 접힌 각도(180 = 곧게 섬)
  out.trunk = flat((p, k) => Math.atan2(sho[k][0] - hip[k][0], hip[k][1] - sho[k][1]) * 180 / Math.PI);
  out.sho = flat(p => Math.atan2(p[12][1] - p[11][1], Math.abs(p[12][0] - p[11][0])) * 180 / Math.PI);
  out.hip = flat(p => Math.atan2(p[24][1] - p[23][1], Math.abs(p[24][0] - p[23][0])) * 180 / Math.PI);
  for (const [q, j] of [['elL', 15], ['elR', 16], ['shL', 13], ['shR', 14]]) out[q] = out[q].map((v, k) => (arm[j][k] > 0.5 ? v : NaN));
  return out;
}
// 빈 장은 앞뒤로 잇고, 튀는 값은 가운데 값으로 누른 뒤 0.07초 창으로 다듬는다
function fillSmooth(v, F) {
  const n = v.length, ok = v.map((x, i) => (Number.isFinite(x) ? i : -1)).filter(i => i >= 0);
  if (!ok.length) return v;
  const z = v.slice(); let j = 0;
  for (let i = 0; i < n; i++) if (!Number.isFinite(z[i])) { while (j < ok.length && ok[j] < i) j++; const b = ok[j], a = ok[j - 1]; z[i] = a == null ? v[b] : b == null ? v[a] : v[a] + (v[b] - v[a]) * (i - a) / (b - a); }
  return fit(medW(z, Math.max(1, Math.round(0.07 * F))).map(x => [x]), null, Math.max(1, Math.round(0.1 * F)), F, 2).map(o => o.p[0]);
}
