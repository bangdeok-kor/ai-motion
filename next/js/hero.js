// hero.js — 첫 화면의 몸. 예시 측정값(demo/mace.json)으로 되살린 방덕 코치의 스윙이 천천히 돌아간다. 손가락으로 밀면 따라 돈다.
// 왼쪽 LEFT만큼은 글과 숫자 자리로 비운다. 첫 화면이 다 뜬 뒤에 불러온다. 그 전까지는, 그리고 못 불러오면 끝까지, 같은 순간을 미리 그려 둔 그림(demo/hero.webp)이 자리를 지킨다.
import { unpackSet } from './pack.js?v=9';
import { gradeSet } from './grade.js?v=9';
import { feel } from './solid.js?v=9';
import { drawOrbit, lens } from './orbit.js?v=9';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, now = () => performance.now();
const BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PITCH = 0.14, FAR = 5.6, SLOW = 0.55, TURN = 0.42, YAW0 = -0.1, LEFT = 0.37;
export const PEAK = 4.26;   // 이 스윙에서 가장 무거울 때 방망이 무게의 몇 배인가. 예시 파일을 읽기 전에 쓰는 같은 값(읽고 나면 그 값으로 바뀐다)

// box = 자리(canvas가 들어 있다) · url = 예시 파일 · calm = 움직임을 줄여 달라는 기기
export function makeHero(box, url, calm, ready = () => {}) {
  const cv = box.querySelector('canvas'), x = cv.getContext('2d'); let S = null, state = 0, run = 0, k = 0, yaw = YAW0, v = TURN, q = 0.75, late = 0, drag = null, seen = true, ext = null, kg = 8, peak = PEAK;
  async function load() {
    if (state) return; state = 1;
    try {
      const d = await (await fetch(url)).json(), sets = d.sets.map(o => { const { A, Q } = unpackSet(o); if (!Q) return null; const G = gradeSet(A, Q), f = feel(A, Q, G.reps), L = G.reps.filter(r => r.turn && r.full && r.loadOk); for (const r of L) { r.hi = r.k; for (let i = r.a; i < Math.min(r.b, A.n); i++) if (f.guess[i] < 0.5 && f.felt[i] > f.felt[r.hi]) r.hi = i; } return L.length ? { A, Q, ...f, L, top: Math.max(...L.map(r => f.felt[r.hi])) } : null; }).filter(Boolean);
      // 가장 무거웠던 스윙이 든 세트. 예시 결과와 영상에 나오는 수와 같다
      S = sets.reduce((a, o) => (!a || o.top > a.top ? o : a), null); if (!S) throw new Error('none'); k = S.L[0].hi; peak = S.top; state = 2; ready(); size(); box.classList.add('on'); go();
    } catch (e) { state = 3; console.warn('hero', e); }
  }
  // 몸과 방망이가 어느 쪽에서 봐도 자리 안에 들어오는 눈금
  function size() {
    const r = Math.min(2, devicePixelRatio || 1), w = Math.round(box.clientWidth * r), h = Math.round(box.clientHeight * r); if (!w || !h || !S) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (!ext) { ext = [9, -9, 9, -9]; const Q = S.Q, R = S.A.R * S.A.sc * 1.25; for (const o of S.L) for (let i = o.a; i < o.b && i < S.A.n; i += 2) for (let a = 0; a < 12; a++) { const f = lens(Q, { u0: 0, v0: 0, px: 1 }, { yaw: a * Math.PI / 6, pitch: PITCH, dist: FAR }); for (const [p, m] of [[Q.ball[i], R], [Q.head[i], 0.16], [[0, Q.floor, 0], 0.24]]) { const c = f(p); ext[0] = Math.min(ext[0], c[0] - m); ext[1] = Math.max(ext[1], c[0] + m); ext[2] = Math.min(ext[2], c[1] - m); ext[3] = Math.max(ext[3], c[1] + Math.min(m, 0.1)); } } }
  }
  // 그림(hero.webp)과 같은 자리에 선다: 왼쪽을 비운 나머지 칸에 몸이 다 들어오는 크기로 가운데
  function draw(dip = 0, only = null) {
    const w = cv.width, h = cv.height, m = w / (box.clientWidth || w), l = LEFT * w, [a, b, c, d] = ext, px = only || Math.min((w - l - 20 * m) / (b - a), (h - 8 * m) / (d - c)), view = only ? { u0: -px * a, v0: -px * c, px } : { u0: (w + l) / 2 - px * (a + b) / 2, v0: h / 2 - px * (c + d) / 2, px }, r = S.L.find(o => k < o.b) || S.L[S.L.length - 1];
    x.clearRect(0, 0, w, h); x.save(); x.globalAlpha = 1 - dip; const o = drawOrbit(x, S.Q, k, { rect: [0, 0, w, h], view, cam: { yaw, pitch: PITCH, dist: FAR }, u: 1, q, from: r.a, to: Math.min(r.b, S.A.n - 1), felt: S.felt, guess: S.guess, R: S.A.R * S.A.sc, fade: 6 });
    // 방망이 끝의 무게
    const i = clamp(Math.floor(k), 0, S.A.n - 2), f = lerp(S.felt[i], S.felt[i + 1], k - i); if (Number.isFinite(f)) {
      const U = 3.4 * px, R = Math.max(o.r, 0.036 * U), [X, Y] = o.ball, z = Math.max(R * 1.25, 0.062 * U), n = String(Math.round(f * kg)); x.beginPath(); x.arc(X, Y, R * (0.72 + 0.36 * clamp(f, 0, 5)), 0, 7); x.fillStyle = 'rgba(255,255,255,.12)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = U / 330; x.stroke();
      x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,12,18,.9)'; x.fillStyle = '#fff'; if (!only) for (const [t, s, y] of [[n, z, 0.2], ['kg', z * 0.5, 0.66]]) { x.font = `700 ${Math.round(s)}px ${BC}`; x.lineWidth = s * 0.17; x.strokeText(t, X, Y + z * y); x.fillText(t, X, Y + z * y); }
    } x.restore();
  }
  function go() {
    if (state !== 2 || run || !seen || document.hidden || !box.clientWidth) return; size(); if (calm) { q = 1; return draw(); }
    const my = run = Math.random(); let s = now();
    const f = () => {
      if (my !== run) return; const n = now(), dt = (n - s) / 1000, d = Math.min(0.1, dt); s = n; if (dt > 0.045) { if (++late > 6 && q > 0.36) { q *= 0.82; late = 0; } } else late = Math.max(0, late - 0.4);   // 느린 기기에서는 그림을 성기게
      const A = S.L[0].a, B = Math.min(S.L[S.L.length - 1].b, S.A.n) - 1; if (!drag) { v += (TURN * (v < 0 ? -1 : 1) - v) * Math.min(1, d * 1.6); yaw += v * d; } k += d * S.A.F * SLOW; if (k >= B) k = A;
      draw(clamp(Math.max(1 - (k - A) / 5, 1 - (B - k) / 5))); requestAnimationFrame(f);
    }; requestAnimationFrame(f);
  }
  const stop = () => { run = 0; };
  box.addEventListener('pointerdown', e => { if (state !== 2 || !e.isPrimary || e.target.closest('button')) return; drag = { x: e.clientX, y: e.clientY, t: now(), yaw }; });
  box.addEventListener('pointermove', e => { if (!drag || !e.isPrimary) return; const p = yaw; yaw = drag.yaw - (e.clientX - drag.x) / box.clientWidth * 5.2; const t = now(), d = Math.max(0.008, (t - drag.t) / 1000); drag.t = t; v = lerp(v, clamp((yaw - p) / d, -7, 7), 0.4); if (calm) draw(); });
  for (const q of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(q, () => { drag = null; });
  addEventListener('resize', () => { if (state === 2) { size(); if (calm) draw(); } }); document.addEventListener('visibilitychange', () => (document.hidden ? stop() : go()));
  if (window.IntersectionObserver) new IntersectionObserver(L => { seen = L[L.length - 1].isIntersecting; seen ? go() : stop(); }).observe(box);
  return { load, go, stop, get state() { return state; }, get peak() { return peak; }, kg(v) { kg = v; if (state === 2 && ext) draw(); }, at(t, y) { stop(); k = t; yaw = y; size(); draw(); },
    // 첫 그림(hero.webp)을 새로 뜰 때: 몸이 도는 자리만, 1m = px. 무게를 바꾸면 어긋나지 않게 숫자는 넣지 않는다
    shoot(px) { stop(); size(); cv.width = Math.ceil((ext[1] - ext[0]) * px); cv.height = Math.ceil((ext[3] - ext[2]) * px); k = S.L[0].hi; yaw = YAW0; q = 1; draw(0, px); return cv; } };
}
