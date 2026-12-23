// strobe.js — 연속 사진. 스윙 한 번을 사진 한 장에 담는다: 몸은 가장 무거운 순간 하나, 방망이는 올린 영상에서 0.1초 간격으로 그대로 오려 낸 것이다.
// 그려 넣은 방망이는 없다. 카메라가 움직였거나 밝기가 바뀌어 배경이 맞지 않는 장은 뺀다. 많이 빠지면 만들지 않는다(null).
// cutout = 사진(영상을 옮겨 가며 1~3초) · studio = 영상이 없거나 오려 낼 수 없을 때, 되살린 몸과 계산한 방망이로 그린 같은 그림(그림이라고 밝힌다)
// poster = 그 위의 글과 숫자(말이나 방망이 무게가 바뀌면 이것만 다시 한다)
import { FILM } from './words.js?v=9';
import { drawOrbit } from './orbit.js?v=9';
import { haftOf } from './solid.js?v=9';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, W = 1080, H = 1920, MX = 110;
const BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PT = '"AIM KR","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
// 인스타 피드(4:5)에서 잘리지 않는 곳은 y 285~1635, 릴스에서 아이디와 캡션이 덮지 않는 곳은 1560까지다. 글과 숫자는 모두 둘 다에 드는 자리에 둔다. BOX = 몸과 방망이가 들어가는 칸, LOW = 가장 무거운 방망이의 고리가 내려올 수 있는 끝(그 아래는 숫자의 자리)
const BOX = [34, 531, W - 68, 960], LOW = 1400, Y1 = 344, Y2 = 520, Y3 = 1478, Y4 = 1512, Y5 = 1562;
const canvas = (w = W, h = H) => Object.assign(document.createElement('canvas'), { width: w, height: h }), ctx = (c, read) => c.getContext('2d', read ? { willReadFrequently: true } : undefined);

// 담을 스윙: 앞뒤가 온전하고 무게를 셈한 스윙 가운데 가장 무거운 것
export const pickSwing = C => C.sets.flatMap(S => S.reps.filter(r => r.full && r.loadOk && r.hi >= 0).map(r => ({ S, r }))).reduce((a, o) => (!a || o.S.felt[o.r.hi] > a.S.felt[a.r.hi] ? o : a), null);
// 0.1초 간격. 방망이가 느려져 서로 겹치는 앞쪽은 솎는다. 가장 무거운 장이 맨 앞
export function picks(S, r, gap = 0.1) {
  const A = S.A, a = Math.max(r.a, S.k0), b = Math.min(r.b, S.n) - 1, d = Math.max(2, Math.round(gap * A.F)), far = (i, j) => Math.hypot(A.ball[i][0] - A.ball[j][0], A.ball[i][1] - A.ball[j][1]) / A.R, out = [r.hi];
  for (const s of [-1, 1]) for (let k = r.hi + s * d; k >= a && k <= b; k += s * d) if (out.every(q => far(q, k) > 1.25)) out.push(k);
  return out;
}
// 자리: 방망이가 지난 폭과 머리~발이 칸에 들어오게. vw = 영상 너비(없으면 0)
function fit({ S, r }, ks, U, vw = 0) {
  const A = S.A, k1 = r.hi, tor = Math.hypot(A.sho[k1][0] - A.hip[k1][0], A.sho[k1][1] - A.hip[k1][1]) * U, Rv = A.R * U; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const k of ks) { const b = A.ball[k], P = A.P[k]; x0 = Math.min(x0, b[0] * U - 1.5 * Rv, P[13][0] * U, P[14][0] * U); x1 = Math.max(x1, b[0] * U + 1.5 * Rv, P[13][0] * U, P[14][0] * U); y0 = Math.min(y0, b[1] * U - 1.5 * Rv, A.head[k][1] * U - 0.4 * tor); y1 = Math.max(y1, b[1] * U + 1.5 * Rv, A.ank[k][1] * U + 0.25 * tor); }
  y0 = Math.max(0, y0); y1 = Math.min(U, y1); const yb = A.ball[k1][1] * U + 1.32 * Rv, s = Math.min(BOX[2] / (x1 - x0), BOX[3] / (y1 - y0), (LOW - BOX[1]) / (yb - y0)), w = vw * s, mid = BOX[0] + BOX[2] / 2 - (x0 + x1) / 2 * s, ox = !vw ? mid : w >= W ? clamp(mid, W - w, 0) : (W - w) / 2, oy = Math.min(BOX[1] + BOX[3] / 2 - (y0 + y1) / 2 * s, LOW - yb * s);
  return { s, w, h: U * s, ox, oy, R: Rv * s, pr: p => [p[0] * U * s + ox, p[1] * U * s + oy] };
}

