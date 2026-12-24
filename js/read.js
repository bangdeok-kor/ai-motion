// read.js — 메이스벨 영상 한 편을 받아 스스로 읽는다: 훑기(장면이 바뀌는 곳 · 온몸이 보이는 곳) → 잴 곳 고르기 → 장마다 관절과 방망이 끝 찾기.
// 같은 영상이면 같은 결과가 나오게 영상을 틀어 놓고 따라가지 않고, 1/30초 자리마다 그 장면으로 옮겨서 본다.
import { newPose, toP, toW, seekTo, shown, Stop } from './extract.js?v=12';
import { sideFlips, swapSides } from './metrics.js?v=12';
import { W0, NA, NR, S1, NG, toLin, background, foreground, pack, unpack, integral, emit, viterbi, velOf, refine, radius } from './track.js?v=12';
import { swings } from './swing.js?v=12';

export const RATE = 30;                // 1초에 30장씩 잰다
export const MAX_SCAN = 90, MAX_READ = 30;   // 훑는 길이 · 장마다 재는 길이의 한도(초)
const LEAST = 3;                      // 처음부터 끝까지 보인 스윙이 이만큼은 있어야 점수를 낸다
export class Slow extends Error {}    // 장면 하나 옮기는 데 너무 오래 걸리는 영상
// 느린 휴대폰에서는 재는 길이를 줄인다(재는 꼼꼼함은 그대로). ms = 훑을 때 잰 한 장의 시간, was = 이 기기가 지난번에 쓴 길이
const LEVEL = [MAX_READ, 20, 12], WAIT = 90e3;
export function reach(ms, was = 0, L = LEVEL, wait = WAIT) {
  const need = sec => ms * RATE * sec, i = L.indexOf(was);
  if (i >= 0 && need(was) < 1.5 * wait && (!i || need(L[i - 1]) > 0.7 * wait)) return was;   // 잴 때마다 길이가 바뀌지 않게
  return L.find(sec => need(sec) <= wait) || L[L.length - 1];
}
const sorted = a => a.slice().sort((x, y) => x - y);
const med = a => { a = sorted(a); return a.length ? a[a.length >> 1] : NaN; };
const pct = (a, p) => { a = sorted(a); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0; };
const M = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const rest = () => new Promise(r => setTimeout(r));      // 화면이 그려질 틈
// 자세 추정기에는 어두운 곳을 밝힌 그림을 보여 준다(역광에서 몸이 까맣게 묻히는 영상)
const LUT = Uint8ClampedArray.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, 0.5)));
function lifter(w, h) {
  const c = canvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  return src => {
    g.drawImage(src, 0, 0, w, h);
    const im = g.getImageData(0, 0, w, h), d = im.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = LUT[d[i]]; d[i + 1] = LUT[d[i + 1]]; d[i + 2] = LUT[d[i + 2]]; }
    g.putImageData(im, 0, 0);
    return c;
  };
}
// 영상 요소를 그대로 넘기면 앞 장면을 줄 때가 있어, 옮긴 장면을 그림으로 떠서 쓴다
async function grab(v) { if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(v); } catch (e) { /* 아래로 */ } } return v; }
const free = b => { if (b && b.close) b.close(); };
const check = h => { if (h.stopped && h.stopped()) throw new Stop(); };

