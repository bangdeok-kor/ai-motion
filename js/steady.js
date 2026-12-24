// steady.js — 손에 들고 찍은 영상을 삼각대에 세운 것처럼 맞춘다. 멀리 있는 사람은 그 둘레만 크게 잘라 본다.
// 장마다 배경의 또렷한 점들이 기준 장의 어디로 갔는지 따라가서(이동 · 돌기 · 크기) 카메라가 움직인 만큼을 되돌린다. 화면에 기대지 않는 계산은 Node에서도 돈다.
export const LONG = 320;   // 맞출 때 보는 그림의 긴 쪽(px)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ── 닮음 변환 [a, b, x, y]: (X, Y) → (aX - bY + x, bX + aY + y) ──
export const ID = [1, 0, 0, 0];
export const mul = (P, Q) => [P[0] * Q[0] - P[1] * Q[1], P[1] * Q[0] + P[0] * Q[1], P[0] * Q[2] - P[1] * Q[3] + P[2], P[1] * Q[2] + P[0] * Q[3] + P[3]];   // 먼저 Q, 그다음 P
export const inv = P => { const d = P[0] * P[0] + P[1] * P[1], a = P[0] / d, b = -P[1] / d; return [a, b, -(a * P[2] - b * P[3]), -(b * P[2] + a * P[3])]; };
export const put = (P, x, y) => [P[0] * x - P[1] * y + P[2], P[1] * x + P[0] * y + P[3]];

