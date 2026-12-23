// orbit.js — solid.js가 되살린 몸과 방망이를 돌려 가며 그린다. 돌린 각도가 0이면 영상 위의 관절선과 딱 겹친다(같은 카메라로 본 그림).
// 모든 그림이 (장, 돌린 각도)의 함수다.
import { figure, pose, hidden } from './figure.js?v=9';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
const add = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), at = (X, k) => { const i = clamp(Math.floor(k), 0, X.length - 1), j = Math.min(X.length - 1, i + 1), u = clamp(k - i); return typeof X[i] === 'number' ? lerp(X[i], Number.isFinite(X[j]) ? X[j] : X[i], u) : add(X[i], X[j], u); };
// 팔다리: [관절, 관절, 처음 굵기(m), 끝 굵기(m)]
const LIMB = [[23, 25, 0.082, 0.056], [24, 26, 0.082, 0.056], [25, 27, 0.054, 0.036], [26, 28, 0.054, 0.036], [11, 13, 0.05, 0.04], [12, 14, 0.05, 0.04], [13, 15, 0.038, 0.028], [14, 16, 0.038, 0.028]];

// view = { u0, v0, px } : 영상 가운데 높이 점의 화면 자리와 1m의 크기(px, 몸이 선 자리에서) · Q = solid()의 결과 · dist = 카메라까지의 거리(m, 영상과 겹칠 때는 Q.D)
export function lens(Q, view, { yaw = 0, pitch = 0, zoom = 1, dist = Q.D }) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = -Math.sin(pitch), [px, py, pz] = Q.pivot;   // pitch가 +면 카메라가 위로 올라간다
  return p => {
    const X = p[0] - px, Y = p[1] - py, Z = p[2] - pz, x1 = X * cy + Z * sy, z1 = -X * sy + Z * cy, y1 = Y * cp + z1 * sp, z2 = -Y * sp + z1 * cp;
    const q = dist / (dist + z2 + pz) * zoom; return [view.u0 + (x1 + px) * q * view.px, view.v0 + (y1 + py - Q.eye) * q * view.px, z2, q * view.px];
  };
}
// 자루를 쥔 손: 몸 앞이나 머리 뒤에서는 손이 가려져 자리를 놓친다. 그래도 쥔 손은 자루에 붙어 있으니, 팔 길이는 그대로 두고 손목을 손잡이로 옮긴 다음 팔꿈치를 다시 접는다.
// 굽는 쪽은 잰 팔꿈치를 따른다. 돌려 볼 때만 쓴다(a = 0이면 영상 위 관절선 그대로)
function clasp(Q, P, grip, ball, who, a) {
  if (!Q.bone || a < 0.01) return P; const u = ball.map((v, i) => v - grip[i]), l = Math.hypot(...u) || 1, O = { ...P };
  for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) {
    if (who === 0 ? w === 16 : who === 1 ? w === 15 : false) continue; const [m, n] = Q.bone[w], t = who < 0 ? (w === Q.top ? 0.055 : -0.055) : 0, H = grip.map((v, i) => v + u[i] / l * t), S = P[s], E = P[e], q = E.map((v, i) => v - H[i]), ql = Math.hypot(...q) || 1, W = H.map((v, i) => v + q[i] / ql * 0.08);
    let d = W.map((v, i) => v - S[i]), r = Math.hypot(...d) || 1; const g = Math.min(r, 0.995 * (m + n)); d = d.map(v => v / r); r = Math.max(g, Math.abs(m - n) + 0.02);
    const c = clamp((m * m - n * n + r * r) / (2 * r), -m, m), h = Math.sqrt(Math.max(0, m * m - c * c)), v = E.map((o, i) => o - S[i]), dv = v.reduce((o, z, i) => o + z * d[i], 0); let p = v.map((o, i) => o - dv * d[i]); const pl = Math.hypot(...p); if (pl < 0.04) p = p.map((o, i) => o + [w === 15 ? -0.02 : 0.02, 0.03, 0][i]); const pn = Math.hypot(...p) || 1;
    O[e] = E.map((o, i) => o + (S[i] + d[i] * c + p[i] / pn * h - o) * a); O[w] = P[w].map((o, i) => o + (S[i] + d[i] * r - o) * a);
  }
  return O;
}
const eyeOf = (Q, { yaw = 0, pitch = 0, dist = Q.D }) => { const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = -Math.sin(pitch), [px, py, pz] = Q.pivot, a = -px, b = Q.eye - py, c = -dist - pz, y = b * cp - c * sp, z = b * sp + c * cp; return [a * cy - z * sy + px, y + py, a * sy + z * cy + pz]; };