// ① 훑기: 초당 5장. 앞 장과 얼마나 다른가(장면이 바뀌면 둘레보다 몇 배 튄다) + 초당 2.5장은 자세도 본다
export async function scan(v, t0, t1, h = {}) {
  const S = 5, asp = v.videoWidth / v.videoHeight, w = asp >= 1 ? 64 : 36, H = Math.max(16, Math.round(w / asp)), c = canvas(w, H), g = c.getContext('2d', { willReadFrequently: true });
  const n = Math.max(2, Math.floor((t1 - t0) * S)), G = [], T = [], P = [], PW = asp >= 1 ? 640 : 360, lift = lifter(PW, Math.round(PW / asp));
  const gray = src => { g.drawImage(src, 0, 0, w, H); const d = g.getImageData(0, 0, w, H).data, o = new Float32Array(w * H); for (let i = 0; i < o.length; i++) o[i] = 255 * Math.pow((0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255, 0.55); return o; };
  const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
  const made = await newPose(h.log, h.stopped), move = [], look = [];
  try {
    for (let k = 0; k < n; k++) {
      check(h); await shown();
      const t = t0 + (k + 0.5) / S, a0 = performance.now();
      await seekTo(v, t);
      const b = await grab(v), a1 = performance.now(); move.push(a1 - a0);
      T.push(t); G.push(gray(b)); P.push(k % 2 ? null : toP(made.pose.detectForVideo(lift(b), Math.round((k + 1) * 1000 / S)))); if (k % 2 === 0) look.push(performance.now() - a1);
      if (k === 11 && med(move) > 1200) throw new Slow('seek ' + Math.round(med(move)));
      if (h.onFrame && k % 2 === 0) h.onFrame(b, P[k]);   // 자세를 본 장만 보인다. 사이 장에 앞 장의 관절을 얹으면 0.2초 어긋나 보인다
      free(b);
      if (h.say) h.say(k / n);
    }
  } finally { try { made.pose.close(); } catch (e) { /* 이미 닫힘 */ } }
  const D = G.map((x, i) => (i ? diff(x, G[i - 1]) : 0)), m = Math.round(S * 1.5), jump = [];
  for (let i = 1; i < n; i++) { const near = [...D.slice(Math.max(1, i - m), i), ...D.slice(i + 1, i + m + 1)]; if (D[i] > 18 && D[i] > 3.5 * (pct(near, 0.85) + 0.5)) jump.push(i); }
  // 바뀌는 자리를 한 장 단위로 다시 잰다
  const cuts = [];
  for (const i of jump) {
    let best = -1, bt = T[i], last = null;
    for (let f = Math.floor(T[i - 1] * RATE); f <= Math.ceil(T[i] * RATE); f++) { check(h); await seekTo(v, (f + 0.5) / RATE); const x = gray(v); if (last) { const d = diff(x, last); if (d > best) { best = d; bt = f / RATE; } } last = x; }
    cuts.push(bt);
  }
  const edge = [t0, ...cuts, t1], shots = edge.slice(0, -1).map((a, i) => ({ a, b: edge[i + 1] }));
  // 잴 수 있는 장: 머리부터 무릎까지 화면 안에 있고, 위아래 순서와 비율이 선 사람 같다(발목은 화면 끝에 걸려도 된다)
  const mean = (p, a, b, d) => (p[a][d] + p[b][d]) / 2;
  const body = p => { if (!p) return false; const sh = mean(p, 11, 12, 1), hp = mean(p, 23, 24, 1), kn = mean(p, 25, 26, 1), t = hp - sh; return p[0][1] > 0.02 && p[0][1] < sh && t > 0.08 && kn < 0.96 && (kn - hp) / t > 0.4 && (kn - hp) / t < 1.2 && Math.min(p[23][2], p[24][2]) > 0.5 && Math.max(p[25][2], p[26][2]) > 0.45; };
  const tor = p => { const a = M(p[11], p[12]), b = M(p[23], p[24]); return Math.hypot((a[0] - b[0]) * asp, a[1] - b[1]); };
  const high = p => { const h = M(p[23], p[24])[1], t = tor(p); return [Math.min(p[15][1], p[16][1]), Math.max(p[15][1], p[16][1])].map(y => (y - h) / t); };   // [위쪽 손, 아래쪽 손]의 높이(골반 = 0, 몸통 길이 = 1, 위가 -). 한 손으로 돌리면 한쪽만 오르내린다
  for (const s of shots) {
    const I = T.map((t, i) => i).filter(i => i % 2 === 0 && T[i] > s.a && T[i] < s.b), hipY = i => mean(P[i], 23, 24, 1);
    const near = i => med(I.filter(j => P[j] && Math.abs(T[j] - T[i]) < 1.7).map(hipY)), whole = i => body(P[i]) && Math.abs(hipY(i) - near(i)) < 0.06, W = I.filter(whole);
    s.people = I.filter(i => P[i]).length; s.seen = I.length ? W.length / I.length : 0;
    s.whole = W.length; s.facing = W.filter(i => P[i][11][0] > P[i][12][0] && P[i][23][0] > P[i][24][0]).length;   // 왼쪽 어깨 · 골반이 화면 오른쪽에 있다 = 카메라를 보고 있다
    s.shake = med(T.map((t, i) => i).filter(i => T[i] - 1 / S > s.a && T[i] < s.b).map(i => D[i])) || 0;
    const wr = W.map(i => high(P[i])), wide = j => pct(wr.map(q => q[j]), 0.9) - pct(wr.map(q => q[j]), 0.1);
    s.move = wr.length > 3 ? Math.max(wide(0), wide(1)) : 0;
    // 온몸이 이어서 보이는 가장 긴 토막(한 장쯤 놓친 것은 잇는다)
    let run = null, best = null, miss = 0;
    for (const i of I) { if (whole(i)) { run = run || { a: i, b: i }; run.b = i; miss = 0; if (!best || run.b - run.a > best.b - best.a) best = { ...run }; } else if (++miss > 1) run = null; }
    if (best) {
      s.ra = Math.max(s.a, T[best.a] - 2 / S); s.rb = Math.min(s.b, T[best.b] + 2 / S); if (s.ra - s.a < 0.6) s.ra = s.a; if (s.b - s.rb < 0.6) s.rb = s.b;
      s.hand = I.filter(i => i >= best.a && i <= best.b && whole(i)).map(i => [T[i], ...high(P[i])]);   // [시각, 위쪽 손, 아래쪽 손]
    }
  }
  return { shots, cuts, ms: 1.35 * (med(move) + med(look)) };   // 재는 단계의 한 장: 옮기기 + 자세 + 방망이 찾기 몫
}

// ② 잴 곳 고르기: 온몸이 3초 넘게 이어서 보이고, 손이 오르내리며 스윙이 이어지는 토막. 많이 움직인 것부터 모두 합쳐 MAX_READ초까지.
// 휴대폰을 세워 두고 찍은 영상은 처음부터 끝까지 한 장면이라, 장면 안에서도 준비 · 쉬는 동안 · 끝나고 걸어오는 동안을 덜어낸다
const NEAR = 1.3, MOVE = 0.45, PAD = 1.8, REST = 4;   // 앞뒤 몇 초를 보고 「움직이는 중」인지 정하나 · 그동안 손이 오르내린 폭(몸통 길이 = 1) · 양 끝에 붙이는 여유(초) · 이보다 오래 쉬면 다른 토막(초)
const swept = (H, a, b) => { let sum = 0, y = null; for (const q of H) if (q[0] >= a && q[0] <= b) { if (y) sum += Math.abs(q[1] - y[1]) + Math.abs(q[2] - y[2]); y = q; } return sum; };   // a~b초에 두 손이 오르내린 길이
function busy(s) {
  const H = s.hand || [], on = H.filter(([t]) => { const Q = H.filter(q => Math.abs(q[0] - t) <= NEAR); return [1, 2].some(j => Math.max(...Q.map(q => q[j])) - Math.min(...Q.map(q => q[j])) >= MOVE); }).map(q => q[0]), out = [];
  for (const t of on) { const w = out[out.length - 1]; if (w && t - w.b < REST) w.b = t; else out.push({ a: t, b: t }); }
  return out.map(w => ({ a: Math.max(s.ra, w.a - PAD), b: Math.min(s.rb, w.b + PAD) })).map(w => ({ a: w.a - s.ra < 1 ? s.ra : w.a, b: s.rb - w.b < 1 ? s.rb : w.b }));
}
export function choose(shots, max = MAX_READ) {
  const all = [];
  for (const s of shots) {
    if (s.ra == null || s.rb - s.ra < 3 || s.move < 0.6) continue;
    for (let { a, b } of busy(s)) {
      if (b - a < 3) continue;
      if (b - a > max) { let top = -1, at = a; for (const [t] of [[a], ...s.hand.filter(q => q[0] > a && q[0] <= b - max), [b - max]]) { const m = swept(s.hand, t, t + max); if (m > top + 1e-6) { top = m; at = t; } } a = at; b = at + max; }
      all.push({ t0: a, t1: b, seen: s.seen, move: swept(s.hand, a, b) });
    }
  }
  const out = []; let sum = 0;
  for (const w of all.sort((a, b) => b.move - a.move)) { const len = w.t1 - w.t0; if (out.length && (sum + len > max + 1 || out.length >= 4)) continue; out.push(w); sum += len; }
  return out.sort((a, b) => a.t0 - b.t0).map(w => ({ ...w, t0: Math.round(w.t0 * RATE) / RATE, t1: Math.round(w.t1 * RATE) / RATE }));
}

// ③ 한 토막에서 관절과 방망이 끝을 장마다 찾는다. h.view === 'back'이면 뒤바뀐 왼쪽 · 오른쪽을 먼저 바로잡는다
export async function track(v, t0, t1, h = {}) {
  const F = RATE, asp = v.videoWidth / v.videoHeight, w = asp >= 1 ? W0 : Math.round(W0 * asp), H = Math.round(w / asp), N = w * H, n = Math.floor((t1 - t0) * F + 1e-6), half = 0.5 / F;
  const tm = [performance.now()], g2 = canvas(w, H).getContext('2d', { willReadFrequently: true }), b2 = canvas(w, H).getContext('2d', { willReadFrequently: true });
  const X = (p, i) => [p[i][0] * w, p[i][1] * H], tor = p => dist(M(X(p, 11), X(p, 12)), M(X(p, 23), X(p, 24)));
  const pixels = src => { g2.drawImage(src, 0, 0, w, H); return g2.getImageData(0, 0, w, H).data; };
  const list = [];
  for (let k = 0; k < 31; k++) { check(h); await shown(); await seekTo(v, t0 + (t1 - t0) * (k + 0.5) / 31); list.push(toLin(pixels(v), N)); }
  const B = background(list); list.length = 0; await rest();
  let made = await newPose(h.log, h.stopped), clock = 0;
  const PW = asp >= 1 ? 960 : 540, lift = lifter(PW, Math.round(PW / asp)), raw = new Array(n).fill(null), wld = new Array(n).fill(null), fg = new Array(n), fs = new Array(n), lum = [];
  // 원본의 초당 장수: 1초 30자리로 옮겨 다니며 앞 자리와 한 점도 다르지 않은 그림은 세지 않는다(원본에 새 장이 없었다)
  let seen = null, fresh = 0;
  const isNew = d => { const q = new Uint32Array(d.buffer), o = seen; seen = q; if (!o) return true; for (let i = 0; i < q.length; i++) if (q[i] !== o[i]) return true; return false; };
  const im = new Uint8ClampedArray(N * 3), a = new Float32Array(N), b = new Float32Array(N), tA = new Float32Array(N), tB = new Float32Array(N);
  const look = async (k, keep) => {
    check(h); await shown();
    await seekTo(v, t0 + k / F + half);
    const bmp = await grab(v), r = made.pose.detectForVideo(lift(bmp), Math.round(++clock * 1000 / F)), p = toP(r);
    if (keep) {
      const d = pixels(bmp);
      if (isNew(d)) fresh++;
      foreground(toLin(d, N, im), B, w, H, a, b, tA, tB); fg[k] = pack(a); fs[k] = pack(b);
      if (k % 30 === 15) { const L = new Uint8Array(N); for (let i = 0; i < N; i++) L[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8; lum.push([k, L]); }
      if (h.onFrame) h.onFrame(bmp, p);
    }
    free(bmp);
    return { p, w: p && toW(r) };
  };
  try {
    for (let k = 0; k < n; k++) { const o = await look(k, true); raw[k] = o.p; wld[k] = o.w; if (h.say) h.say(0.72 * k / n); }
    // 거꾸로 잡힌 몸(역광에서 머리와 다리를 헷갈림) · 못 잡은 장: 뒤의 멀쩡한 장에서 거꾸로 다시 찾는다
    const upright = p => p && X(p, 0)[1] < M(X(p, 23), X(p, 24))[1] && M(X(p, 11), X(p, 12))[1] < M(X(p, 23), X(p, 24))[1] && M(X(p, 27), X(p, 28))[1] > M(X(p, 23), X(p, 24))[1];
    let T = med(raw.filter(upright).map(tor)) || H * 0.25;
    const good = p => upright(p) && tor(p) > 0.55 * T && tor(p) < 1.6 * T;
    for (let k = n - 1; k >= 0; k--) {
      if (good(raw[k])) continue;
      let e = k; while (e >= 0 && !good(raw[e])) e--;
      if (k - e >= 3 && k + 1 < n) {
        try { made.pose.close(); } catch (x) { /* 이미 닫힘 */ }
        made = await newPose(h.log, h.stopped); clock = 0;
        for (let i = Math.min(n - 1, k + 6); i > k; i--) await look(i, false);
        for (let i = k; i > e; i--) { const o = await look(i, false); if (good(o.p)) { raw[i] = o.p; wld[i] = o.w; } }
      }
      k = e + 1;
    }
    if (!raw.some(good)) return null;
    T = med(raw.filter(good).map(tor));
    for (let k = 0; k < n; k++) if (!good(raw[k])) raw[k] = wld[k] = null;
    // 코가 귀보다 카메라에서 먼가(m, +면 등을 보인다) · 얼굴 점이 보인다는 정도
    const face = [med(wld.filter(Boolean).map(q => q[0][2] - (q[7][2] + q[8][2]) / 2)), med(raw.filter(Boolean).map(q => q[0][2])), med(raw.filter(Boolean).map(q => (q[2][2] + q[5][2]) / 2))];
    let swapped = 0;
    if (h.view === 'back') sideFlips(raw, asp).forEach((f, k) => { if (f && raw[k]) { raw[k] = swapSides(raw[k]); if (wld[k]) wld[k] = swapSides(wld[k]); swapped++; } });
    // 못 잡은 장은 앞뒤 멀쩡한 장 사이를 잇는다(방망이를 찾을 때만 쓰고, 결과에는 못 잰 장으로 남긴다)
    const P = raw.slice(); let i0 = P.findIndex(Boolean);
    for (let k = 0; k < i0; k++) P[k] = P[i0];
    for (let k = i0 + 1; k < n; k++) if (P[k]) { for (let i = i0 + 1; i < k; i++) { const u = (i - i0) / (k - i0); P[i] = P[i0].map((z, m) => [z[0] + (P[k][m][0] - z[0]) * u, z[1] + (P[k][m][1] - z[1]) * u, 0.1]); } i0 = k; }
    for (let k = i0 + 1; k < n; k++) P[k] = P[i0];
    // 장마다 상태별 점수(또렷한 판 E1 · 옅은 판 E2)
    tm.push(performance.now());
    const L = 2.6 * T, R = 0.19 * T, E1 = [], E2 = [], Gs = [], body = new Uint8Array(N), I = new Float64Array((w + 1) * (H + 1)), J = new Float64Array((w + 1) * (H + 1)), dark = [];
    const LIMB = [[11, 13, 0.20], [13, 15, 0.16], [12, 14, 0.20], [14, 16, 0.16], [23, 25, 0.30], [25, 27, 0.22], [24, 26, 0.30], [26, 28, 0.22]];
    for (let k = 0; k < n; k++) {
      const p = P[k], ln = (s, e, wd) => { b2.lineWidth = wd * T; b2.beginPath(); b2.moveTo(...s); b2.lineTo(...e); b2.stroke(); };
      b2.fillStyle = '#000'; b2.fillRect(0, 0, w, H); b2.fillStyle = b2.strokeStyle = '#fff'; b2.lineCap = b2.lineJoin = 'round';
      const sh = [X(p, 11), X(p, 12)], hp = [X(p, 23), X(p, 24)];
      b2.beginPath(); b2.moveTo(...sh[0]); b2.lineTo(...sh[1]); b2.lineTo(...hp[1]); b2.lineTo(...hp[0]); b2.closePath(); b2.fill();
      ln(...sh, 0.22); ln(...hp, 0.3); ln(M(...sh), M(...hp), 0.42);
      b2.beginPath(); b2.arc(...X(p, 0), 0.24 * T, 0, 7); b2.fill();
      for (const [s, e, wd] of LIMB) ln(X(p, s), X(p, e), wd);
      const bd = b2.getImageData(0, 0, w, H).data; for (let i = 0; i < N; i++) body[i] = bd[i * 4] > 100 ? 1 : 0;
      const li = lum.find(o => o[0] === k);
      if (li) { let s = 0, c = 0, q = 0; for (let i = 0; i < N; i++) if (body[i]) { s += li[1][i]; c++; } else q += li[1][i]; dark.push([s / Math.max(1, c), q / Math.max(1, N - c)]); }
      integral(body, w, H, J);
      const wl = X(p, 15), wr = X(p, 16), grips = [M(wl, wr), wl, wr], e1 = new Float32Array(NG * S1), e2 = new Float32Array(NG * S1);
      integral(unpack(fg[k], a), w, H, I); grips.forEach((g, i) => emit(I, J, a, body, w, H, g, L, R, e1, i * S1));
      integral(unpack(fs[k], b), w, H, I); grips.forEach((g, i) => emit(I, J, b, body, w, H, g, L, R, e2, i * S1));
      E1.push(e1); E2.push(e2); Gs.push(grips); fg[k] = null;
      if (k % 12 === 0) { check(h); if (h.say) h.say(0.72 + 0.12 * k / n); await rest(); }
    }
    tm.push(performance.now());
    // 길 찾기 세 번: 또렷한 판으로 → 그 빠르기를 알고 다시 → 그 길 둘레에서 옅은 판까지 보고 마지막
    const say = u => { check(h); if (h.say) h.say(u); return rest(); };
    let path = await viterbi(E1, null, () => say(0.87)); path = await viterbi(E1, velOf(path), () => say(0.91));
    const vel = velOf(path);
    for (let k = 0; k < n; k++) { const e1 = E1[k], e2 = E2[k], s0 = path[k], a0 = Math.floor((s0 % S1) / NR), r0 = s0 % NR; for (let i = 0; i < e2.length; i++) { const A = Math.floor((i % S1) / NR), r = i % NR, da = Math.abs(((A - a0 + NA * 1.5) % NA) - NA / 2); e2[i] = da > 5 || Math.abs(r - r0) > 6 ? -3 : 0.35 * e1[i] + 0.65 * e2[i] + (r > r0 ? 0.02 * (r - r0) : 0); } }
    path = await viterbi(E2, vel, () => say(0.95));
    const out = [];
    for (let k = 0; k < n; k++) {
      const s = path[k], hold = Math.floor(s / S1), A = Math.floor((s % S1) / NR), rr = radius(s % NR, L), G = Gs[k][hold], x = G[0] + Math.cos(A * 2 * Math.PI / NA) * rr, y = G[1] + Math.sin(A * 2 * Math.PI / NA) * rr;
      integral(unpack(fs[k], b), w, H, I);
      const z = refine(I, w, H, x, y, R), c = z[2] > 0.30 ? z : [x, y];
      out.push({ t: t0 + k / F, hold, grip: [G[0] / w, G[1] / H], head: [c[0] / w, c[1] / H], sc: E2[k][s], q: z[2] });
      if (k % 60 === 0) await say(0.97);
    }
    if (h.say) h.say(1); tm.push(performance.now()); if (h.log) h.log('track ms', { n, frames: Math.round(tm[1] - tm[0]), score: Math.round(tm[2] - tm[1]), path: Math.round(tm[3] - tm[2]) });
    const shade = [med(dark.map(o => o[0])), med(dark.map(o => o[1]))];
    return { t0, t1, fps: F, real: +(F * fresh / n).toFixed(1), w, h: H, asp, T: T / H, L: L / H, R: R / H, raw, wld, out, swapped, face, shade, dark: shade[0] < 55 && shade[1] > shade[0] + 25 };
  } finally { try { made.pose.close(); } catch (e) { /* 이미 닫힘 */ } }
}

// 통째로. h: { H(키 m), view, sure(뒤에서 찍은 것이 맞다고 했다), max(지난번 재는 길이), say(0~1, 단계), stopped(), log, onFrame(그림, 관절) } → { sets, rest, windows, shots, cuts, why: '' = 됐다 }
export async function read(v, t0, t1, h = {}) {
  const at = [performance.now()], part = (a, b, name) => ({ ...h, say: u => h.say && h.say(a + (b - a) * u, name) });
  const whole = t1 - t0, S = await scan(v, t0, t1, part(0, 0.2, 'scan')); at.push(performance.now());
  const max = reach(S.ms, h.max), W = choose(S.shots, max), sum = W.reduce((s, w) => s + w.t1 - w.t0, 0), sets = [], drop = [];
  let u = 0.2;
  for (const [i, w] of W.entries()) {
    const d = 0.8 * (w.t1 - w.t0) / sum, J = await track(v, w.t0, w.t1, part(u, u + d, 'track')); u += d;
    const A = J ? swings(J, { H: h.H }) : { empty: 'nobody', hearts: [] }, s = { id: 'w' + i, t0: w.t0, t1: w.t1, dark: !!(J && J.dark), J, A };
    (A.hearts.some(x => x.clean) ? sets : drop).push(s);
    if (h.log) h.log('window', { i, t0: w.t0, t1: w.t1, n: A.hearts.length, clean: A.hearts.filter(x => x.clean).length, whole: A.hearts.filter(x => x.clean && x.whole).length, why: A.empty || '', real: J && J.real, back: A.back, swapped: J && J.swapped, face: J && J.face.map(q => +q.toFixed(3)), shade: J && J.shade.map(Math.round) });
  }
  at.push(performance.now());
  // 스윙이 많이 담긴 세트 셋까지
  const val = s => s.A.hearts.filter(x => x.ok && x.whole).length + 0.3 * s.A.hearts.filter(x => x.clean).length, use = sets.slice().sort((a, b) => val(b) - val(a)).slice(0, 3).sort((a, b) => a.t0 - b.t0);
  const people = S.shots.reduce((s, x) => s + x.people, 0), full = use.reduce((c, s) => c + s.A.hearts.filter(x => x.clean && x.whole).length, 0) >= LEAST;
  const why = full ? '' : !people ? 'nobody' : !W.length ? (S.shots.some(s => s.ra != null && s.rb - s.ra >= 3) ? 'still' : 'far') : use.length ? 'cut' : drop.some(s => s.A.hearts.length) ? 'lost' : drop.every(s => s.A.empty === 'nobody') ? 'nobody' : 'still';
  // 앞에서 찍은 영상: 훑을 때도 잴 때도 거의 모든 장에서 몸이 카메라를 보고 있다
  const seen = S.shots.reduce((s, x) => s + x.whole, 0), facing = seen ? S.shots.reduce((s, x) => s + x.facing, 0) / seen : 0, all = [...sets, ...drop].filter(s => s.J), turn = all.length ? all.reduce((q, s) => q + s.J.swapped, 0) / all.reduce((q, s) => q + s.J.raw.filter(Boolean).length, 0) : facing;
  const front = h.view === 'back' && !h.sure && seen >= 5 && facing > 0.85 && turn > 0.85 && all.every(s => !(s.J.face[0] > 0));
  if (h.log) h.log('read', { why, front, facing: +facing.toFixed(2), turn: +turn.toFixed(2), max, frameMs: Math.round(S.ms), shots: S.shots.map(s => ({ a: +s.a.toFixed(2), b: +s.b.toFixed(2), seen: +s.seen.toFixed(2), move: +s.move.toFixed(2), shake: +s.shake.toFixed(1) })), scanMs: Math.round(at[1] - at[0]), trackMs: Math.round(at[2] - at[1]) });
  return { sets: full ? use : [], rest: [...drop, ...sets.filter(s => !full || !use.includes(s))], windows: W, shots: S.shots, cuts: S.cuts, why: front ? 'front' : why, max, read: sum, whole, ms: { scan: at[1] - at[0], track: at[2] - at[1] } };
}