// ── 밝기 그림과 반씩 줄인 판들 ──
const half = (g, w, h) => { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; o[y * W + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1]) / 4; } return o; };
const soft = (g, w, h) => { const t = new Float32Array(w * h), o = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; t[i] = (g[y * w + Math.max(0, x - 1)] + 2 * g[i] + g[y * w + Math.min(w - 1, x + 1)]) / 4; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = (t[Math.max(0, y - 1) * w + x] + 2 * t[y * w + x] + t[Math.min(h - 1, y + 1) * w + x]) / 4; return o; };
export function pyramid(d, w, h) {   // d = RGBA. 어두운 곳의 무늬도 보이게 밝기를 제곱근으로 편다
  const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = 16 * Math.sqrt(0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]);
  const L = [{ g: soft(g, w, h), w, h }]; for (let q = 0; q < 3; q++) { const p = L[q]; L.push({ g: half(p.g, p.w, p.h), w: p.w >> 1, h: p.h >> 1 }); } return L;
}
// ── 따라갈 점: 칸마다 두 방향으로 다 또렷한 곳 하나씩. skip(x, y) = 사람이 있는 자리는 뺀다 ──
export function corners(L, skip = null, cell = 20) {
  const { g, w, h } = L[0], out = [], r = 3, D = new Float32Array(w * h), E = new Float32Array(w * h), F = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, u = (g[i + 1] - g[i - 1]) / 2, v = (g[i + w] - g[i - w]) / 2; D[i] = u * u; E[i] = v * v; F[i] = u * v; }
  for (let cy = 8; cy < h - 8; cy += cell) for (let cx = 8; cx < w - 8; cx += cell) {
    let best = 0, at = null;
    for (let y = cy; y < Math.min(h - 8, cy + cell); y += 2) for (let x = cx; x < Math.min(w - 8, cx + cell); x += 2) {
      if (skip && skip(x, y)) continue; let a = 0, b = 0, c = 0; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = (y + j) * w + x + i; a += D[k]; b += E[k]; c += F[k]; }
      const e = (a + b) / 2 - Math.sqrt(((a - b) / 2) ** 2 + c * c); if (e > best) { best = e; at = [x, y]; }
    }
    if (at && best > 120) out.push([...at, best]);
  }
  return out.sort((p, q) => q[2] - p[2]).slice(0, 140);
}
const tap = (g, w, h, x, y) => { x = clamp(x, 0, w - 1.001); y = clamp(y, 0, h - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + w] * (1 - u) + g[k + w + 1] * u) * v; };
// 점 p(그림 A)가 그림 B의 어디로 갔나. q0 = 짐작한 자리. 못 따라가면 null
function follow(A, B, p, q0, top = 2) {
  let q = q0.slice(); const R = 4;
  for (let l = top; l >= 0; l--) {
    const s = 1 / (1 << l), a = A[l], b = B[l], px = p[0] * s, py = p[1] * s, T = [], X = [], Y = []; let xx = 0, yy = 0, xy = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const u = (tap(a.g, a.w, a.h, px + i + 1, py + j) - tap(a.g, a.w, a.h, px + i - 1, py + j)) / 2, v = (tap(a.g, a.w, a.h, px + i, py + j + 1) - tap(a.g, a.w, a.h, px + i, py + j - 1)) / 2; T.push(tap(a.g, a.w, a.h, px + i, py + j)); X.push(u); Y.push(v); xx += u * u; yy += v * v; xy += u * v; }
    const det = xx * yy - xy * xy; if (det < 1) { if (l) continue; return null; } let qx = q[0] * s, qy = q[1] * s;
    for (let it = 0; it < 6; it++) { let ex = 0, ey = 0, k = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, k++) { const d = T[k] - tap(b.g, b.w, b.h, qx + i, qy + j); ex += d * X[k]; ey += d * Y[k]; } const dx = (yy * ex - xy * ey) / det, dy = (xx * ey - xy * ex) / det; qx += clamp(dx, -3, 3); qy += clamp(dy, -3, 3); if (Math.abs(dx) + Math.abs(dy) < 0.03) break; }
    if (!l) { let e = 0, k = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, k++) e += Math.abs(T[k] - tap(b.g, b.w, b.h, qx + i, qy + j)); if (e / T.length > 14 || qx < 3 || qy < 3 || qx > b.w - 4 || qy > b.h - 4) return null; }
    q = [qx / s, qy / s];
  }
  return q;
}
// 짝들 [[x, y], [X, Y]]에 가장 많이 맞는 닮음 변환. 움직이는 사람에 놓인 짝은 저절로 빠진다
export function agree(M, thr = 1.1) {
  if (M.length < 6) return null; const n = M.length, two = (i, j) => { const [p, P] = M[i], [q, Q] = M[j], dx = q[0] - p[0], dy = q[1] - p[1], d = dx * dx + dy * dy; if (d < 900) return null; const X = Q[0] - P[0], Y = Q[1] - P[1], a = (X * dx + Y * dy) / d, b = (Y * dx - X * dy) / d; return [a, b, P[0] - a * p[0] + b * p[1], P[1] - b * p[0] - a * p[1]]; };
  const err = (T, m) => { const q = put(T, ...m[0]); return Math.hypot(q[0] - m[1][0], q[1] - m[1][1]); }; let best = null, seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;   // 같은 영상이면 같은 결과가 나오게 순서가 정해진 난수
  for (let it = 0; it < 260; it++) { const i = Math.floor(rnd() * n), j = Math.floor(rnd() * n); if (i === j) continue; const T = two(i, j); if (!T) continue; const s = Math.hypot(T[0], T[1]); if (s < 0.6 || s > 1.7) continue; let c = 0; for (const m of M) { const e = err(T, m); if (e < thr) c += 1 - 0.5 * e / thr; } if (!best || c > best.c) best = { c, T }; }
  if (!best) return null; let T = best.T, I = [];
  for (let it = 0; it < 4; it++) {
    I = M.filter(m => err(T, m) < thr); if (I.length < 5) return null; let mx = 0, my = 0, Mx = 0, My = 0; for (const [p, P] of I) { mx += p[0]; my += p[1]; Mx += P[0]; My += P[1]; } mx /= I.length; my /= I.length; Mx /= I.length; My /= I.length;
    let a = 0, b = 0, d = 0; for (const [p, P] of I) { const x = p[0] - mx, y = p[1] - my, X = P[0] - Mx, Y = P[1] - My; a += X * x + Y * y; b += Y * x - X * y; d += x * x + y * y; } a /= d; b /= d; T = [a, b, Mx - a * mx + b * my, My - b * mx - a * my];
  }
  return { T, n: I.length, of: n, share: I.length / n };
}
// 아주 거친 짐작: 1/8로 줄인 그림을 통째로 밀어 가며 가장 잘 겹치는 자리
function coarse(A, B) {
  const a = A[3], b = B[3], R = Math.round(a.w * 0.3), Ry = Math.round(a.h * 0.3); let best = { e: 1e9, x: 0, y: 0 };
  for (let dy = -Ry; dy <= Ry; dy++) for (let dx = -R; dx <= R; dx++) { let e = 0, n = 0; for (let y = Math.max(0, -dy); y < Math.min(a.h, b.h - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(a.w, b.w - dx); x++) { e += Math.min(40, Math.abs(a.g[y * a.w + x] - b.g[(y + dy) * b.w + x + dx])); n++; } e = e / n + 0.02 * Math.hypot(dx, dy); if (e < best.e) best = { e, x: dx, y: dy }; }
  return [1, 0, best.x * 8, best.y * 8];
}
// 그림 A의 점들을 그림 B에서 찾아 A → B 변환을 낸다. guess가 없으면 거친 짐작부터
export function register(A, B, pts, guess = null) {
  const go = G => { const M = []; for (const p of pts) { const q = follow(A, B, p, put(G, p[0], p[1])); if (q) M.push([[p[0], p[1]], q]); } return agree(M); };
  let r = guess && go(guess); if (!r || r.n < 14 || r.share < 0.35) { const z = go(coarse(A, B)); if (z && (!r || z.n > r.n)) r = z; } return r && r.n >= 10 && r.share >= 0.22 ? r : null;
}

// ── 가상 카메라: 원본의 어느 자리를 어떤 크기로 볼 것인가 ──
// vw · vh = 원본 크기 · box = [x0, y0, 너비, 높이](기준 장의 px) · T = 장마다 원본 → 기준 장 변환(px, 없으면 세워 둔 카메라) · t0, fps
export class Cam {
  constructor(vw, vh, box, { T = null, t0 = 0, fps = 30 } = {}) { Object.assign(this, { vw, vh, box, T, t0, fps }); this.w = box[2]; this.h = box[3]; this.asp = this.w / this.h; }
  get plain() { return !this.T && this.box[0] === 0 && this.box[1] === 0 && this.w === this.vw && this.h === this.vh; }
  at(k) { if (!this.T) return ID; k = clamp(k, 0, this.T.length - 1); const i = Math.floor(k), u = k - i, A = this.T[i], B = this.T[Math.min(this.T.length - 1, i + 1)]; return u < 1e-3 || !B ? A : A.map((v, d) => v + (B[d] - v) * u); }   // 잰 장 사이는 이어서 어림한다
  // 원본 그림 src(크기가 무엇이든 vw × vh로 본다)를 w × h 캔버스에 제자리로 그린다. T = 그 장의 변환
  draw(g, src, T, w, h, clear = true) { const s = w / this.w, [x0, y0] = this.box; g.setTransform(1, 0, 0, 1, 0, 0); if (clear) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); } g.setTransform(s * T[0], s * T[1], -s * T[1], s * T[0], s * (T[2] - x0), s * (T[3] - y0)); g.drawImage(src, 0, 0, this.vw, this.vh); g.setTransform(1, 0, 0, 1, 0, 0); }
  // 그 장에서 그림이 닿지 않는 곳이 있나: 네 귀퉁이가 원본 안에 들어오는가
  covers(T) { const I = inv(T), [x, y, w, h] = this.box; return [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].every(p => { const q = put(I, ...p); return q[0] >= -1 && q[1] >= -1 && q[0] <= this.vw + 1 && q[1] <= this.vh + 1; }); }
}
