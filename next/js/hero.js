// hero.js — 첫 화면. 예시 측정값(demo/mace.json)에서 방망이만 꺼내 그 길을 따라 움직인다. 방망이 끝의 숫자가 그 순간의 무게다. 손가락으로 밀면 돌아간다.
// 사람 모양은 그리지 않는다. 왼쪽 LEFT만큼은 글과 숫자 자리로 비운다.
// 첫 화면이 다 뜬 뒤에 불러온다. 그 전까지는, 그리고 못 불러오면 끝까지, 같은 순간을 미리 그려 둔 그림(demo/hero.webp)이 자리를 지킨다.
import { unpackSet } from './pack.js?v=15';
import { gradeSet } from './grade.js?v=15';
import { feel } from './solid.js?v=15';
import { drawOrbit, lens } from './orbit.js?v=15';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, now = () => performance.now();
const BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PITCH = 0.1, FAR = 5.6, SLOW = 0.5, YAW0 = -0.12, SWAY = 0.34, LEFT = 0.35;
export const PEAK = 4.26;   // 이 스윙에서 가장 무거울 때 방망이 무게의 몇 배인가. 예시 파일을 읽기 전에 쓰는 같은 값(읽고 나면 그 값으로 바뀐다)

// box = 자리(canvas가 들어 있다) · url = 예시 파일 · calm = 움직임을 줄여 달라는 기기
export function makeHero(box, url, calm, ready = () => {}) {
  const cv = box.querySelector('canvas'), x = cv.getContext('2d'); let S = null, state = 0, run = 0, k = 0, yaw = YAW0, beat = 0, push = 0, drag = null, seen = true, ext = null, kg = 8, peak = PEAK;
  async function load() {
    if (state) return; state = 1;
    try {
      const d = await (await fetch(url)).json(), sets = d.sets.map(o => { const { A, Q } = unpackSet(o); if (!Q) return null; const G = gradeSet(A, Q), f = feel(A, Q, G.reps), L = G.reps.filter(r => r.turn && r.full && r.loadOk); for (const r of L) { r.hi = r.k; for (let i = r.a; i < Math.min(r.b, A.n); i++) if (f.guess[i] < 0.5 && f.felt[i] > f.felt[r.hi]) r.hi = i; } return L.length ? { A, Q, ...f, L, top: Math.max(...L.map(r => f.felt[r.hi])) } : null; }).filter(Boolean);
      // 가장 무거웠던 스윙이 든 세트. 예시 결과와 영상에 나오는 수와 같다
      S = sets.reduce((a, o) => (!a || o.top > a.top ? o : a), null); if (!S) throw new Error('none'); k = S.L[0].hi; peak = S.top; state = 2; ready(); size(); box.classList.add('on'); go();
    } catch (e) { state = 3; console.warn('hero', e); }
  }
  // 길과 방망이가 어느 쪽에서 봐도 자리 안에 들어오는 눈금
  function size() {
    const r = Math.min(2, devicePixelRatio || 1), w = Math.round(box.clientWidth * r), h = Math.round(box.clientHeight * r); if (!w || !h || !S) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (!ext) { ext = [9, -9, 9, -9]; const Q = S.Q, R = S.A.R * S.A.sc * 1.7; for (const o of S.L) for (let i = o.a; i < o.b && i < S.A.n; i += 2) for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) { const c = lens(Q, { u0: 0, v0: 0, px: 1 }, { yaw: YAW0 + a, pitch: PITCH, dist: FAR })(Q.ball[i]); ext[0] = Math.min(ext[0], c[0] - R); ext[1] = Math.max(ext[1], c[0] + R); ext[2] = Math.min(ext[2], c[1] - R); ext[3] = Math.max(ext[3], c[1] + R); } }
  }
  // 그림(hero.webp)과 같은 자리에 선다: 왼쪽을 비운 나머지 칸에 길이 다 들어오는 크기로 가운데
  function draw(dip = 0, only = null) {
    const w = cv.width, h = cv.height, m = w / (box.clientWidth || w), l = LEFT * w, [a, b, c, d] = ext, px = only || Math.min((w - l - 12 * m) / (b - a), (h - 6 * m) / (d - c)), view = only ? { u0: -px * a, v0: -px * c, px } : { u0: (w + l) / 2 - px * (a + b) / 2, v0: h / 2 - px * (c + d) / 2, px }, r = S.L.find(o => k < o.b) || S.L[S.L.length - 1], cam = { yaw, pitch: PITCH, dist: FAR }, Q = S.Q, A = S.A, R = A.R * A.sc, pr = lens(Q, view, cam), U = 3.4 * px;
    x.clearRect(0, 0, w, h); x.save(); x.globalAlpha = 1 - dip; x.lineCap = 'round';
    // 조금 전의 방망이들: 0.07초마다 하나씩, 멀어질수록 옅게. 부채꼴이 되어 어디서 떨어졌는지 보인다
    const H = Q.haft || Q.grip; for (let i = Math.floor(k) - 2, n = 1; i > r.a && n < 9; i -= 2, n++) { const g = pr(H[i]), p = pr(Q.ball[i]), e = 1 - n / 9, q = x.createLinearGradient(g[0], g[1], p[0], p[1]); q.addColorStop(0, 'rgba(99,205,246,0)'); q.addColorStop(1, `rgba(99,205,246,${0.34 * e})`); x.strokeStyle = q; x.lineWidth = U / 300; x.beginPath(); x.moveTo(g[0], g[1]); x.lineTo(p[0], p[1]); x.stroke(); x.strokeStyle = `rgba(99,205,246,${0.42 * e})`; x.beginPath(); x.arc(p[0], p[1], R * p[3], 0, 7); x.stroke(); }
    const o = drawOrbit(x, Q, k, { rect: [0, 0, w, h], view, cam, u: 1, bare: true, floor: 0.5, thick: U / 760, from: r.a, to: Math.min(r.b, A.n - 1), felt: S.felt, guess: S.guess, R, fade: 6 });
    { const g = o.grip; x.globalAlpha = 1 - dip; x.beginPath(); x.arc(g[0], g[1], U / 95, 0, 7); x.fillStyle = '#fff'; x.fill(); }   // 손: 흰 점 하나
    // 방망이 끝의 무게: 무거울수록 원이 커진다
    const i = clamp(Math.floor(k), 0, A.n - 2), f = lerp(S.felt[i], S.felt[i + 1], k - i); if (Number.isFinite(f)) {
      const s = Math.max(o.r, 0.036 * U) * (0.9 + 0.2 * clamp(f, 0, 5)), [X, Y] = o.ball, hot = clamp((f - 1.4) / 2.4), z = s * 1.12, n = String(Math.round(f * kg)); x.globalAlpha = 1 - dip; x.beginPath(); x.arc(X, Y, s, 0, 7); x.fillStyle = '#101722'; x.fill(); x.fillStyle = `rgba(99,205,246,${0.1 + 0.34 * hot})`; x.fill(); x.strokeStyle = '#63CDF6'; x.lineWidth = U / 190; x.stroke();
      x.textAlign = 'center'; x.fillStyle = '#fff'; if (!only) for (const [t, q, y] of [[n, z, 0.2], ['kg', z * 0.46, 0.62]]) { x.font = `700 ${Math.round(q)}px ${BC}`; x.fillText(t, X, Y + z * y); }
    } x.restore();
  }
  function go() {
    if (state !== 2 || run || !seen || document.hidden || !box.clientWidth) return; size(); if (calm) return draw();
    const my = run = Math.random(); let s = now();
    const f = () => {
      if (my !== run) return; const n = now(), d = Math.min(0.1, (n - s) / 1000); s = n; if (!drag) { beat += d; push *= Math.exp(-d * 1.1); yaw = YAW0 + SWAY * Math.sin(beat * 0.7) + push; }   // 천천히 좌우로 흔들리며 깊이를 보여 준다. 밀어 둔 만큼은 서서히 돌아온다
      const A = S.L[0].a, B = Math.min(S.L[S.L.length - 1].b, S.A.n) - 1; k += d * S.A.F * SLOW; if (k >= B) k = A;
      draw(clamp(Math.max(1 - (k - A) / 5, 1 - (B - k) / 5))); requestAnimationFrame(f);
    }; requestAnimationFrame(f);
  }
  const stop = () => { run = 0; };
  box.addEventListener('pointerdown', e => { if (state !== 2 || !e.isPrimary || e.target.closest('button')) return; drag = { x: e.clientX, yaw }; });
  box.addEventListener('pointermove', e => { if (!drag || !e.isPrimary) return; yaw = drag.yaw - (e.clientX - drag.x) / box.clientWidth * 5.2; if (calm) draw(); });
  for (const q of ['pointerup', 'pointercancel', 'pointerleave']) box.addEventListener(q, () => { if (!drag) return; drag = null; push = Math.atan2(Math.sin(yaw - YAW0), Math.cos(yaw - YAW0)) - SWAY * Math.sin(beat * 0.7); });
  addEventListener('resize', () => { if (state === 2) { size(); if (calm) draw(); } }); document.addEventListener('visibilitychange', () => (document.hidden ? stop() : go()));
  if (window.IntersectionObserver) new IntersectionObserver(L => { seen = L[L.length - 1].isIntersecting; seen ? go() : stop(); }).observe(box);
  return { load, go, stop, get state() { return state; }, get peak() { return peak; }, kg(v) { kg = v; if (state === 2 && ext) draw(); }, at(t, y) { stop(); k = t; yaw = y; size(); draw(); },
    // 첫 그림(hero.webp)을 새로 뜰 때: 길이 들어가는 자리만, 1m = px. 무게를 바꾸면 어긋나지 않게 숫자는 넣지 않는다
    shoot(px) { stop(); size(); cv.width = Math.ceil((ext[1] - ext[0]) * px); cv.height = Math.ceil((ext[3] - ext[2]) * px); k = S.L[0].hi; yaw = YAW0; draw(0, px); return cv; } };
}
