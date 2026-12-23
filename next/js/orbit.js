// orbit.js — solid.js가 되살린 관절 자리와 방망이를 돌려 가며 선으로 그린다. 돌린 각도가 0이면 영상 위의 관절선과 딱 겹친다(같은 카메라로 본 그림).
// 사람 모양을 만들어 넣지 않는다. 앞뒤는 선의 굵기와 짙기, 바닥의 고리로 읽는다. 모든 그림이 (장, 돌린 각도)의 함수다.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;
const add = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u), at = (X, k) => { const i = clamp(Math.floor(k), 0, X.length - 1), j = Math.min(X.length - 1, i + 1), u = clamp(k - i); return typeof X[i] === 'number' ? lerp(X[i], Number.isFinite(X[j]) ? X[j] : X[i], u) : add(X[i], X[j], u); };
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

// 바닥: 발밑을 가운데로 0.5m마다 고리, 방망이 끝 바로 아래에는 작은 고리 하나(지금 몸의 앞인지 뒤인지 바닥에서 읽힌다)
export function drawFloor(x, Q, { rect, view, cam, a = 1, ball = null, R = 0.1 }) {
  if (a < 0.01) return; const pr = lens(Q, view, cam), g = Q.floor + 0.03, ring = (cx, cz, r, al, w, col) => { x.globalAlpha = a * al; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (let i = 0; i <= 60; i++) { const h = i * Math.PI / 30, c = pr([cx + r * Math.cos(h), g, cz + r * Math.sin(h)]); i ? x.lineTo(c[0], c[1]) : x.moveTo(c[0], c[1]); } x.stroke(); };
  x.save(); x.beginPath(); x.rect(...rect); x.clip(); x.lineCap = 'round'; for (const [r, al] of [[0.5, 0.3], [1, 0.2], [1.5, 0.11]]) ring(0, Q.pivot[2], r, al, 2, '#C8DCEA');
  for (let i = 0; i < 6; i++) { const h = i * Math.PI / 6, p = pr([Math.cos(h) * 1.5, g, Q.pivot[2] + Math.sin(h) * 1.5]), q = pr([-Math.cos(h) * 1.5, g, Q.pivot[2] - Math.sin(h) * 1.5]); x.globalAlpha = 0.07 * a; x.lineWidth = 1.5; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); }
  if (ball) { ring(ball[0], ball[2], R, 0.75, 3, '#63CDF6'); const p = pr(ball), q = pr([ball[0], g, ball[2]]); x.globalAlpha = 0.28 * a; x.lineWidth = 2; x.setLineDash([3, 9]); x.beginPath(); x.moveTo(p[0], p[1] + R * p[3]); x.lineTo(q[0], q[1]); x.stroke(); x.setLineDash([]); }
  x.restore();
}

