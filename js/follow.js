// follow.js — 어디서 어떻게 찍은 영상이든 운동하는 사람 하나를 따라간다(앞 · 옆에서 찍은 영상, 손에 들고 찍은 영상, 사람이 많은 곳).
// 찾기: 카메라가 움직인 만큼 되돌려 놓고 → 보이는 사람을 모두 찾아 → 손과 몸을 가장 크게 움직인 사람을 고르고 → 가장 많이 움직인 토막을 고른다.
// 재기: 그 사람 둘레만 크게 잘라 장마다 관절을 찾고, 도구가 하나인 운동(메이스벨)은 움직임으로 도구 끝을 찾은 뒤 그 색을 익혀 한 번 더 찾는다.
import { newPose, seekTo, shown, Stop } from './extract.js?v=16';
import { swapSides } from './metrics.js?v=16';
import { NA, NR, S1, NG, pack, unpack, integral, emit, viterbi, velOf, refine, radius } from './track.js?v=16';
import { Cam, ID, LONG, mul, inv, put, pyramid, corners, register } from './steady.js?v=16';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), sorted = a => a.slice().sort((x, y) => x - y), med = a => { a = sorted(a.filter(Number.isFinite)); return a.length ? a[a.length >> 1] : NaN; };
const pct = (a, p) => { a = sorted(a); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0; }, wide = a => pct(a, 0.9) - pct(a, 0.1);
const M = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const rest = () => new Promise(r => setTimeout(r)), check = h => { if (h.stopped && h.stopped()) throw new Stop(); };
async function grab(v) { if (typeof createImageBitmap === 'function') { try { return await createImageBitmap(v); } catch (e) { /* 아래로 */ } } return v; }
const free = b => { if (b && b.close) b.close(); };
const LUT = Uint8ClampedArray.from({ length: 256 }, (_, i) => Math.round(255 * Math.pow(i / 255, 0.5)));   // 자세 추정기에는 어두운 곳을 밝혀 보여 준다
const lift = (g, w, h) => { const im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { d[i] = LUT[d[i]]; d[i + 1] = LUT[d[i + 1]]; d[i + 2] = LUT[d[i + 2]]; } g.putImageData(im, 0, 0); return g.canvas; };
// 자세 추정 결과의 모든 사람. p = 보여 준 그림에서의 자리(0~1), w = 입체 어림(m)
const each = r => ((r && r.landmarks) || []).map((lm, i) => ({ p: lm.map(q => [q.x, q.y, q.x < 0 || q.x > 1 || q.y < 0 || q.y > 1 ? 0 : (q.visibility == null ? 1 : q.visibility)]), w: r.worldLandmarks && r.worldLandmarks[i] ? r.worldLandmarks[i].map(q => [q.x, q.y, q.z]) : null }));
// 원본 px로 옮긴 사람: 골반 · 몸통 길이 · 관절. 몸통이 안 보이거나 거꾸로면 null
const person = (o, [x, y, w, h]) => { const P = o.p.map(q => [x + q[0] * w, y + q[1] * h, q[2]]), sh = M(P[11], P[12]), hip = M(P[23], P[24]), T = dist(sh, hip), sure = Math.min(Math.max(P[11][2], P[12][2]), Math.max(P[23][2], P[24][2])); return T > 8 && hip[1] > sh[1] + 0.3 * T && sure > 0.4 ? { P, hip, sh, T, sure } : null; };

const rateOf = len => (len > 45 ? 3 : 5);   // 찾을 때 1초에 보는 장수(관절은 두 장에 한 번). 긴 영상은 성기게 본다
const JOINTS = [15, 16, 13, 14];

// 같은 사람끼리 잇는다. seen = [{ k, list: [person] }], G[k] = 그 장 → 첫 장 변환
function tracksOf(seen, G) {
  const L = [];
  for (const { k, list } of seen) {
    const used = new Set(), g = G[k], z = Math.hypot(g[0], g[1]);
    for (const o of list.slice().sort((a, b) => b.T - a.T)) {
      const hip = put(g, ...o.hip), T = o.T * z; let best = null;
      for (const t of L) if (!used.has(t)) { const d = dist(t.hip, hip) / Math.max(t.T, T) + 0.7 * Math.abs(Math.log(T / t.T)); if (d < 0.95 && (!best || d < best.d)) best = { d, t }; }
      const t = best ? best.t : { hip, T, at: [] }; if (!best) L.push(t); used.add(t);
      t.hip = t.hip.map((v, i) => v + (hip[i] - v) * 0.4); t.T += (T - t.T) * 0.3; t.at.push({ k, hip, T, J: o.P.map(q => [...put(g, q[0], q[1]), q[2]]) });
    }
  }
  return L;
}
// 운동하는 사람다운 정도: 손이 오르내린 폭(몸통 길이 = 1) · 얼마나 자주 보였나 · 얼마나 크게 찍혔나
function worth(t, total, vh) {
  const rel = (j, d) => t.at.filter(q => q.J[j][2] > 0.2).map(q => (q.J[j][d] - q.hip[d]) / q.T), up = Math.max(wide(rel(15, 1)), wide(rel(16, 1))), side = Math.max(wide(rel(15, 0)), wide(rel(16, 0))), sit = wide(t.at.map(q => q.hip[1] / q.T)), move = Math.min(2.2, up + 0.4 * side + sit), share = t.at.length / Math.max(1, total);
  return Object.assign(t, { move, share, score: clamp(move / 0.9, 0, 1.4) * Math.min(1, share / 0.55) * Math.sqrt(clamp(t.T / (0.14 * vh), 0.25, 1.7)) });
}

// 어림한 자리에서 시작해 이어 따라간다. 사람이 많은 곳에서는 몸 둘레만 좁게 잘라야 다른 사람이 먼저 잡히지 않는다.
// from = 기준 장의 { hip, T } · ks = 볼 장들. 돌려주는 것: { at, n, hip, T }
async function chase(v, T, G, ks, from, h, say, made = null, quick = false) {
  const vw = v.videoWidth, vh = v.videoHeight, W = 448, H = 528, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true }), at = [], own = !made; let now = from.hip.slice(), size = from.T, miss = 0; if (own) made = await crowdPose(h);
  const dark = () => { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }, see = () => made.pose.detectForVideo(c, (made.clock = (made.clock || 0) + 100)); if (!own) { dark(); see(); see(); }   // 앞서 보던 사람을 잊게 한다
  try {
    for (const [i, k] of ks.entries()) {
      check(h); await shown(); await seekTo(v, T[k]); const b = await grab(v), I = inv(G[k]), z = Math.hypot(I[0], I[1]) * size, [x, y] = put(I, ...now), q = [x - 1.7 * z, y - 2.8 * z, 3.4 * z, 4 * z];
      dark(); g.setTransform(W / q[2], 0, 0, H / q[3], -q[0] * W / q[2], -q[1] * H / q[3]); g.drawImage(b, 0, 0, vw, vh); g.setTransform(1, 0, 0, 1, 0, 0); free(b); lift(g, W, H);
      see(); const L = each(see()), o = L.map(o => person(o, q)).filter(Boolean).map(o => ({ ...o, d: dist(o.hip, [x, y]) / z + Math.abs(Math.log(o.T / z)) })).sort((a, b) => a.d - b.d)[0];   // 같은 장을 두 번 보여 주면 자리가 바로 잡힌다
      if (o && o.d < 0.8) { const hip = put(G[k], ...o.hip), T1 = o.T * Math.hypot(G[k][0], G[k][1]); at.push({ k, t: T[k], hip, T: T1, J: o.P.map(p => [...put(G[k], p[0], p[1]), p[2]]) }); now = now.map((v, j) => v + (hip[j] - v) * 0.25); size += (T1 - size) * 0.15; miss = 0; } else if (++miss > 1 || L.length > 1) { dark(); see(); see(); }
      say((i + 1) / ks.length); if (quick && i > 4 && !at.length) break;
    }
  } finally { if (own) shut(made); }
  return { at, n: ks.length, hip: [med(at.map(q => q.hip[0])), med(at.map(q => q.hip[1]))], T: med(at.map(q => q.T)) };
}