// v = 영상 요소 · seek(세트, 장) = 그 장으로 옮기기 · alive() = 아직 필요한가 · look(세트, 장) = 그 장에 가 있을 때 불러 주는 일(옷 색 뜨기)
export async function cutout(video, v, { S, r }, { seek, alive = () => true, look = () => {} }) {
  const all = [], make = (w = W, h = H) => { const c = canvas(w, h); all.push(c); return c; }; let good = null;
  try { return (good = await cutting(video, v, { S, r }, { seek, alive, look, make })); } finally { if (!good) for (const c of all) c.width = c.height = 1; }   // 못 만들었으면 쓰던 캔버스를 모두 돌려준다
}
async function cutting(video, v, { S, r }, { seek, alive, look, make }) {
  const A = S.A, U = video.h, k1 = r.hi; let ks = picks(S, r); if (ks.length < 6) return null;
  // 막 연 영상은 첫 이동에 빈 그림을 줄 때가 있어 한 번 다녀온다. 옮기기가 느린 기기에서는 장수를 줄인다
  const from = performance.now(); await seek(S, ks[1]); await seek(S, k1); if (!alive()) return null; look(S, k1); if (performance.now() - from > 700) ks = picks(S, r, 0.2);
  const { s, w, h, ox, oy, pr, R } = fit({ S, r }, ks, U, video.w);
  const photo = make(), g = ctx(photo), layer = make(), l = ctx(layer, true), mask = make(), m = ctx(mask), probe = make(), pb = ctx(probe, true), top = make();
  const lay = () => { l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, W, H); l.imageSmoothingQuality = 'high'; l.drawImage(v, ox, oy, w, h); }, within = c => { l.globalCompositeOperation = 'destination-in'; l.drawImage(c, 0, 0); l.globalCompositeOperation = 'source-over'; };
  // 바탕: 사진 밖은 사진 맨 윗줄 · 맨 아랫줄 색을 늘여 채우고, 사진 가장자리는 서서히 녹인다
  const tiny = make(24, 24); tiny.getContext('2d').drawImage(v, 0, 0, 24, 24); g.fillStyle = '#0C1016'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.globalAlpha = 0.6; g.drawImage(tiny, 0, 0, 24, 1, 0, 0, W, clamp(oy + h / 2, 0, H)); g.drawImage(tiny, 0, 23, 24, 1, 0, clamp(oy + h / 2, 0, H), W, H); g.globalAlpha = 1;
  const fade = (d, a, b, L, F) => { const q = d ? m.createLinearGradient(0, 0, 0, L) : m.createLinearGradient(0, 0, L, 0), st = (u, o) => q.addColorStop(clamp(u / L), `rgba(0,0,0,${o})`); if (a > 0) { st(0, 0); st(a + 2, 0); st(a + F, 1); } else st(0, 1); if (b < L) { st(b - F, 1); st(b - 2, 0); st(L, 0); } else st(L, 1); return q; };
  m.fillStyle = fade(1, oy, oy + h, H, 110); m.fillRect(0, 0, W, H); if (w < W) { m.globalCompositeOperation = 'destination-in'; m.fillStyle = fade(0, ox, ox + w, W, 60); m.fillRect(0, 0, W, H); m.globalCompositeOperation = 'source-over'; } lay(); within(mask); g.drawImage(layer, 0, 0); pb.drawImage(photo, 0, 0); const base = make(); ctx(base).drawImage(photo, 0, 0);   // base = 방망이를 하나씩 찍는 장면(reel.js)의 바탕
  // 오려 내기: 방망이 머리 둘레와 자루 띠. 손 쪽은 서서히 사라져 다른 장의 손과 팔이 남지 않는다
  const cut = (k, wide = 2.24) => {
    const a = pr(haftOf(A)[k]), b = pr(A.ball[k]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], half = 0.034 / A.sc * U * s, vel = A.vel[k], blur = Math.min(0.8 * R, Math.hypot(vel[0], vel[1]) * U * s / 110), e = Math.atan2(vel[1], vel[0]);
    m.clearRect(0, 0, W, H); m.save(); m.shadowColor = '#000'; m.shadowBlur = 0.3 * R; m.lineCap = 'round'; const q = m.createLinearGradient(...a, ...b); q.addColorStop(0.36, 'rgba(0,0,0,0)'); q.addColorStop(0.66, '#000'); m.strokeStyle = q; m.lineWidth = 2 * half; m.beginPath(); m.moveTo(...a); m.lineTo(b[0] - u[0] * R * 0.8, b[1] - u[1] * R * 0.8); m.stroke();
    m.strokeStyle = '#000'; m.lineWidth = wide * R; m.beginPath(); m.moveTo(b[0] - Math.cos(e) * blur, b[1] - Math.sin(e) * blur); m.lineTo(b[0] + Math.cos(e) * blur + 0.1, b[1] + Math.sin(e) * blur); m.stroke(); m.restore(); within(mask);
  };
  // 배경이 맞나: 방망이 머리 바로 바깥 고리에서 두 장의 색을 견준다. 카메라가 움직였으면 크게 어긋난다
  const ring = (x, k) => { const b = pr(A.ball[k]); return Array.from({ length: 20 }, (_, i) => { const a = i / 20 * 6.2832, X = Math.round(b[0] + Math.cos(a) * 1.62 * R), Y = Math.round(b[1] + Math.sin(a) * 1.62 * R); return X > 0 && Y > 0 && X < W - 1 && Y < H - 1 ? [...x.getImageData(X, Y, 1, 1).data].slice(0, 3) : null; }); }, lum = c => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  // 오려 낸 방망이를 한 장씩 따로도 둔다: 하나씩 찍히는 장면(reel.js)이 쓴다
  const layers = {}, hold = (k, op) => { const a = pr(haftOf(A)[k]), b = pr(A.ball[k]), z = 2.3 * R, X = Math.max(0, Math.floor(Math.min(a[0], b[0]) - z)), Y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - z)), c = make(Math.max(1, Math.min(W, Math.ceil(Math.max(a[0], b[0]) + z)) - X), Math.max(1, Math.min(H, Math.ceil(Math.max(a[1], b[1]) + z)) - Y)); ctx(c).drawImage(layer, -X, -Y); layers[k] = { c, X, Y, op }; };
  // 가장 무거운 방망이는 등 뒤, 어두운 옷 앞에 있어 묻히기 쉽다. 오려 낸 그 자리의 어두운 곳만 두 배쯤 밝힌다(모양은 영상 그대로)
  const lift = () => { const a = pr(haftOf(A)[k1]), b = pr(A.ball[k1]), z = 2.3 * R, X = Math.max(0, Math.floor(Math.min(a[0], b[0]) - z)), Y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - z)), w = Math.min(W, Math.ceil(Math.max(a[0], b[0]) + z)) - X, h = Math.min(H, Math.ceil(Math.max(a[1], b[1]) + z)) - Y; if (w < 2 || h < 2) return; const D = l.getImageData(X, Y, w, h), d = D.data, up = Uint8ClampedArray.from({ length: 256 }, (_, i) => (i < 120 ? i + 0.95 * i * (1 - i / 120) : i)); for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { d[i] = up[d[i]]; d[i + 1] = up[d[i + 1]]; d[i + 2] = up[d[i + 2]]; } l.putImageData(D, X, Y); };
  const light = () => { const b = pr(A.ball[k1]), z = 1.32 * R + 6, q = l.createRadialGradient(...b, 0.8 * R, ...b, z); q.addColorStop(0, 'rgba(120,214,250,.7)'); q.addColorStop(1, 'rgba(99,205,246,.34)'); l.globalCompositeOperation = 'destination-over'; l.fillStyle = q; l.beginPath(); l.arc(...b, z, 0, 7); l.fill(); l.globalCompositeOperation = 'source-over'; };   // 고리 안을 채우는 빛
  const kept = [k1]; let dropped = 0; lay(); cut(k1, 2); lift(); light(); hold(k1, 'source-over'); ctx(top).drawImage(layer, 0, 0);   // 가장 무거운 방망이는 마지막에 맨 위로
  for (const k of ks.slice(1).sort((a, b) => Math.abs(b - k1) - Math.abs(a - k1))) {
    await seek(S, k); if (!alive()) return null; look(S, k); lay(); const p = ring(l, k), q = ring(pb, k), e = p.map((c, i) => (c && q[i] ? Math.abs(c[0] - q[i][0]) + Math.abs(c[1] - q[i][1]) + Math.abs(c[2] - q[i][2]) : -1)).filter(z => z >= 0).sort((a, b) => a - b), off = e[Math.floor(e.length * 0.6)];
    if (window.__strobe) window.__strobe.push([k - k1, e.length, off]); if (e.length > 8 && off > 84) { dropped++; continue; }
    // 어두운 방망이는 더 어두운 쪽을, 밝은 방망이는 더 밝은 쪽을 남기며 겹친다: 오려 낸 둘레의 배경이 옆 방망이를 덮지 않는다
    const b = pr(A.ball[k]), z = Math.max(2, Math.round(R * 0.5)), D = l.getImageData(clamp(Math.round(b[0] - z), 0, W - 2 * z), clamp(Math.round(b[1] - z), 0, H - 2 * z), 2 * z, 2 * z).data, edge = p.filter(Boolean); let c0 = 0; for (let i = 0; i < D.length; i += 16) c0 += lum([D[i], D[i + 1], D[i + 2]]); c0 /= D.length / 16; const c1 = edge.reduce((a, c) => a + lum(c), 0) / (edge.length || 1);
    cut(k); g.globalCompositeOperation = c0 < c1 - 10 ? 'darken' : c0 > c1 + 10 ? 'lighten' : 'source-over'; hold(k, g.globalCompositeOperation); g.drawImage(layer, 0, 0); g.globalCompositeOperation = 'source-over'; kept.push(k);
  }
  g.drawImage(top, 0, 0); for (const c of [layer, mask, probe, top]) c.width = c.height = 1;   // 휴대폰의 캔버스 자리를 바로 돌려준다
  return dropped > 0.34 * ks.length || kept.length < 6 ? null : { photo, base, layers, S, r, pr, R, dropped, kept: kept.sort((a, b) => a - b) };
}