// 한 장. rect = 그림이 들어갈 자리 [X, Y, W, H], view = 그 안에서 영상과 맞춘 눈금, cam = { yaw, pitch, zoom, dist }
// u = 영상이 걷힌 정도(0이면 영상 위의 관절선 그대로) · from~to = 이번 스윙 · all = 다른 스윙들 [[a, b]] · felt = 장마다의 체감 무게
// guess = 장마다 덜 확실한 정도(그만큼 길을 가늘고 옅게) · only = 관절선과 방망이만(길 없이) · bare = 길과 방망이만(사람 없이: 첫 화면) · solo = 영상이 없는 예시(머리 동그라미와 자루를 쥔 손을 늘 그린다) · floor = 바닥을 적어도 이만큼 보인다
// fade = 이번 스윙의 길 양 끝을 이 장수만큼 서서히 지운다(첫 화면: 한 바퀴의 처음과 끝이 어긋난 자리가 매듭처럼 보이지 않게)
export function drawOrbit(x, Q, k, { rect, view, cam, u = 1, from = 0, to = -1, felt = null, guess = null, all = null, R = 0.1, only = false, bare = false, solo = false, floor = 0, fade = 0, thick = 1 }) {
  const { yaw = 0, pitch = 0 } = cam, pr = lens(Q, view, cam), n = Q.P.length - 1, i = clamp(Math.floor(k), 0, n), j = Math.min(n, i + 1), f = clamp(k - i); let P = {}; for (const m of Object.keys(Q.P[i])) P[m] = add(Q.P[i][m], Q.P[j][m], f);
  const head = at(Q.head, k), ball = at(Q.ball, k), grip = at(Q.haft || Q.grip, k), away = clamp(Math.max(Math.abs(Math.sin(yaw / 2)) * 5, Math.abs(pitch) * 3)), [X, Y, W, H] = rect; P = clasp(Q, P, grip, ball, Q.who ? Q.who[i] : -1, solo ? 1 : away * u);
  // 앞뒤: 보는 쪽에 가까우면 1, 멀면 0. 돌려 볼 때만 쓴다(영상 위에서는 모두 1)
  const near = z => lerp(1, clamp(0.76 - z / 0.95), away * u);
  x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.lineCap = x.lineJoin = 'round'; drawFloor(x, Q, { rect, view, cam, a: u * Math.max(away, floor), ball, R });
  // 방망이 끝이 지난 길: 장과 장 사이를 셋으로 나눠 둥글게 잇는다
  const way = (a, b) => { const o = []; for (let m = Math.max(0, a); m < Math.min(b, n); m++) { const p = [m - 1, m, m + 1, m + 2].map(v => Q.ball[clamp(v, 0, n)]); for (let v = 0; v < 3; v++) { const t = v / 3, t2 = t * t, t3 = t2 * t; if (m + t > b) break; o.push([m + t, p[1].map((_, i) => 0.5 * (2 * p[1][i] + (p[2][i] - p[0][i]) * t + (2 * p[0][i] - 5 * p[1][i] + 4 * p[2][i] - p[3][i]) * t2 + (3 * p[1][i] - p[0][i] - 3 * p[2][i] + p[3][i]) * t3))]); } } return o; };
  const ends = m => (fade ? clamp((m - from) / fade) * clamp((to - m) / fade) : 1);
  // 다른 스윙들의 길은 옅게, 이번 스윙의 길은 무거울수록 굵고 하늘색에 가깝게. 멀리 지나간 곳은 옅게
  const thin = (a, b, al, w) => { x.strokeStyle = '#F5F2EB'; x.lineWidth = w; const L = way(a, b).map(([m, p]) => [m, pr(p)]); for (let i = 0; i + 1 < L.length; i++) { const [m, p] = L[i], c = L[i + 1][1]; x.globalAlpha = al * ends(m) * lerp(0.45, 1, near(p[2])); x.lineCap = 'butt'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(c[0], c[1]); x.stroke(); } x.lineCap = 'round'; };
  const trail = () => {
    if (all && u > 0.02) for (const [a, b] of all) thin(a, b, 0.2 * u, 2.5);
    if (to > k && u > 0.02) thin(Math.ceil(k), to, 0.42 * u, 3 * thick);
    const heavy = m => (felt && Number.isFinite(felt[Math.floor(m)]) ? clamp((at(felt, m) - 1) / 3) : 0), done = [...way(from, k), [k, ball]], seg = [];
    for (let i = 0; i + 1 < done.length; i++) { const A = pr(done[i][1]), C = pr(done[i + 1][1]), v = heavy(done[i][0]), g = guess ? u * at(guess, done[i][0]) : 0; seg.push([A, C, v, thick * (4 + 11 * v) * (1 - 0.5 * g) * A[3] / view.px * (view.px / 330 + 0.35), lerp(0.4, 1, near((A[2] + C[2]) / 2)), 1 - 0.66 * g, ends(done[i][0])]); }
    // 두 번 지난다: 어두운 테두리를 먼저 다 긋고 그 위에 색을 얹어야 마디가 안 보인다
    for (const pass of [0, 1]) for (const [i, [A, C, v, w, d, sure, e]] of seg.entries()) { if ((!pass && (sure < 0.6 || e < 0.6)) || (sure < 0.6 && i % 5 > 2)) continue; x.globalAlpha = d * sure * e; x.lineWidth = pass ? w : w + 4; x.strokeStyle = pass ? `rgb(${Math.round(lerp(245, 99, v))},${Math.round(lerp(242, 205, v))},${Math.round(lerp(235, 246, v))})` : 'rgb(8,11,17)'; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(C[0], C[1]); x.stroke(); }
  };
  // 관절선과 방망이: 영상 위에 있던 그 선이다. 돌리면 먼 것부터 그리고, 가까운 팔다리가 더 굵고 밝다
  const w0 = lerp(5.5, 9, u) * thick, bone = (a, b, col = '#F5F2EB', w = w0) => { const p = pr(a), q = pr(b), z = (p[2] + q[2]) / 2, d = near(z); return [z, () => { for (const [e, c] of [[w * lerp(0.62, 1, d) + 5.5, 'rgba(6,9,14,.55)'], [w * lerp(0.62, 1, d), col]]) { x.globalAlpha = lerp(0.42, 1, d); x.strokeStyle = c; x.lineWidth = e; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); } }]; };
  const dot = p => { const q = pr(p), d = near(q[2]), r = lerp(7, 10, u) * lerp(0.62, 1, d) * thick; return [q[2] - 0.02, () => { x.globalAlpha = lerp(0.5, 1, d); x.beginPath(); x.arc(q[0], q[1], r + 3, 0, 7); x.fillStyle = '#0b0b0b'; x.fill(); x.beginPath(); x.arc(q[0], q[1], r, 0, 7); x.fillStyle = '#fff'; x.fill(); }]; };
  const parts = [], S = add(P[11], P[12], 0.5);
  if (!bare) { for (const [a, b] of LINE) parts.push(bone(P[a], P[b])); parts.push(bone(S, head)); for (const m of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) parts.push(dot(P[m]));
    if (u > 0.02 || solo) { const h = pr(head), c = at(Q.face, k), l = Math.hypot(...c) || 1, e = pr(head.map((v, i) => v + c[i] / l * 0.2)), d = near(h[2]); parts.push([h[2] - 0.03, () => { x.globalAlpha = (solo ? 1 : u) * lerp(0.5, 1, d); x.lineWidth = w0 * 0.72; x.strokeStyle = '#F5F2EB'; x.fillStyle = 'rgba(13,17,24,.72)'; x.beginPath(); x.arc(h[0], h[1], 0.1 * h[3], 0, 7); x.fill(); x.stroke(); if (away > 0.1) { const v = [e[0] - h[0], e[1] - h[1]], m = Math.hypot(...v); if (m > 0.105 * h[3]) { x.globalAlpha *= away; x.beginPath(); x.moveTo(h[0] + v[0] / m * 0.1 * h[3], h[1] + v[1] / m * 0.1 * h[3]); x.lineTo(e[0], e[1]); x.stroke(); } } }]); } }   // 머리의 짧은 선 = 얼굴이 향한 쪽
  { const [z, f] = bone(grip, ball, '#63CDF6', lerp(4, 6.5, u) * thick), b = pr(ball), r = R * b[3]; parts.push([z, f], [b[2] - R, () => { x.globalAlpha = 1; for (const [w, c] of [[9.5, 'rgba(0,0,0,.45)'], [4.5, '#63CDF6']]) { x.strokeStyle = c; x.lineWidth = w * thick; x.beginPath(); x.arc(b[0], b[1], r, 0, 7); x.stroke(); } }]); }
  if (!only) trail(); parts.sort((a, b) => b[0] - a[0]).forEach(o => o[1]());
  x.restore(); return { pr, P, ball: pr(ball), grip: pr(grip), head: pr(head), r: R * pr(ball)[3] };
}
const LINE = [[11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [11, 13], [13, 15], [12, 14], [14, 16]];