// 한 사람만 물고 따라가게 한다. 여러 사람을 함께 찾게 하면 둘레 사람이 자리를 차지해 정작 그 사람을 놓친다(사람 많은 영상에서 잰 값: 150장 중 97장 → 149장, 한 장에 41 → 16ms)
const ONE = det => ({ numPoses: 1, minPoseDetectionConfidence: det, minPosePresenceConfidence: 0.2, minTrackingConfidence: 0.2 }), crowdPose = h => newPose(h.log, h.stopped, ONE(0.15)), shut = m => { try { m.pose.close(); } catch (e) { /* 이미 닫힘 */ } };

// ① 찾기 → { shots: [{ a, b, k0, k1 }], G, T(시각), who | null, people, moved, ms }
export async function find(v, t0, t1, h = {}) {
  const RATE = rateOf(t1 - t0), vw = v.videoWidth, vh = v.videoHeight, lw = vw >= vh ? LONG : Math.round(LONG * vw / vh), lh = vw >= vh ? Math.round(LONG * vh / vw) : LONG, kx = vw / lw, up = T => [T[0], T[1], T[2] * kx, T[3] * kx];
  const n = Math.max(4, Math.floor((t1 - t0) * RATE)), g = canvas(lw, lh).getContext('2d', { willReadFrequently: true }), PW = vw >= vh ? 704 : 416, PH = Math.round(PW * vh / vw), pg = canvas(PW, PH).getContext('2d', { willReadFrequently: true });
  // 움직임 지도: 카메라가 움직인 만큼 되돌린 뒤 장 사이에 달라진 밝기를 쌓는다. 사람이 많아도 휘두르는 사람 둘레가 가장 밝다
  const ew = lw >> 1, eh = lh >> 1, EW = 2 * ew, EH = 2 * eh, cell = vw / ew, heat = new Float32Array(EW * EH), hits = new Uint16Array(EW * EH), low = T => [T[0], T[1], T[2] / cell, T[3] / cell];
  const warm2 = (A, B, R, Q) => { const { w, h, g } = A, o = B.g; R = low(R); Q = low(Q); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const px = R[0] * x - R[1] * y + R[2], py = R[1] * x + R[0] * y + R[3], i = Math.floor(px), j = Math.floor(py); if (i < 0 || j < 0 || i >= w - 1 || j >= h - 1) continue; const u = px - i, v = py - j, c = j * w + i, d = Math.abs(g[y * w + x] - (o[c] * (1 - u) + o[c + 1] * u) * (1 - v) - (o[c + w] * (1 - u) + o[c + w + 1] * u) * v) - 5, X = Math.round(Q[0] * x - Q[1] * y + Q[2] + ew / 2), Y = Math.round(Q[1] * x + Q[0] * y + Q[3] + eh / 2); if (X < 0 || Y < 0 || X >= EW || Y >= EH) continue; hits[Y * EW + X]++; if (d > 0) heat[Y * EW + X] += Math.min(50, d); } };
  const T = [], G = [], D = [], seen = [], move = [], look = []; let made = await newPose(h.log, h.stopped, { numPoses: 3 }), was = null, key = null, moved = 0, lost = 0;
  try {
    for (let k = 0; k < n; k++) {
      check(h); await shown(); const t = t0 + (k + 0.5) / RATE, a0 = performance.now(); await seekTo(v, t); const b = await grab(v), a1 = performance.now(); move.push(a1 - a0); T.push(t);
      g.drawImage(b, 0, 0, lw, lh); const P = pyramid(g.getImageData(0, 0, lw, lh).data, lw, lh); D.push(was ? diff(P[3].g, was[3].g) : 0); const last = was; was = P;
      // 기준이 되는 장에 맞춘다. 많이 옮겨 갔거나 잘 안 맞기 시작하면 기준을 새로 잡는다
      if (!key) { key = { P, k, G: ID, T: ID }; G.push(ID); } else {
        const still = key.n > 6 && k % 4, r = still ? null : register(P, key.P, corners(P, null, 24).slice(0, 90), key.T);
        if (still) G.push(G[k - 1]); else if (r) { const q = mul(key.G, up(r.T)), s = shift(r.T, lw, lh); G.push(q); key.T = r.T; key.n = s < 0.6 && key.k === 0 ? (key.n || 0) + 1 : 0; if (s >= 0.6) moved = Math.max(moved, s); if (r.share < 0.5 || s > 0.22 * lw) key = { P, k, G: q, T: ID, n: -1e9 }; } else { lost++; G.push(G[k - 1]); if (++key.miss > 1 || key.k !== 0) key = { P, k, G: G[k], T: ID, n: -1e9 }; else key.miss = 1; }
      }
      if (last) warm2(P[1], last[1], mul(inv(G[k - 1]), G[k]), G[k]);
      if (k % 2 === 0) { const a2 = performance.now(); pg.drawImage(b, 0, 0, PW, PH); const list = each(made.pose.detectForVideo(lift(pg, PW, PH), Math.round((k + 1) * 1000 / RATE))); look.push(performance.now() - a2); seen.push({ k, list: list.map(o => person(o, [0, 0, vw, vh])).filter(Boolean) }); if (h.onFrame) h.onFrame(b, list.map(o => o.p)); }
      free(b); if (h.say) h.say(0.8 * k / n); if (k === 11 && med(move) > 1400) throw Object.assign(new Error('seek'), { slow: true });
    }
  } finally { try { made.pose.close(); } catch (e) { /* 이미 닫힘 */ } }
  // 장면이 바뀌는 곳에서 나눈다
  const m = Math.round(RATE * 1.5), jump = []; for (let i = 1; i < n; i++) { const near = [...D.slice(Math.max(1, i - m), i), ...D.slice(i + 1, i + m + 1)]; if (D[i] > 18 && D[i] > 3.5 * (pct(near, 0.85) + 0.5)) jump.push(i); }
  const edge = [0, ...jump, n], shots = edge.slice(0, -1).map((a, i) => ({ k0: a, k1: edge[i + 1] - 1, a: a ? T[a] - 0.02 : t0, b: edge[i + 1] < n ? T[edge[i + 1] - 1] : t1 })).filter(s => s.b - s.a > 2);
  // 지도의 합(적분 그림). glow(x0, y0, x1, y1) = 그 네모(기준 장의 px)의 평균 밝기
  const sum = new Float64Array((EW + 1) * (EH + 1)), cnt = new Float64Array((EW + 1) * (EH + 1)); for (let y = 0; y < EH; y++) { let a = 0, c = 0; for (let x = 0; x < EW; x++) { const i = y * EW + x; if (hits[i] > 0.2 * n) { a += heat[i] / hits[i]; c++; } sum[(y + 1) * (EW + 1) + x + 1] = sum[y * (EW + 1) + x + 1] + a; cnt[(y + 1) * (EW + 1) + x + 1] = cnt[y * (EW + 1) + x + 1] + c; } }
  const area = (S, a, b, c, d) => S[d * (EW + 1) + c] - S[b * (EW + 1) + c] - S[d * (EW + 1) + a] + S[b * (EW + 1) + a], grid = (x, m, o) => clamp(Math.round(x / cell + o / 2), 0, m), boxed = (x0, y0, x1, y1) => { const q = [grid(x0, EW, ew), grid(y0, EH, eh), grid(x1, EW, ew), grid(y1, EH, eh)]; return [area(sum, ...q), area(cnt, ...q)]; }, glow = (...q) => { const [a, c] = boxed(...q); return c > 4 ? a / c : 0; };
  // 가장 밝은 자리들: 그 네모가 둘레보다 얼마나 밝은가
  const spots = []; { const all = [], side = Math.min(vw, vh); for (const f of [0.2, 0.3, 0.44, 0.64]) { const d = f * side, st = d / 5; for (let y = -0.2 * vh; y < 1.2 * vh; y += st) for (let x = -0.4 * vw; x < 1.4 * vw; x += st) { const [a, c] = boxed(x - d / 2, y - d / 2, x + d / 2, y + d / 2); if (c < 0.6 * (d / cell) ** 2) continue; const [A, C] = boxed(x - d, y - d, x + d, y + d), v = (a / c - 0.9 * (A - a) / Math.max(1, C - c)) * Math.pow(f, 0.4); if (v > 0) all.push({ x, y, d, v }); } } all.sort((a, b) => b.v - a.v); for (const o of all) { if (spots.length > 3) break; if (!spots.some(q => Math.hypot(q.x - o.x, q.y - o.y) < 0.75 * Math.max(q.d, o.d))) spots.push(o); } }
  // 후보: 전체 그림에서 보인 사람들. hot = 그 사람 둘레가 가장 밝은 자리에 견줘 얼마나 밝은가
  let people = 0; const all = [], peak = spots.length ? spots[0].v : 0, hotOf = o => Math.max(0, ...spots.map(q => { const y = o.hip[1] - 0.75 * q.d; return q.v / peak * clamp(1.7 - Math.hypot(o.hip[0] - q.x, (y - q.y) * 0.8) / (0.7 * q.d), 0, 1); }));
  for (const S of shots) { const list = seen.filter(o => o.k >= S.k0 && o.k <= S.k1); for (const t of tracksOf(list, G)) { worth(t, list.length, vh); people = Math.max(people, t.at.length); if (t.at.length > 1 && t.move > 0.3) { t.hot = hotOf(t); all.push({ t, S, v: t.score * (0.25 + 0.75 * t.hot) * Math.sqrt(Math.min(1, (S.b - S.a) / 8)) }); } } }
  all.sort((a, b) => b.v - a.v); let best = all[0] || null;
  if (h.log) { h.log('spots', spots.map(q => [q.x, q.y, q.d, 10 * q.v].map(Math.round))); for (const o of all.slice(0, 5)) h.log('person', { n: o.t.at.length, move: +o.t.move.toFixed(2), share: +o.t.share.toFixed(2), T: Math.round(o.t.T), hot: +o.t.hot.toFixed(2), score: +o.t.score.toFixed(2), v: +o.v.toFixed(2), at: o.t.hip.map(Math.round) }); }
  // 자주 보였고, 가장 많이 움직인 자리에 있던 사람이면 그대로 쓴다. 아니면(멀리 있는 사람 · 많은 사람) 가장 많이 움직인 자리들에서 시작해 따라가 본다
  let at = best ? best.t.at.map(q => ({ ...q, t: T[q.k] })) : [], S = best && best.S, near = false;
  if (shots.length && !(best && best.t.share > 0.75 && best.t.score > 0.4 && best.t.hot > 0.45)) {
    const S1 = S || shots.reduce((a, s) => (s.b - s.a > a.b - a.a ? s : a)), ks = []; for (let k = S1.k0; k <= S1.k1; k += 2) ks.push(k);
    const guess = spots.slice(0, 3).flatMap(q => [1, 0.66].map(z => ({ hip: [q.x, q.y + 0.74 * z * q.d], T: 0.71 * z * q.d, w: q.v / peak * (z < 1 ? 0.97 : 1) }))); for (const o of all.slice(0, 2)) if (o.S === S1 && o.t.share > 0.2 && !guess.some(q => dist(q.hip, o.t.hip) < 0.6 * q.T && Math.abs(Math.log(q.T / o.t.T)) < 0.3)) guess.push({ hip: o.t.hip, T: med(o.t.at.map(q => q.T)), w: Math.max(0.3, o.t.hot) }); guess.sort((a, b) => b.w - a.w);
    const few = Math.min(ks.length, 20), i0 = Math.max(0, Math.round((ks.length - few) * 0.4)), test = ks.slice(i0, i0 + few), tried = [], pose = await crowdPose(h);
    try { for (const [i, q] of guess.entries()) { const r = await chase(v, T, G, test, q, h, u => { if (h.say) h.say(0.8 + 0.1 * (i + u) / guess.length); }, pose, true), t = worth({ hip: r.hip, T: r.T, at: r.at }, test.length, vh), val = r.at.length > 4 ? Math.min(1, t.share / 0.7) * clamp(t.move / 0.9, 0, 1.4) * (0.35 + 0.65 * q.w) : 0; tried.push({ r, t, val, q }); if (h.log) h.log('try', { hip: q.hip.map(Math.round), T: Math.round(q.T), w: +q.w.toFixed(2), n: r.at.length, of: test.length, move: +(t.move || 0).toFixed(2), val: +val.toFixed(2) }); if (val > 0.7) break; } } finally { shut(pose); }
    const top = tried.sort((a, b) => b.val - a.val)[0], had = best ? Math.min(1, best.t.share / 0.7) * clamp(best.t.move / 0.9, 0, 1.4) * (0.35 + 0.65 * best.t.hot) : 0;
    if (top && top.val > 0.12 && top.val > 0.8 * had) { const r = test.length === ks.length ? top.r : await chase(v, T, G, ks, { hip: top.r.hip, T: top.r.T }, h, u => { if (h.say) h.say(0.9 + 0.1 * u); }); if (h.log) h.log('again', { n: r.at.length, of: ks.length }); if (r.at.length >= Math.min(8, 0.25 * ks.length)) { at = r.at; S = S1; near = true; } }
  }
  const ms = med(move) + med(look) + (moved > 0 ? 25 : 0); if (h.log) h.log('find', { n, moved: +moved.toFixed(1), lost, shots: shots.map(s => [+s.a.toFixed(1), +s.b.toFixed(1)]), people, near, seen: at.length, ms: Math.round(ms) });
  if (!at.length) return { shots, G, T, who: null, people, moved, ms };
  const who = { S, T: med(at.map(q => q.T)), moved: moved > 0 };
  who.at = at; who.seen = at.length / Math.max(1, Math.ceil((S.k1 - S.k0 + 1) / 2)); who.val = Math.min(1, who.seen / 0.7) * clamp(worth({ hip: at[0].hip, T: who.T, at }, at.length, vh).move / 0.9, 0, 1.4);   // 얼마나 자주 보였고 손을 얼마나 크게 썼나
  // 같은 화면에 겹쳐 보일 만한 다른 사람이 있었나
  const home = [med(at.map(q => q.hip[0])), med(at.map(q => q.hip[1]))]; who.near = near; who.crowd = near || seen.some(o => o.k >= S.k0 && o.k <= S.k1 && o.list.some(q => { const d = dist(put(G[o.k], ...q.hip), home); return d < 3.2 * who.T && d > 0.6 * who.T; }));
  who.place = s => { const near = at.filter(q => Math.abs(q.t - s) < 1.6), L = near.length > 1 ? near : at; return { hip: [med(L.map(q => q.hip[0])), med(L.map(q => q.hip[1]))], T: med(L.map(q => q.T)) }; };
  return { shots, G, T, who, people, moved, ms };
}
// 긴 영상은 30초 안팎으로 나눠 찾는다: 오래 볼수록 카메라가 많이 옮겨 가 사람의 자리가 흐려진다. 가운데부터 보고, 크게 움직이는 사람이 또렷하면 거기서 멈춘다
export async function hunt(v, t0, t1, h = {}) {
  const m = t1 - t0 > 45 ? Math.ceil((t1 - t0) / 32) : 1, d = (t1 - t0) / m, order = Array.from({ length: m }, (_, i) => i).sort((a, b) => Math.abs(a - (m - 1) / 2) - Math.abs(b - (m - 1) / 2) || a - b); let best = null;
  for (const [j, i] of order.entries()) { const F = await find(v, t0 + i * d, t0 + (i + 1) * d, { ...h, say: u => h.say && h.say((j + u) / m) }); if (!best || (F.who ? F.who.val : 0) > (best.who ? best.who.val : 0)) best = F; if (h.log && m > 1) h.log('part', i + 1, m, F.who ? +F.who.val.toFixed(2) : 0); if (best.who && best.who.val > 0.7) break; }
  return best;
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
const shift = (T, w, h) => Math.max(...[[0, 0], [w, 0], [0, h], [w, h]].map(p => dist(put(T, ...p), p)));

// 휴대폰을 세워 두고 찍었나: 여섯 곳에서 0.8초 떨어진 두 장을 서로 맞춰 본다. 어긋난 만큼의 가운데 값(가로 320 그림의 px)
export async function sway(v, a, b, h = {}) {
  const vw = v.videoWidth, vh = v.videoHeight, lw = vw >= vh ? LONG : Math.round(LONG * vw / vh), lh = vw >= vh ? Math.round(LONG * vh / vw) : LONG, g = canvas(lw, lh).getContext('2d', { willReadFrequently: true }), L = [], gap = Math.min(0.8, (b - a) / 3);
  const look = async t => { check(h); await shown(); await seekTo(v, t); g.drawImage(v, 0, 0, lw, lh); return pyramid(g.getImageData(0, 0, lw, lh).data, lw, lh); };
  for (let i = 0; i < 6; i++) { const t = a + (b - a - gap) * (i + 0.5) / 6, A = await look(t), r = register(A, await look(t + gap), corners(A)); if (r) L.push(shift(r.T, lw, lh)); }
  if (h.log) h.log('sway', L.map(q => +q.toFixed(2))); return L.length > 2 ? med(L) : 0;   // 맞춰 볼 무늬가 없는 배경이면 알 수 없다: 세워 둔 것으로 보고 읽어 본다
}

// ② 토막 고르기: 손 · 팔꿈치 · 골반 · 무릎이 가장 많이 움직인 max초. 양 끝의 준비와 마무리는 덜어낸다
export function span(who, max) {
  const A = who.at, act = A.slice(1).map((q, i) => { const p = A[i], dt = q.t - p.t; if (dt > 1.3) return { t: (p.t + q.t) / 2, v: 0 }; let s = 0; for (const j of [...JOINTS, 23, 24, 25, 26]) s += Math.min(1.2, dist(q.J[j], p.J[j]) / q.T) * (j > 16 ? 0.7 : 1); return { t: (p.t + q.t) / 2, v: s / Math.max(0.2, dt) }; });
  let a = Math.max(who.S.a, A[0].t - 0.3), b = Math.min(who.S.b, A[A.length - 1].t + 0.3); if (act.length < 3) return [a, Math.min(b, a + max)];
  const soft = act.map((q, i) => med(act.slice(Math.max(0, i - 2), i + 3).map(o => o.v))), low = 0.3 * pct(soft, 0.75); let i0 = 0, i1 = act.length - 1; while (i0 < i1 && soft[i0] < low) i0++; while (i1 > i0 && soft[i1] < low) i1--;
  if (act[i1].t - act[i0].t > 3) { a = Math.max(a, act[i0].t - 0.7); b = Math.min(b, act[i1].t + 0.7); }
  if (b - a > max) { let top = -1, at = a; for (let s = a; s <= b - max + 1e-6; s += 0.4) { const z = act.reduce((c, q) => c + (q.t >= s && q.t <= s + max ? q.v : 0), 0); if (z > top + 1e-6) { top = z; at = s; } } a = at; b = at + max; }
  return [a, b];
}

// 카메라가 움직인 영상: 고르게 고른 n장을 가운데 장에 맞춰 두고, 나머지 장은 가까운 표본에 맞춘다
async function stand(v, n, at, h, save, fixed) {
  const vw = v.videoWidth, vh = v.videoHeight, lw = vw >= vh ? LONG : Math.round(LONG * vw / vh), lh = vw >= vh ? Math.round(LONG * vh / vw) : LONG, k = vw / lw, g = canvas(lw, lh).getContext('2d', { willReadFrequently: true });
  const look = src => { g.drawImage(src, 0, 0, lw, lh); return pyramid(g.getImageData(0, 0, lw, lh).data, lw, lh); }, up = T => [T[0], T[1], T[2] * k, T[3] * k], down = T => [T[0], T[1], T[2] / k, T[3] / k], P = [], keep = [], Q = [], m = n >> 1, T = new Array(n).fill(null);
  for (let i = 0; i < n; i++) { check(h); await shown(); await seekTo(v, at(i)); if (!fixed) P.push(look(v)); keep.push(save ? save(v, i) : null); if (h.say) h.say(0.1 * i / n); }
  if (fixed) return { moved: false, T: keep.map(() => ID), keep, held: 0 };
  T[m] = ID; let lost = 0; Q[m] = corners(P[m]);
  for (const d of [1, -1]) for (let i = m + d; i >= 0 && i < n; i += d) { Q[i] = corners(P[i]); const r = register(P[i], P[i - d], Q[i]); if (!r) lost++; T[i] = r ? mul(T[i - d], r.T) : T[i - d]; const e = register(P[i], P[m], Q[i], T[i]); if (e && e.n > 20) T[i] = e.T; if (i % 5 === 0) { check(h); await rest(); } }
  const far = Math.max(...T.map(t => shift(t, lw, lh))), moved = lost < 0.4 * n && far > 0.6, out = { moved, far, lost, held: 0, T: moved ? T.map(up) : T.map(() => ID), keep };
  out.find = (src, pos, was) => { const i = clamp(Math.floor(pos), 0, n - 1), W = was ? down(was) : T[i], r = register(P[i], look(src), Q[i], mul(inv(W), T[i])); if (!r) { out.held++; return was || out.T[i]; } return up(mul(T[i], inv(r.T))); };
  return out;
}

const GAM = Float32Array.from({ length: 256 }, (_, i) => 255 * Math.pow(i / 255, 0.55));
// 3×3 평균
function blur(s, w, h, o) { for (let y = 0; y < h; y++) { const a = Math.max(0, y - 1) * w, b = y * w, c = Math.min(h - 1, y + 1) * w; for (let x = 0; x < w; x++) { const l = Math.max(0, x - 1), r = Math.min(w - 1, x + 1); o[b + x] = (s[a + l] + s[a + x] + s[a + r] + s[b + l] + s[b + x] + s[b + r] + s[c + l] + s[c + x] + s[c + r]) / 9; } } return o; }
const LIMB = [[11, 13, 0.20], [13, 15, 0.16], [12, 14, 0.20], [14, 16, 0.16], [23, 25, 0.30], [25, 27, 0.22], [24, 26, 0.30], [26, 28, 0.22]];

// ③ 재기: a~b초에서 그 사람의 관절(그리고 h.tool이면 도구 끝)을 장마다 찾는다. h: { fps, tool, view, say, log, onFrame(그림, p, 가상 카메라, 장) }
// 돌려주는 모양은 read.js의 track()과 같다. cam = 잘라 본 자리(없으면 원본 그대로)
export async function trace(v, F0, a, b, h = {}) {
  const { who, G, T: Ts } = F0, TL = (h.tool && h.tool.L) || 2.6, TR = (h.tool && h.tool.R) || 0.21, F = h.fps || 30, vw = v.videoWidth, vh = v.videoHeight, n = Math.floor((b - a) * F + 1e-6), tm = [performance.now()], say = u => { if (h.say) h.say(u); };
  const NS = who.moved ? clamp(Math.round((b - a) / 0.4), 21, 75) | 1 : 31, at = i => a + (b - a) * (i + 0.5) / NS, tc = at(NS >> 1), kc = Ts.reduce((m, t, i) => (Math.abs(t - tc) < Math.abs(Ts[m] - tc) ? i : m), 0);
  // 기준 장(가운데)에서 그 사람의 자리와 크기 → 잘라 볼 네모. 사람이 크게 찍혔으면 전체를 본다
  const o0 = who.place(tc), I0 = inv(G[kc]), hip0 = put(I0, ...o0.hip), T0 = o0.T * Math.hypot(I0[0], I0[1]), roam = at0 => put(I0, ...who.place(at0).hip);
  const spots = Array.from({ length: 9 }, (_, i) => roam(a + (b - a) * (i + 0.5) / 9)), box9 = (l, r, u, d) => { const x0 = Math.min(...spots.map(p => p[0])) - l * T0, x1 = Math.max(...spots.map(p => p[0])) + r * T0, y0 = Math.min(...spots.map(p => p[1])) - u * T0, y1 = Math.max(...spots.map(p => p[1])) + d * T0, w = Math.min(vw, x1 - x0), hh = Math.min(vh, y1 - y0); return [clamp((x0 + x1 - w) / 2, 0, vw - w), clamp(y0, 0, vh - hh), w, hh].map(Math.round); };
  let box = h.tool ? box9(3.1, 3.1, 3.7, 2.4) : box9(2.7, 2.7, 3.1, 2.4); if (box[2] * box[3] > 0.72 * vw * vh) box = [0, 0, vw, vh];
  const cam = new Cam(vw, vh, box, { t0: a, fps: F }), asp = cam.asp, z = Math.min(44 / T0, 360 / cam.w, 400 / cam.h), w = Math.max(60, Math.round(cam.w * z)), H = Math.max(60, Math.round(cam.h * z)), N = w * H, sx = w / cam.w;
  const g = canvas(w, H).getContext('2d', { willReadFrequently: true }), bg2 = canvas(w, H).getContext('2d', { willReadFrequently: true });
  // 작은 그림(몸통 = 44px까지, 가로세로 비율은 그대로): 감마로 편 색 세 판과 그림이 닿은 자리
  const small = (src, T) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, H); g.imageSmoothingQuality = 'high'; const [x0, y0] = cam.box; g.setTransform(sx * T[0], sx * T[1], -sx * T[1], sx * T[0], sx * (T[2] - x0), sx * (T[3] - y0)); g.drawImage(src, 0, 0, vw, vh); const d = g.getImageData(0, 0, w, H).data, c = [0, 1, 2].map(() => new Float32Array(N)), ok = new Uint8Array(N), q = new Uint16Array(N); for (let i = 0; i < N; i++) { c[0][i] = GAM[d[i * 4]]; c[1][i] = GAM[d[i * 4 + 1]]; c[2][i] = GAM[d[i * 4 + 2]]; ok[i] = d[i * 4 + 3] > 250 ? 1 : 0; q[i] = (Math.min(31, Math.round(c[0][i] / 8.2)) << 11) | (Math.min(63, Math.round(c[1][i] / 4.05)) << 5) | Math.min(31, Math.round(c[2][i] / 8.2)); } return { c: c.map(p => blur(p, w, H, new Float32Array(N))), ok, q }; };
  const few = Math.min(31, NS), pick = new Set(Array.from({ length: few }, (_, i) => Math.round(i * (NS - 1) / (few - 1))));   // 배경을 만들 표본. 이 장들만 그림째 들고 있는다: 휴대폰은 큰 그림을 많이 들고 있지 못한다
  const st = !who.moved && !h.tool ? { moved: false, held: 0 } : await stand(v, NS, at, { ...h, say: u => say(u) }, h.tool ? (src, i) => { if (!pick.has(i)) return null; const zz = Math.min(1, 1.5 * sx, Math.sqrt(1.05e6 / (vw * vh))), c = canvas(vw * zz, vh * zz), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, c.width, c.height); return c; } : null, !who.moved);
  if (st.moved) cam.T = new Array(n).fill(null);
  // 배경: 표본의 가운데 값(그림이 닿은 자리만)
  let bg = null; if (h.tool) { const L = []; for (const i of pick) { L.push(small(st.keep[i], st.T[i])); if (L.length % 6 === 0) await rest(); } for (const c of st.keep) if (c) c.width = c.height = 1; bg = [0, 1, 2].map(j => { const o = new Float32Array(N), q = []; for (let i = 0; i < N; i++) { q.length = 0; for (const s of L) if (s.ok[i]) q.push(s.c[j][i]); if (q.length < 0.25 * L.length) { o[i] = NaN; continue; } q.sort((x, y) => x - y); o[i] = q[q.length >> 1]; } return o; }); }
  tm.push(performance.now());

  // ── 관절: 사람 둘레만 잘라 보여 준다. 다른 사람이 잡히면 버리고, 자꾸 그러면 추정기를 비운다 ──
  const raw = new Array(n).fill(null), wld = new Array(n).fill(null), mv = [], hue565 = [], ring = [], PH = 640, tones = [], tiny = canvas(18, 22).getContext('2d', { willReadFrequently: true }); let pb0, px, pg, pc, made = null, clock = 0, wrong = 0, last = null, blank = 0, snug = false, fresh = true;
  // 잘라 볼 네모는 그 사람을 따라간다: 많이 벗어났거나 놓쳤을 때만 옮긴다. 옮긴 첫 장은 두 번 보여 줘야 자리가 바로 잡힌다
  const SIDE = [2.2, 3.05, 2.35], TIGHT = [1.7, 2.8, 1.2], cut = (hip, [l, u, d]) => [hip[0] - l * T0, hip[1] - u * T0, 2 * l * T0, (u + d) * T0], aim = hip => { pb0 = cut(hip, snug ? TIGHT : SIDE); pc = new Cam(vw, vh, pb0); fresh = true; };
  const lens = async narrow => { if (made) made.pose.close(); snug = narrow; aim(roam(a)); px = canvas(PH * pb0[2] / pb0[3], PH); pg = px.getContext('2d', { willReadFrequently: true }); made = await newPose(h.log, h.stopped, ONE(who.near || who.crowd ? 0.15 : 0.4)); clock = wrong = 0; last = null; };
  const tick = () => Math.round(++clock * 1000 / F), clear = () => { pg.fillStyle = '#000'; pg.fillRect(0, 0, px.width, px.height); for (let i = 0; i < 2; i++) made.pose.detectForVideo(px, tick()); wrong = 0; blank++; fresh = true; };
  // 옷 색: 앞을 가로질러 가는 다른 사람에게 옮겨붙지 않게, 몸통 한가운데의 색이 방금까지 따라온 사람과 뚜렷이 다르면 그 사람이 아니다
  const chip = canvas(5, 7).getContext('2d', { willReadFrequently: true }), coat = [], tint = p => { const X = i => [p[i][0] * px.width, p[i][1] * px.height], s = M(X(11), X(12)), q = M(X(23), X(24)), t = dist(s, q), c = M(s, q); chip.drawImage(px, c[0] - 0.22 * t, c[1] - 0.36 * t, 0.44 * t, 0.72 * t, 0, 0, 5, 7); const d = chip.getImageData(0, 0, 5, 7).data, o = [0, 0, 0]; for (let i = 0; i < 35; i++) for (let j = 0; j < 3; j++) o[j] += d[4 * i + j] / 35; return o; };
  let strange = 0, twice = 0; const same = (c, far = coat.slice(-45)) => { if (far.length < 12 || strange > F) return true; const m = [0, 1, 2].map(j => med(far.map(q => q[j]))), gap = q => Math.hypot(...q.map((x, j) => x - m[j])); return gap(c) < Math.max(52, 4 * med(far.map(gap))); };
  const cost = [0, 0, 0, 0]; let mark = 0; const took = i => { const t = performance.now(); if (i >= 0) cost[i] += t - mark; mark = t; };   // 한 장에 드는 시간: 장면 옮기기 · 흔들림 · 관절 · 방망이
  const toCam = (p, b) => p.map(q => [(b[0] + q[0] * b[2] - box[0]) / box[2], (b[1] + q[1] * b[3] - box[1]) / box[3], q[2]]);
  const flush = k => {   // 앞뒤 2장 · 4장과 모두 다른 곳 = 지금 막 지나가는 것
    const at2 = i => ring[clamp(i, 0, n - 1) % 16], c = at2(k), o = new Float32Array(N), t = new Float32Array(N), pair = d => [k - d >= 0 ? k - d : Math.min(n - 1, k + 2 * d), k + d < n ? k + d : Math.max(0, k - 2 * d)].map(at2), two = [pair(2), pair(4)];
    for (let i = 0; i < N; i++) { if (!c.ok[i]) continue; let far = 0; for (let j = 0; j < 3; j++) { const e = bg[j][i]; far = Math.max(far, Number.isNaN(e) ? 0 : Math.abs(c.c[j][i] - e)); } if (far <= 16) continue; let m = 0; for (const [p, q] of two) { if (!p.ok[i] || !q.ok[i]) continue; for (let j = 0; j < 3; j++) { const x = c.c[j][i]; m = Math.max(m, Math.min(Math.abs(x - p.c[j][i]), Math.abs(x - q.c[j][i]))); } } t[i] = clamp((m - 14) / 26, 0, 1); o[i] = 1; }
    const s = blur(t, w, H, new Float32Array(N)); let cnt = 0; for (let i = 0; i < N; i++) if (o[i]) cnt++; else s[i] = 0; mv[k] = pack(s); const m = new Uint8Array((N + 7) >> 3), q = new Uint16Array(cnt); for (let i = 0, j = 0; i < N; i++) if (o[i]) { m[i >> 3] |= 1 << (i & 7); q[j++] = c.q[i]; } hue565[k] = { m, q };   // 색은 배경과 다른 곳만 기억한다(휴대폰 메모리)
  };
  try {
    await lens(false);
    for (let k = 0; k < n; k++) {
      if (who.near && !snug && k === Math.round(0.8 * F) && raw.slice(0, k).filter(Boolean).length < 0.7 * k) { await lens(true); raw.fill(null); wld.fill(null); k = 0; }   // 둘레의 다른 사람이 자꾸 먼저 잡힌다: 좁게 잘라 처음부터
      check(h); await shown(); took(-1); const t = a + (k + 0.5) / F; await seekTo(v, t); const bmp = await grab(v); took(0); if (cam.T && !cam.T[k]) cam.T[k] = st.find(bmp, (k + 0.5) * NS / n, cam.T[k - 1]); took(1);
      const exp = last && k - last.k < F * 0.6 ? last : { hip: roam(t), T: T0, k }, off = [exp.hip[0] - pb0[0] - pb0[2] / 2, exp.hip[1] - pb0[1] - (snug ? TIGHT : SIDE)[1] * T0]; if (Math.hypot(...off) > (exp === last && !wrong ? 0.5 : 0.25) * T0) aim(exp.hip);
      pc.draw(pg, bmp, cam.at(k), px.width, px.height); if (k % 10 === 0) { tiny.drawImage(px, 0, 0, 18, 22); const d = tiny.getImageData(0, 0, 18, 22).data, s = [0, 0, 0, 0]; for (let i = 0; i < 396; i++) { const x = i % 18, y = Math.floor(i / 18), b = x > 6 && x < 11 && y > 7 && y < 17 ? 0 : 1; s[b] += 0.3 * d[4 * i] + 0.59 * d[4 * i + 1] + 0.11 * d[4 * i + 2]; s[b + 2]++; } tones.push([s[0] / s[2], s[1] / s[3]]); }   // 몸과 둘레의 밝기
      const many = who.near || who.crowd, look = (box, two) => {
        lift(pg, px.width, px.height); if (two) made.pose.detectForVideo(px, tick()); fresh = false; const res = made.pose.detectForVideo(px, tick());
        const L = each(res).map(o => ({ o, z: person(o, box), box })).filter(q => q.z).map(q => ({ ...q, d: dist(q.z.hip, exp.hip) / T0 + 0.7 * Math.abs(Math.log(q.z.T / T0)) })).sort((x, y) => x.d - y.d), near = L.filter(q => q.d < 0.85); let hit = near[0] || null;
        if (many && hit) { for (const q of near) q.c = tint(q.o.p); hit = near.find(q => same(q.c)) || null; } return { res, L, hit };
      };
      let { res, L, hit } = look(pb0, fresh || wrong);
      // 놓치거나 다른 사람이 잡히면 그 장에서 바로, 추정기를 비우고 그 사람 둘레만 더 좁게 잘라 한 번 더 본다
      if (!hit) { clear(); if (!snug) { const q = cut(exp.hip, TIGHT), c = new Cam(vw, vh, [q[0], q[1], q[2], q[2] * px.height / px.width]); c.draw(pg, bmp, cam.at(k), px.width, px.height); ({ res, L, hit } = look(c.box, true)); if (hit) twice++; fresh = true; } }
      if (many) { if (hit) { coat.push(hit.c); strange = 0; } else if (L.some(q => q.d < 0.85)) strange++; }
      if (hit) { raw[k] = toCam(hit.o.p, hit.box); wld[k] = hit.o.w; last = { hip: hit.z.hip, T: hit.z.T, k }; wrong = 0; } else { if (h.why) h.why.push([k, each(res).length, L.length, L[0] ? +L[0].d.toFixed(2) : null, L[0] ? Math.round(L[0].z.T) : null]); wrong++; }
      took(2); if (h.tool) { ring[k % 16] = small(bmp, cam.at(k)); if (k >= 8) flush(k - 8); took(3); }
      if (h.onFrame) h.onFrame(bmp, raw[k], cam, k); free(bmp); say(0.1 + (h.tool ? 0.62 : 0.88) * k / n);
    }
    if (h.tool) for (let k = Math.max(0, n - 8); k < n; k++) flush(k);
  } finally { try { if (made) made.pose.close(); } catch (e) { /* 이미 닫힘 */ } }
  tm.push(performance.now());
  const X = (p, i) => [p[i][0] * w, p[i][1] * H], tor = p => dist(M(X(p, 11), X(p, 12)), M(X(p, 23), X(p, 24))), have = raw.filter(Boolean); if (have.length < 0.35 * n || have.length < F) { if (h.log) h.log('trace', { have: have.length, n, blank }); return null; }
  const T = med(have.map(tor)); for (let k = 0; k < n; k++) if (raw[k] && !(tor(raw[k]) > 0.5 * T && tor(raw[k]) < 1.6 * T)) raw[k] = wld[k] = null;
  const face = [med(wld.filter(Boolean).map(q => q[0][2] - (q[7][2] + q[8][2]) / 2)), med(raw.filter(Boolean).map(q => q[0][2])), med(raw.filter(Boolean).map(q => (q[2][2] + q[5][2]) / 2))];
  // 어느 쪽에서 찍었나: 어깨가 좁으면 옆. 앞뒤는 고른 대로 믿되, 거의 모든 장이 반대로 보일 때만 바꾼다(좌우 이름과 코의 앞뒤가 함께 말할 때)
  const wide2 = raw.filter(Boolean).map(p => (X(p, 11)[0] - X(p, 12)[0]) / T), ahead = wide2.filter(q => q > 0).length / wide2.length; let seen = h.view === 'front' ? 'front' : 'back'; if (med(wide2.map(Math.abs)) < 0.33) seen = 'side'; else if (seen === 'back' && !h.sure && ahead > 0.85 && face[0] < -0.02) seen = 'front'; else if (seen === 'front' && ahead < 0.15 && face[0] > 0.02) seen = 'back';
  let swapped = 0; if (seen === 'side') swapped = keepSides(raw, wld, X, T); else sidesOf(raw, X, seen === 'back' ? 1 : -1).forEach((f, k) => { if (f && raw[k]) { raw[k] = swapSides(raw[k]); if (wld[k]) wld[k] = swapSides(wld[k]); swapped++; } });
  const shade = [med(tones.map(q => q[0])), med(tones.map(q => q[1]))];
  const base = { view: seen, t0: a, t1: b, fps: F, real: F, w, h: H, asp, cam: cam.plain ? null : cam, moved: st.moved, T: T / H, L: TL * T / H, R: 0.19 * T / H, raw, wld, out: null, swapped, face, shade, dark: shade[0] < 62 };
  if (h.log) h.log('trace', { n, F, box, have: have.length, moved: st.moved, held: st.held, blank, twice, swapped, view: seen, ahead: +ahead.toFixed(2), face: face.map(q => +q.toFixed(2)), shade: shade.map(Math.round), crowd: who.crowd, snug, T0: Math.round(T0), cost: cost.map(x => Math.round(x / n)), ms: tm.slice(1).map((t, i) => Math.round(t - tm[i])) });
  if (!h.tool) { say(1); return base; }

  // ── 도구 끝: 움직임으로 한 번 → 가장 확실한 장들에서 색과 크기를 익혀 → 색으로 한 번 더 ──
  const P = raw.slice(); let i0 = P.findIndex(Boolean); for (let k = 0; k < i0; k++) P[k] = P[i0];
  for (let k = i0 + 1; k < n; k++) if (P[k]) { for (let i = i0 + 1; i < k; i++) { const u = (i - i0) / (k - i0); P[i] = P[i0].map((q, m) => [q[0] + (P[k][m][0] - q[0]) * u, q[1] + (P[k][m][1] - q[1]) * u, 0.1]); } i0 = k; }
  for (let k = i0 + 1; k < n; k++) P[k] = P[i0];
  const L = TL * T, body = [], I = new Float64Array((w + 1) * (H + 1)), J = new Float64Array((w + 1) * (H + 1)), f = new Float32Array(N), Gs = P.map(p => { const l = X(p, 15), r = X(p, 16); return [M(l, r), l, r]; });
  for (let k = 0; k < n; k++) {
    const p = P[k], ln = (s, e, wd) => { bg2.lineWidth = wd * T; bg2.beginPath(); bg2.moveTo(...s); bg2.lineTo(...e); bg2.stroke(); }, sh = [X(p, 11), X(p, 12)], hp = [X(p, 23), X(p, 24)]; bg2.fillStyle = '#000'; bg2.fillRect(0, 0, w, H); bg2.fillStyle = bg2.strokeStyle = '#fff'; bg2.lineCap = bg2.lineJoin = 'round';
    bg2.beginPath(); bg2.moveTo(...sh[0]); bg2.lineTo(...sh[1]); bg2.lineTo(...hp[1]); bg2.lineTo(...hp[0]); bg2.closePath(); bg2.fill(); ln(...sh, 0.22); ln(...hp, 0.3); ln(M(...sh), M(...hp), 0.42); bg2.beginPath(); bg2.arc(...X(p, 0), 0.24 * T, 0, 7); bg2.fill(); for (const [s, e, wd] of LIMB) ln(X(p, s), X(p, e), wd);
    const d = bg2.getImageData(0, 0, w, H).data, o = new Uint8Array(N); for (let i = 0; i < N; i++) o[i] = d[i * 4] > 100 ? 1 : 0; body.push(o); if (k % 40 === 0) { check(h); await rest(); }
  }
  const score = async (map, R, long, rim, u0, u1) => { const E = []; for (let k = 0; k < n; k++) { const e = new Float32Array(NG * S1); map(k, f); integral(f, w, H, I); integral(body[k], w, H, J); Gs[k].forEach((q, i) => emit(I, J, f, body[k], w, H, q, L, R, e, i * S1, long, rim)); E.push(e); if (k % 12 === 0) { check(h); say(u0 + (u1 - u0) * k / n); await rest(); } } return E; };
  const walk = async E => { let path = await viterbi(E, null, async () => { check(h); await rest(); }); return viterbi(E, velOf(path), async () => { check(h); await rest(); }); }, place = (s, k) => { const q = Gs[k][Math.floor(s / S1)], A = Math.floor((s % S1) / NR) * 2 * Math.PI / NA, r = radius(s % NR, L); return [q[0] + Math.cos(A) * r, q[1] + Math.sin(A) * r]; };
  const tone = new Int32Array(N), colours = k => { const { m, q } = hue565[k]; for (let i = 0, j = 0; i < N; i++) tone[i] = m[i >> 3] >> (i & 7) & 1 ? q[j++] : -1; return tone; };   // 그 장의 색. 배경과 같은 곳은 -1
  let R = TR * T; const E1 = await score((k, o) => unpack(mv[k], o), R, 0.22, 0.5, 0.72, 0.80), p1 = await walk(E1); say(0.85);
  const un = (q, o) => { o[0] = (q >> 11) * 8.2; o[1] = ((q >> 5) & 63) * 4.05; o[2] = (q & 31) * 8.2; return o; }, c3 = [0, 0, 0], sure = Array.from({ length: n }, (_, k) => k).sort((x, y) => E1[y][p1[y]] - E1[x][p1[x]]).slice(0, Math.ceil(n / 3)), cols = [];
  for (const k of sure) { const [x, y] = place(p1[k], k), r = 0.55 * R, L3 = [[], [], []]; const ci = Math.round(y) * w + Math.round(x); if (!(ci >= 0 && ci < N) || body[k][ci]) continue; unpack(mv[k], f); const z = colours(k); for (let Y = Math.max(0, Math.floor(y - r)); Y <= Math.min(H - 1, y + r); Y++) for (let Q = Math.max(0, Math.floor(x - r)); Q <= Math.min(w - 1, x + r); Q++) { if ((Q - x) ** 2 + (Y - y) ** 2 > r * r || f[Y * w + Q] < 0.3 || z[Y * w + Q] < 0) continue; un(z[Y * w + Q], c3); for (let j = 0; j < 3; j++) L3[j].push(c3[j]); } if (L3[0].length > 10) cols.push(L3.map(med)); }
  let path = p1, map = (k, o) => unpack(mv[k], o), hue = null, tight = NaN;
  if (cols.length >= 8) {
    const c0 = [0, 1, 2].map(j => med(cols.map(c => c[j]))), far = cols.map(c => Math.hypot(...c.map((q, j) => q - c0[j]))), lim = 2 * med(far) + 1e-6, near = cols.filter((c, i) => far[i] < lim), c1 = [0, 1, 2].map(j => med(near.map(c => c[j]))), m1 = (c1[0] + c1[1] + c1[2]) / 3; hue = c1; tight = med(far);
    const like = new Float32Array(N), t = new Float32Array(N);
    map = (k, o) => { const q = colours(k); for (let i = 0; i < N; i++) { if (q[i] < 0) { t[i] = 0; continue; } un(q[i], c3); const m = (c3[0] + c3[1] + c3[2]) / 3, dl = m - m1; let dc = 0; for (let j = 0; j < 3; j++) dc += (c3[j] - m - (c1[j] - m1)) ** 2; t[i] = Math.exp(-dl * dl / 1156 - dc / 400); } blur(t, w, H, like); unpack(mv[k], o); for (let i = 0; i < N; i++) o[i] = Math.max(0.9 * like[i], 0.45 * o[i]); };
    const E2 = await score(map, R, 0.18, 0.8, 0.86, 0.94); path = await walk(E2); say(0.97);
    // 크기: 찾은 자리 둘레에서 그 색이 차지한 넓이
    const size = []; for (const k of sure) { const [x, y] = place(path[k], k); if (body[k][clamp(Math.round(y), 0, H - 1) * w + clamp(Math.round(x), 0, w - 1)]) continue; map(k, f); let c = 0; for (let Y = Math.max(0, Math.floor(y - 2.2 * R)); Y <= Math.min(H - 1, y + 2.2 * R); Y++) for (let Q = Math.max(0, Math.floor(x - 2.2 * R)); Q <= Math.min(w - 1, x + 2.2 * R); Q++) if (f[Y * w + Q] > 0.45 && (Q - x) ** 2 + (Y - y) ** 2 < (2.2 * R) ** 2) c++; size.push(Math.sqrt(c / Math.PI)); } const s = med(size); if (s > 0) R = clamp(s, 0.62 * TR * T, 1.71 * TR * T);
  }
  const out = []; for (let k = 0; k < n; k++) { const s = path[k], hold = Math.floor(s / S1), q = Gs[k][hold], [x, y] = place(s, k); map(k, f); integral(f, w, H, I); const r = refine(I, w, H, x, y, R), c = r[2] > 0.25 ? r : [x, y]; out.push({ t: a + k / F, hold, grip: [q[0] / w, q[1] / H], head: [c[0] / w, c[1] / H], sc: r[2], q: r[2] }); if (k % 60 === 0) { check(h); await rest(); } }
  tm.push(performance.now()); say(1); if (h.log) h.log('tool', { hue: hue && hue.map(Math.round), spread: Math.round(tight), learned: cols.length, R: +(R / T).toFixed(2), q: +med(out.map(o => o.q)).toFixed(2), ms: Math.round(tm[3] - tm[2]) });
  return { ...base, out, R: R / H, hue };
}
// 앞 · 뒤에서 찍은 영상: 뒤(sg = 1)에서는 오른쪽 어깨 · 골반이 화면 오른쪽, 앞(−1)에서는 왼쪽에 있어야 한다. 거꾸로인 장이 참
function sidesOf(raw, X, sg) {
  let prev = false; return raw.map(p => { if (!p) return prev; const T = dist(M(X(p, 11), X(p, 12)), M(X(p, 23), X(p, 24))), dh = sg * (X(p, 23)[0] - X(p, 24)[0]), ds = sg * (X(p, 11)[0] - X(p, 12)[0]), m = 0.06 * T; if (Math.abs(dh) > m) prev = dh > 0; else if (Math.abs(ds) > m) prev = ds > 0; return prev; });
}
// 옆에서 찍은 영상: 왼쪽과 오른쪽 이름이 장 사이에 뒤바뀌면 앞 장과 이어지는 쪽으로 돌려놓는다
function keepSides(raw, wld, X, T) {
  let prev = null, c = 0; const PR = [[11, 12], [13, 14], [15, 16], [23, 24], [25, 26], [27, 28]];
  for (let k = 0; k < raw.length; k++) { const p = raw[k]; if (!p) continue; if (prev) { let s = 0, d = 0; for (const [l, r] of PR) { s += dist(X(p, l), X(prev, l)) + dist(X(p, r), X(prev, r)); d += dist(X(p, l), X(prev, r)) + dist(X(p, r), X(prev, l)); } if (d < 0.55 * s && s > 0.8 * T) { raw[k] = swapSides(p); if (wld[k]) wld[k] = swapSides(wld[k]); c++; } } prev = raw[k]; }
  return c;
}