// 되살린 몸 하나와 계산한 자리의 방망이들. 영상을 싣지 않는 예시, 카메라가 움직여 오려 낼 수 없는 영상이 쓴다
export function studio({ S, r }, video) {
  const A = S.A, Q = S.Q, k1 = r.hi; if (!Q || !r.turn) return null; const ks = picks(S, r); if (ks.length < 6) return null;
  const { pr, R, s } = fit({ S, r }, ks, video.h), px = video.h * s / A.sc, view = { u0: pr([Q.cx, 0.5])[0], v0: pr([0, 0.5])[1], px }, body = (x, floor) => drawOrbit(x, Q, k1, { rect: [0, 0, W, H], view, cam: { dist: Q.D }, q: 1, R: A.R * A.sc, only: true, floor });
  const photo = canvas(), g = ctx(photo), c = pr(A.hip[k1]), glow = g.createRadialGradient(c[0], c[1] - 160, 40, c[0], c[1] - 160, 980); glow.addColorStop(0, '#26303D'); glow.addColorStop(0.55, '#141A23'); glow.addColorStop(1, '#0B0F16'); g.fillStyle = glow; g.fillRect(0, 0, W, H); body(g, 0.7); const base = canvas(); ctx(base).drawImage(photo, 0, 0);
  const man = canvas(); body(ctx(man), 0); const layers = {}, z = 1.3 * R;
  for (const k of ks) {
    const a = pr(haftOf(A)[k]), b = pr(A.ball[k]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, X = Math.max(0, Math.floor(Math.min(a[0], b[0]) - z)), Y = Math.max(0, Math.floor(Math.min(a[1], b[1]) - z)), e = canvas(Math.max(1, Math.min(W, Math.ceil(Math.max(a[0], b[0]) + z)) - X), Math.max(1, Math.min(H, Math.ceil(Math.max(a[1], b[1]) + z)) - Y)), x = ctx(e); layers[k] = { c: e, X, Y, op: 'source-over' }; if (k === k1) continue; x.translate(-X, -Y);
    const q = x.createLinearGradient(...a, ...b); q.addColorStop(0.3, 'rgba(99,150,176,0)'); q.addColorStop(0.62, 'rgba(99,150,176,1)'); x.strokeStyle = q; x.lineWidth = 0.026 * px; x.beginPath(); x.moveTo(...a); x.lineTo(b[0] - (b[0] - a[0]) / d * R * 0.8, b[1] - (b[1] - a[1]) / d * R * 0.8); x.stroke();
    const o = x.createRadialGradient(b[0] - 0.34 * R, b[1] - 0.5 * R, 0.05 * R, b[0], b[1], R); o.addColorStop(0, '#8FA3B5'); o.addColorStop(0.42, '#4A5867'); o.addColorStop(0.86, '#1B222D'); o.addColorStop(1, '#4E93B2'); x.fillStyle = o; x.beginPath(); x.arc(...b, R, 0, 7); x.fill();
    if (Q.ball[k][2] > 0) { x.globalCompositeOperation = 'destination-out'; x.drawImage(man, 0, 0); }   // 몸 앞에 있는 방망이는 뒤에서 보면 몸에 가린다
    g.drawImage(e, X, Y);
  }
  man.width = man.height = 1; return { photo, base, layers, S, r, pr, R, dropped: 0, built: true, kept: ks.sort((a, b) => a - b) };
}

// 사진 바로 위에 얹는 것: 위아래를 누르는 막 · 방망이 끝의 길 · 방망이마다의 무게. upto = 여기까지 찍힌 방망이만
export function over(g, { S, r, pr, R, kept, built }, say, upto = kept.length, dim = true) {
  const A = S.A, f = k => S.felt[clamp(k, 0, A.n - 1)], on = kept.slice(0, upto);
  const veil = (y, h, stops) => { const q = g.createLinearGradient(0, y, 0, y + h); for (const [u, a] of stops) q.addColorStop(u, `rgba(9,12,18,${a})`); g.fillStyle = q; g.fillRect(0, y, W, h); }, hot = pr(A.ball[r.hi]), lit = upto === kept.length || on.includes(r.hi); if (dim) { veil(0, 680, [[0, 0.94], [0.66, 0.72], [1, 0]]); g.save(); if (lit) { g.beginPath(); g.rect(0, 0, W, H); g.arc(...hot, 1.32 * R + 6, 0, 7); g.clip('evenodd'); } veil(1330, H - 1330, built ? [[0, 0], [0.1, 0.5], [0.2, 0.93], [1, 0.97]] : [[0, 0], [0.2, 0.8], [0.5, 0.94], [1, 0.97]]); g.restore(); }
  // 방망이 끝의 길: 무거울수록 굵고 파랗다. 장과 장 사이는 둥글게 잇고, 가장 무거운 방망이의 고리 안은 비워 방망이가 보이게 한다
  const heavy = hot, ring = 1.32 * R + 6, way = []; for (let k = kept[0], e = on[on.length - 1] ?? 0; k < e; k++) { const p = [k - 1, k, k + 1, k + 2].map(i => pr(A.ball[clamp(i, 0, A.n - 1)])); for (let j = 0; j < 4; j++) { const t = j / 4, t2 = t * t, t3 = t2 * t; way.push([[0, 1].map(d => 0.5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * t + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * t2 + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * t3)), clamp((Number.isFinite(f(k)) && Number.isFinite(f(k + 1)) ? lerp(f(k), f(k + 1), t) - 1 : 0) / 3)]); } if (k === e - 1) way.push([p[2], way[way.length - 1][1]]); }
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(...heavy, ring, 0, 7); g.clip('evenodd'); g.lineCap = g.lineJoin = 'round'; for (const pass of [0, 1]) for (let i = 0; i + 1 < way.length; i++) { const z = way[i][1]; g.globalAlpha = pass ? 1 : 0.3; g.strokeStyle = pass ? `rgb(${Math.round(lerp(245, 99, z))},${Math.round(lerp(242, 205, z))},${Math.round(lerp(235, 246, z))})` : '#000'; g.lineWidth = lerp(2.5, 11, z) + (pass ? 0 : 5); g.beginPath(); g.moveTo(...way[i][0]); g.lineTo(...way[i + 1][0]); g.stroke(); } g.restore();
  // 방망이 머리마다 그 순간의 무게. 덜 확실한 자리에는 숫자를 쓰지 않는다
  const said = []; for (const k of [r.hi, ...kept.filter(k => k !== r.hi).sort((a, b) => f(b) - f(a))]) {
    const p = pr(A.ball[k]); if (!Number.isFinite(f(k)) || (k !== r.hi && S.guess[k] > 0.5) || said.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.35 * R)) continue; said.push(p); const big = k === r.hi; if (big ? upto < kept.length && !(on[on.length - 1] >= k) : !on.includes(k)) continue; const z = Math.max(big ? 58 : 40, R * (big ? 1.2 : 0.86)), t = say(f(k))[0]; if (big) { g.save(); g.globalAlpha = 0.55; g.fillStyle = '#0B1017'; g.beginPath(); g.arc(...p, ring, 0, 7); g.fill(); g.restore(); g.strokeStyle = '#63CDF6'; g.lineWidth = 6; g.beginPath(); g.arc(...p, ring, 0, 7); g.stroke(); }
    g.save(); g.globalAlpha = big ? 1 : 1 - 0.4 * S.guess[k]; g.font = `700 ${Math.round(z)}px ${BC}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,12,18,.85)'; g.lineWidth = z * 0.16; g.strokeText(t, p[0], p[1] + z * 0.05); g.fillStyle = '#fff'; g.fillText(t, p[0], p[1] + z * 0.05); g.restore();
  }
}
// 사진 위의 글과 숫자. say(배수) → ['34', 'kg'] 또는 ['4.3', '×']
export function poster(shot, say, { lang = 'ko', kg = 0 } = {}) {
  const { photo, S, r } = shot, T = FILM[lang] || FILM.en, KO = lang === 'ko', A = S.A, out = canvas(), g = ctx(out), ink = 'rgba(245,242,235,', f = k => S.felt[clamp(k, 0, A.n - 1)], loc = t => (lang === 'es' ? t.replace('.', ',') : t); g.drawImage(photo, 0, 0); over(g, shot, say);
  const font = (t, z, wt) => { g.font = /[가-힣]/.test(t) ? `${wt >= 700 ? 700 : 600} ${Math.round(z * (z < 33 ? 0.92 : 0.84))}px ${PT}` : `${wt} ${z}px ${BC}`; }, txt = (t, X, Y, z, wt = 600, a = 1, al = 'left', max = 0) => { let q = z; font(t, q, wt); while (max && g.measureText(t).width > max && q > z * 0.6) font(t, --q, wt); g.fillStyle = `${ink}${a})`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillText(t, X, Y); return g.measureText(t).width; }, num = (t, X, Y, z) => { g.font = `700 ${z}px ${BC}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = `${ink}1)`; g.fillText(t, X, Y); return g.measureText(t).width; };
  // 머리글: 큰 숫자 하나. 오른쪽 위는 앱과 만든 곳의 이름
  const [n, un] = say(f(r.hi)), one = un === '×', x = f(r.hi).toFixed(1); txt(kg ? T.strobe(loc(String(kg))) : T.strobe0, MX, Y1, 46, 600, 1, 'left', W - 2 * MX); txt('AI MOTION', W - MX, 400, 50, 700, 0.8, 'right'); txt('@persianmeel', W - MX, 448, 46, 500, 0.8, 'right');
  { let X = MX; if (!one) X += txt(T.about, X, Y2, 58, 600, 0.72) + 16; X += num(n, X - 5, Y2, 220); X += txt(un, X + (one ? 0 : 8), Y2, one ? 150 : 84, 700) + 34; txt(kg ? T.ofKg(loc(x), kg) : T.strobe1, X, Y2, 54, 600, 1, 'left', W - MX - X); }
  // 아래: 이 스윙의 점수(80점부터. 그 아래면 폭) · 가장 빠를 때 · 걸린 시간
  const cw = (W - 2 * MX) / 3; [r.score >= 80 ? [String(r.score), '/100', T.scoreL] : [String(Math.round(r.c.width.v)), 'cm', T.wideL], [loc(Math.max(...S.G.sp.slice(r.a, r.b)).toFixed(1)), 'm/s', T.fastL], [loc(((Math.min(r.b, S.n) - r.a) / A.F).toFixed(2)), KO ? '초' : 's', T.lapL]].forEach(([a, u, t], i) => { const X = MX + i * cw, w = num(a, X - 2, Y3, 76); txt(u, X + w + 6, Y3, 38, 500, 0.8); txt(t, X, Y4, 31, 500, 0.8, 'left', cw - 16); });
  txt(T.strobeN(un), MX, Y5, 28, 500, 0.62, 'left', W - 2 * MX);
  return out;
}
