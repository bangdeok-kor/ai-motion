// track.js — 방망이 끝(무게추) 따라가기. 바깥 라이브러리 없이 화면 그림만 본다.
// 고정 카메라에서: 배경(가운데 값)과 픽셀마다 흔들림 → 배경과 다른 곳 → 손에서 뻗은 길(손 후보 × 각도 × 길이)마다 점수 → 가장 매끄럽게 이어지는 길(비터비).
// 메이스벨처럼 도구가 하나인 운동용. 좌표는 작업 그림(긴 쪽 W0) 픽셀.
export const W0 = 480, NA = 72, NR = 20, S1 = NA * NR, NG = 3;
const GAM = Uint8ClampedArray.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, 0.55)));   // 어두운 곳의 작은 차이를 키운다(역광 · 그늘)

// 색 세 칸을 감마로 편 그림(흑백만 보면 회색 공이 회색 바다에 묻힌다)
export function toLin(d, n, out = new Uint8ClampedArray(n * 3)) {
  for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 3) { out[k] = GAM[d[j]]; out[k + 1] = GAM[d[j + 1]]; out[k + 2] = GAM[d[j + 2]]; }
  return out;
}
// 배경 = 여러 장의 가운데 값, 흔들림 = 가운데 값에서 벗어난 정도의 가운데 값(물결 · 나뭇잎 · 자막)
export function background(list) {
  const n = list[0].length, m = list.length, h = m >> 1, bg = new Uint8ClampedArray(n), sd = new Float32Array(n), v = new Uint8Array(m);
  const mid = () => { for (let i = 1; i < m; i++) { const x = v[i]; let j = i - 1; while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; j--; } v[j + 1] = x; } return v[h]; };   // 짧은 줄이라 끼워 넣기 정렬이 가장 빠르다
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < m; k++) v[k] = list[k][i];
    const b = mid(); bg[i] = b;
    for (let k = 0; k < m; k++) v[k] = Math.abs(v[k] - b);
    sd[i] = 1.48 * mid() + 2;
  }
  return { bg, sd };
}
// 배경과 다른 정도 0~1을 두 판으로: a = 또렷한 것만, b = 옅은 것까지. 색 칸마다 재서 가장 큰 것, 그리고 색 기울기(밝기가 같아도 색이 다른 곳)도 본다
export function foreground(g, B, w, h, a, b, t1, t2) {
  const n = w * h, bg = B.bg, sd = B.sd;
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    const dr = g[k] - bg[k], dg = g[k + 1] - bg[k + 1], db = g[k + 2] - bg[k + 2], ar = Math.abs(dr), ag = Math.abs(dg), ab = Math.abs(db), ad = 1.3 * Math.abs(dr - db), r = sd[k], q = sd[k + 1], u = sd[k + 2];
    const r1 = r > 14 ? 14 : r, q1 = q > 14 ? 14 : q, u1 = u > 14 ? 14 : u, r2 = r > 7 ? 7 : r, q2 = q > 7 ? 7 : q, u2 = u > 7 ? 7 : u;
    const x = Math.max(ar / (3 + 2 * r1), ag / (3 + 2 * q1), ab / (3 + 2 * u1), ad / (4 + 1.2 * (r1 + u1)));
    const y = Math.max(ar / (3 + 0.9 * r2), ag / (3 + 0.9 * q2), ab / (3 + 0.9 * u2), ad / (4 + 0.54 * (r2 + u2)));
    t1[i] = x <= 1 ? 0 : Math.min(1, (x - 1) / 1.6); t2[i] = y <= 1 ? 0 : Math.min(1, (y - 1) / 1.6);
  }
  clean(t1, a, w, h); clean(t2, b, w, h);
}
// 점 잡음 지우기: 3×3 평균이 작은 곳은 0
function clean(t, f, w, h) {
  f.fill(0);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const m = (t[i] + t[i - 1] + t[i + 1] + t[i - w] + t[i + w] + t[i - w - 1] + t[i - w + 1] + t[i + w - 1] + t[i + w + 1]) / 9;
    if (m >= 0.34) f[i] = Math.min(1, m * 1.15);
  }
}
// 한 장을 작게 접어 둔다(대부분 0이라 있는 곳의 표시와 값만). 30초 영상 900장을 휴대폰 메모리에 담으려고
export function pack(f) {
  const n = f.length; let c = 0;
  for (let i = 0; i < n; i++) if (f[i] > 0) c++;
  const m = new Uint8Array((n + 7) >> 3), q = new Uint8Array(c);
  for (let i = 0, j = 0; i < n; i++) if (f[i] > 0) { m[i >> 3] |= 1 << (i & 7); q[j++] = Math.max(1, Math.round(f[i] * 255)); }
  return { m, q };
}
export function unpack({ m, q }, f) {
  for (let i = 0, j = 0, n = f.length; i < n; i++) f[i] = m[i >> 3] >> (i & 7) & 1 ? q[j++] / 255 : 0;
  return f;
}
export function integral(f, w, h, I = new Float64Array((w + 1) * (h + 1))) {
  for (let y = 0; y < h; y++) { let r = 0; for (let x = 0; x < w; x++) { r += f[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + r; } }
  return I;
}
// 가운데 (x, y), 반변 q인 네모 안의 평균(화면 밖은 0으로 친다)
const box = (I, w, h, x, y, q) => {
  const x0 = Math.max(0, Math.round(x - q)), x1 = Math.min(w, Math.round(x + q)), y0 = Math.max(0, Math.round(y - q)), y1 = Math.min(h, Math.round(y + q));
  if (x1 <= x0 || y1 <= y0) return 0;
  return (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / (4 * q * q);
};
const COS = Float32Array.from({ length: NA }, (_, a) => Math.cos(a * 2 * Math.PI / NA)), SIN = Float32Array.from({ length: NA }, (_, a) => Math.sin(a * 2 * Math.PI / NA));
const BALL = 0.6, STICK = 0.4, LONG = 0.22;   // 몸 위의 공 깎기 · 몸 위의 막대 깎기 · 긴 쪽 덤
export const radius = (r, L) => L * (0.18 + 0.86 * r / (NR - 1));
// 한 장에서 상태(손 후보 하나 × 각도 × 길이)마다 점수. I = 앞그림 적분, J = 몸 적분, f = 앞그림, b = 몸(0/1)
export function emit(I, J, f, b, w, h, grip, L, R, E, o, long = LONG, rimW = 0.5) {
  const at = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= w || y >= h) return 0; const i = y * w + x; return b[i] ? f[i] * STICK : f[i]; };
  for (let a = 0; a < NA; a++) {
    const c = COS[a], s = SIN[a];
    for (let r = 0; r < NR; r++) {
      const rr = radius(r, L), x = grip[0] + c * rr, y = grip[1] + s * rr;
      const d = box(I, w, h, x, y, R * 0.8), hid = Math.min(1, box(J, w, h, x, y, R)), o1 = box(I, w, h, x, y, R * 2.0), o0 = box(I, w, h, x, y, R * 1.25);
      const rim = Math.max(0, (o1 * 4 - o0 * 1.5625) / 2.4375);          // 둘레 띠의 평균
      let sh = 0; const m = 7;
      for (let q = 0; q < m; q++) { const u = rr * (0.22 + 0.62 * q / (m - 1)), X = grip[0] + c * u, Y = grip[1] + s * u; sh += Math.max(at(X, Y), at(X - s * 2, Y + c * 2), at(X + s * 2, Y - c * 2)); }
      sh /= m;
      E[o + a * NR + r] = (1 - BALL * hid) * d - rimW * rim * (1 - hid) + 0.5 * sh * (1 - 0.5 * hid) + long * Math.min(1, r / (NR - 1) / 0.72);
    }
  }
}
export function velOf(path) {   // 길에서 장마다 각속도(칸/장)를 부드럽게
  const n = path.length, A = Array.from(path, s => Math.floor((s % S1) / NR)), d = [];
  for (let k = 1; k < n; k++) d.push(((A[k] - A[k - 1] + NA * 1.5) % NA) - NA / 2);
  const med = Array.from({ length: n }, (_, k) => { const w = d.slice(Math.max(0, k - 6), k + 6).sort((x, y) => x - y); return w.length ? w[w.length >> 1] : 0; });
  return med.map((_, k) => { let s = 0, c = 0; for (let j = Math.max(0, k - 2); j <= Math.min(n - 1, k + 2); j++) { s += med[j]; c++; } return s / c; });
}
// 이어지는 길 찾기: 상태 = 손 후보 NG × 각도 × 길이. 각도는 한 장에 7칸, 길이는 2칸까지, 손 바꾸기는 1.2만큼 깎는다. 몇십 장마다 숨을 돌려(rest) 화면이 멈추지 않게 한다
export async function viterbi(Es, vel, rest) {
  const S = NG * S1, n = Es.length, D = [Float32Array.from(Es[0]), new Float32Array(S)], back = [], kp = vel ? 0.02 : 0.003, OUT = -1e9, pad = 2, NP = NR + 2 * pad;
  const P = new Float32Array(NG * NA * NP).fill(OUT);   // 길이 칸 양옆에 빈 칸을 둬서 끝을 따로 묻지 않는다
  const pen = new Float64Array(15), pen3 = new Float64Array(7), dr = [0.2, 0.05, 0, 0.05, 0.2];
  for (let k = 1; k < n; k++) {
    const p = D[(k - 1) & 1], N = D[k & 1], E = Es[k], b = new Int16Array(S), vk = vel ? vel[k] : 0;
    for (let g = 0; g < NG; g++) for (let a = 0; a < NA; a++) { const o = (g * NA + a) * NP + pad, q = (g * NA + a) * NR; for (let r = 0; r < NR; r++) P[o + r] = p[q + r]; }
    for (let i = 0; i < 15; i++) pen[i] = kp * (i - 7 - vk) * (i - 7 - vk);
    for (let i = 0; i < 7; i++) pen3[i] = 1.2 + kp * (i - 3 - vk) * (i - 3 - vk);
    for (let g = 0; g < NG; g++) for (let a = 0; a < NA; a++) for (let r = 0; r < NR; r++) {
      let best = OUT, bi = 0;
      for (let i = 0; i < 15; i++) {
        const pa = (a - (i - 7) + NA) % NA, o = (g * NA + pa) * NP + pad + r, q = pen[i];
        for (let d = 0; d < 5; d++) { const v = P[o - d + 2] - q - dr[d]; if (v > best) { best = v; bi = (g * NA + pa) * NR + r - d + 2; } }
      }
      for (let g2 = 0; g2 < NG; g2++) if (g2 !== g) for (let i = 0; i < 7; i++) {
        const pa = (a - (i - 3) + NA) % NA, o = (g2 * NA + pa) * NP + pad + r, q = pen3[i];
        for (let d = 0; d < 5; d++) { const v = P[o - d + 2] - q; if (v > best) { best = v; bi = (g2 * NA + pa) * NR + r - d + 2; } }
      }
      const i = (g * NA + a) * NR + r; N[i] = best + E[i]; b[i] = bi;
    }
    back.push(b);
    if (rest && k % 40 === 0) await rest();
  }
  const last = D[(n - 1) & 1]; let s = 0;
  for (let i = 1; i < S; i++) if (last[i] > last[s]) s = i;
  const path = new Int32Array(n); path[n - 1] = s;
  for (let k = n - 1; k > 0; k--) { s = back[k - 1][s]; path[k - 1] = s; }
  return path;
}
// 찾은 칸 둘레에서 공 가운데를 다시 잰다: 채워진 원 - 둘레 띠가 가장 큰 자리
export function refine(I, w, h, x, y, R) {
  let best = -1, bx = x, by = y;
  const s = (X, Y) => box(I, w, h, X, Y, R * 0.8) - 0.45 * Math.max(0, (box(I, w, h, X, Y, R * 1.9) * 3.61 - box(I, w, h, X, Y, R * 1.2) * 1.44) / 2.17);
  for (const [q, st] of [[R * 1.2, Math.max(1, R * 0.2)], [R * 0.25, 0.4]]) {
    const cx = bx, cy = by;
    for (let Y = cy - q; Y <= cy + q; Y += st) for (let X = cx - q; X <= cx + q; X += st) { const v = s(X, Y) - 0.10 * Math.pow(Math.hypot(X - x, Y - y) / R, 2); if (v > best) { best = v; bx = X; by = Y; } }
  }
  return [bx, by, best];
}