// 한 장. rect = 그림이 들어갈 자리 [X, Y, W, H], view = 그 안에서 영상과 맞춘 눈금, cam = { yaw, pitch, zoom, dist }
// u = 영상이 걷힌 정도(0이면 관절선만, 1이면 몸이 다 섰다) · from~to = 이번 스윙 · all = 다른 스윙들 [[a, b]] · felt = 장마다의 체감 무게 · q = 그림의 고운 정도
// guess = 장마다 덜 확실한 정도(그만큼 길을 가늘고 옅게) · only = 몸과 방망이만(길과 관절선 없이) · floor = 바닥을 적어도 이만큼 보인다
// fade = 이번 스윙의 길 양 끝을 이 장수만큼 서서히 지운다(첫 화면: 한 바퀴의 처음과 끝이 어긋난 자리가 매듭처럼 보이지 않게)
export function drawOrbit(x, Q, k, { rect, view, cam, u = 1, from = 0, to = -1, felt = null, guess = null, all = null, R = 0.1, q = 0.75, only = false, floor = 0, fade = 0 }) {
  const { yaw = 0, pitch = 0 } = cam, pr = lens(Q, view, cam), n = Q.P.length - 1, i = clamp(Math.floor(k), 0, n), j = Math.min(n, i + 1), f = clamp(k - i); let P = {}; for (const m of Object.keys(Q.P[i])) P[m] = add(Q.P[i][m], Q.P[j][m], f);
  const head = at(Q.head, k), ball = at(Q.ball, k), grip = at(Q.haft || Q.grip, k), away = clamp(Math.max(Math.abs(Math.sin(yaw / 2)) * 5, Math.abs(pitch) * 3)), [X, Y, W, H] = rect; P = clasp(Q, P, grip, ball, Q.who ? Q.who[i] : -1, away * u); const B = pose(P, head, grip, ball, at(Q.face, k)), eye = eyeOf(Q, cam);
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.lineCap = x.lineJoin = 'round';
  let solid = false; if (u > 0.001) { const c = figure(Q, B, W * q, H * q, { u0: (view.u0 - X) * q, v0: (view.v0 - Y) * q, px: view.px * q }, cam, { body: u, floor: u * Math.max(away, floor), R }); if (c) { solid = true; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, X, Y, W, H); } else flat(x, Q, P, head, grip, ball, pr, u, R); }
  if (only) return x.restore();
  // 방망이 끝이 지난 길: 장과 장 사이를 셋으로 나눠 둥글게 잇는다
  const way = (a, b) => { const o = []; for (let m = Math.max(0, a); m < Math.min(b, n); m++) { const p = [m - 1, m, m + 1, m + 2].map(v => Q.ball[clamp(v, 0, n)]); for (let v = 0; v < 3; v++) { const t = v / 3, t2 = t * t, t3 = t2 * t; if (m + t > b) break; o.push([m + t, p[1].map((_, i) => 0.5 * (2 * p[1][i] + (p[2][i] - p[0][i]) * t + (2 * p[0][i] - 5 * p[1][i] + 4 * p[2][i] - p[3][i]) * t2 + (3 * p[1][i] - p[0][i] - 3 * p[2][i] + p[3][i]) * t3))]); } } return o; };
  const ends = m => (fade ? clamp((m - from) / fade) * clamp((to - m) / fade) : 1);
  // 다른 스윙들의 길은 옅게, 이번 스윙의 길은 무거울수록 굵고 하늘색에 가깝게. 몸 뒤로 지나간 곳은 비쳐 보이게만
  const thin = (a, b, al, w) => { x.globalAlpha = al; x.strokeStyle = '#F5F2EB'; x.lineWidth = w; x.beginPath(); way(a, b).forEach(([, p], i) => { const c = pr(p); i ? x.lineTo(c[0], c[1]) : x.moveTo(c[0], c[1]); }); x.stroke(); };
  if (all && u > 0.02) for (const [a, b] of all) thin(a, b, 0.2 * u, 2.5);
  if (to > k && u > 0.02 && !fade) thin(Math.ceil(k), to, 0.42 * u, 3);
  if (to > k && u > 0.02 && fade) { x.strokeStyle = '#F5F2EB'; x.lineWidth = 3; const L = way(Math.ceil(k), to); for (let i = 0; i + 1 < L.length; i++) { const p = pr(L[i][1]), c = pr(L[i + 1][1]); x.globalAlpha = 0.42 * u * ends(L[i][0]); x.lineCap = 'butt'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(c[0], c[1]); x.stroke(); } x.lineCap = 'round'; }
  const heavy = m => (felt && Number.isFinite(felt[Math.floor(m)]) ? clamp((at(felt, m) - 1) / 3) : 0), done = [...way(from, k), [k, ball]], seg = [];
  for (let i = 0; i + 1 < done.length; i++) { const A = pr(done[i][1]), C = pr(done[i + 1][1]), v = heavy(done[i][0]), g = guess ? u * at(guess, done[i][0]) : 0; seg.push([A, C, v, (4 + 11 * v) * (1 - 0.5 * g) * A[3] / view.px * (view.px / 330 + 0.35), u > 0.3 && hidden(B, add(done[i][1], done[i + 1][1], 0.5), eye), 1 - 0.66 * g, ends(done[i][0])]); }
  // 두 번 지난다: 어두운 테두리를 먼저 다 긋고 그 위에 색을 얹어야 마디가 안 보인다
  for (const pass of [0, 1]) for (const [i, [A, C, v, w, back, sure, e]] of seg.entries()) { if ((!pass && (back || sure < 0.6 || e < 0.6)) || (sure < 0.6 && i % 5 > 2)) continue; x.globalAlpha = (back ? 0.2 : 1) * sure * e; x.lineWidth = pass ? w : w + 4; x.strokeStyle = pass ? `rgb(${Math.round(lerp(245, 99, v))},${Math.round(lerp(242, 205, v))},${Math.round(lerp(235, 246, v))})` : 'rgb(8,11,17)'; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(C[0], C[1]); x.stroke(); }
  // 관절선: 영상 위에 있던 그 선이다. 몸이 서면 사라진다(몸을 캔버스로 그리는 기기에서만 옅게 남는다)
  const S = add(P[11], P[12], 0.5), al = lerp(1, solid ? 0 : 0.26, u), line = LINE.map(([a, b]) => [pr(P[a]), pr(P[b])]).concat([[pr(S), pr(head)]]);
  if (al > 0.02) { for (const [w, c] of [[11, 'rgba(6,9,14,.5)'], [5.5, '#F5F2EB']]) { x.globalAlpha = al; x.strokeStyle = c; x.lineWidth = lerp(w, w * 0.45, u); x.beginPath(); for (const [p, r] of line) { x.moveTo(p[0], p[1]); x.lineTo(r[0], r[1]); } x.stroke(); } for (const m of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) { const p = pr(P[m]), r = lerp(7, 4.5, u); x.globalAlpha = Math.min(1, al * 1.8); x.beginPath(); x.arc(p[0], p[1], r + 3, 0, 7); x.fillStyle = '#0b0b0b'; x.fill(); x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fillStyle = '#fff'; x.fill(); } }
  if (u < 0.999) { const g = pr(grip), b = pr(ball), r = R * b[3]; x.globalAlpha = 1 - u; for (const [w, c] of [[9.5, 'rgba(0,0,0,.45)'], [4, '#63CDF6']]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(g[0], g[1]); x.lineTo(b[0], b[1]); x.stroke(); x.beginPath(); x.arc(b[0], b[1], r, 0, 7); x.stroke(); } }
  x.restore(); return { pr, P, ball: pr(ball), grip: pr(grip), head: pr(head), r: R * pr(ball)[3], eye };
}
const LINE = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];
// WebGL이 안 되는 기기: 캔버스로 그린 몸
function flat(x, Q, P, head, grip, ball, pr, a, R) {
  const away = 1; x.save();
  { const g = Q.floor; x.globalAlpha = a; for (const r of [0.5, 1, 1.5]) { x.beginPath(); for (let q = 0; q <= 48; q++) { const c = pr([r * Math.cos(q * Math.PI / 24), g, r * Math.sin(q * Math.PI / 24)]); q ? x.lineTo(c[0], c[1]) : x.moveTo(c[0], c[1]); } x.strokeStyle = `rgba(245,242,235,${0.3 - 0.07 * r})`; x.lineWidth = 2; x.stroke(); } }
  // 깊이 순서로 그릴 조각들. d가 클수록 멀다
  const L = [], put = (d, f) => L.push([d, f]), tone = d => { const v = clamp(0.62 - (d - Q.pivot[2]) * 0.45, 0.2, 1); return `rgb(${Math.round(52 + 62 * v)},${Math.round(62 + 68 * v)},${Math.round(78 + 76 * v)})`; };
  const cone = (A, B, ra, rb) => { const p = pr(A), q = pr(B), r1 = ra * p[3], r2 = rb * q[3], h = Math.atan2(q[1] - p[1], q[0] - p[0]), c = Math.cos(h + Math.PI / 2), s = Math.sin(h + Math.PI / 2); put((p[2] + q[2]) / 2, () => { x.globalAlpha = a * away; x.beginPath(); x.moveTo(p[0] + c * r1, p[1] + s * r1); x.arc(p[0], p[1], r1, h + Math.PI / 2, h - Math.PI / 2); x.lineTo(q[0] - c * r2, q[1] - s * r2); x.arc(q[0], q[1], r2, h - Math.PI / 2, h + Math.PI / 2); x.closePath(); x.lineWidth = 5; x.strokeStyle = 'rgba(9,12,18,.9)'; x.stroke(); x.fillStyle = tone((p[2] + q[2]) / 2); x.fill(); }); };
  for (const [m, n, ra, rb] of LIMB) cone(P[m], P[n], ra, rb);
  // 몸통: 어깨에서 골반까지 타원 여섯 켜를 이은 겉모양
  const side = [P[12][0] - P[11][0], 0, P[12][2] - P[11][2]], sl = Math.hypot(side[0], side[2]) || 1, hs = [P[24][0] - P[23][0], 0, P[24][2] - P[23][2]], hl = Math.hypot(hs[0], hs[2]) || 1, S = add(P[11], P[12], 0.5), G = add(P[23], P[24], 0.5), rings = [[-0.03, 0.17, 0.09], [0.06, 0.21, 0.115], [0.3, 0.2, 0.125], [0.6, 0.165, 0.105], [0.85, 0.17, 0.11], [1.08, 0.165, 0.115]].map(([v, w, d]) => {
    const c = add(S, G, v), t = clamp(v), sx = lerp(side[0] / sl, hs[0] / hl, t), sz = lerp(side[2] / sl, hs[2] / hl, t), n = Math.hypot(sx, sz) || 1, X = [sx / n, sz / n]; return Array.from({ length: 24 }, (_, q) => { const h = q * Math.PI / 12, e = w * Math.cos(h), f = d * Math.sin(h); return pr([c[0] + X[0] * e - X[1] * f, c[1], c[2] + X[1] * e + X[0] * f]); }); });
  { const d = pr(add(S, G, 0.4))[2]; put(d, () => { x.globalAlpha = a * away; for (const pass of [0, 1]) { x.beginPath(); for (let q = 0; q < rings.length - 1; q++) { const H = hull([...rings[q], ...rings[q + 1]]); H.forEach((p, m) => (m ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); } if (pass) { x.fillStyle = tone(d); x.fill(); } else { x.lineWidth = 7; x.strokeStyle = 'rgba(9,12,18,.9)'; x.stroke(); } } x.strokeStyle = 'rgba(245,242,235,.14)'; x.lineWidth = 1.5; for (const r of rings.slice(1)) { x.beginPath(); r.forEach((p, m) => (m ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.stroke(); } }); }
  { const N = add(S, head, 0.45); cone(S, N, 0.06, 0.05); const h = pr(head); put(h[2], () => { x.globalAlpha = a * away; x.beginPath(); x.ellipse(h[0], h[1], 0.092 * h[3], 0.118 * h[3], 0, 0, 7); x.lineWidth = 5; x.strokeStyle = 'rgba(9,12,18,.9)'; x.stroke(); x.fillStyle = tone(h[2]); x.fill(); }); }
  { const g = pr(grip), b = pr(ball), r = R * b[3]; put((g[2] + b[2]) / 2, () => { x.globalAlpha = a; for (const [w, c] of [[13, 'rgba(6,9,14,.6)'], [7, '#63CDF6']]) { x.beginPath(); x.moveTo(g[0], g[1]); x.lineTo(b[0], b[1]); x.lineWidth = w; x.strokeStyle = c; x.stroke(); } }); put(b[2] - 0.001, () => { x.globalAlpha = a; x.beginPath(); x.arc(b[0], b[1], r, 0, 7); x.fillStyle = '#1B2430'; x.fill(); x.lineWidth = 5; x.strokeStyle = '#63CDF6'; x.stroke(); }); }
  L.sort((p, q) => q[0] - p[0]).forEach(o => o[1]()); x.restore();
}
// 볼록한 겉선(앤드루)
function hull(P) { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = Q => { const H = []; for (const p of Q) { while (H.length > 1 && c(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); return H; }; return [...half(P), ...half(P.reverse())]; }
