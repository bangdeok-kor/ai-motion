// player.js — 코치 화면을 튼다. 세트를 차례로 돌리고, 멈추면 그 장에 그림과 숫자를 딱 맞추고, 시간을 옮긴다.
// 시각은 모두 코치 화면의 시각 T(초)다. 영상 시각과는 세트마다 S.src로 이어진다. 영상이 없으면(예시) 시계로 돈다.
import { seekTo } from './extract.js?v=8';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), raf = f => requestAnimationFrame(f), now = () => performance.now();
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// on.state('play' | 'pause' | 'wait' | 'off') · on.time(T)
export function makePlayer(v, cv, on = {}) {
  const x = cv.getContext('2d', { alpha: false }), useV = typeof v.requestVideoFrameCallback === 'function';
  let C = null, T = 0, mode = 'off', slow = false, stopAt = null, run = 0, still = 0, want = null, moving = false, blank = false, back = false;
  const say = m => { mode = m; if (on.state) on.state(m === 'card' ? 'play' : m); };
  const tell = t => { if (on.time) on.time(t); };
  const paint = () => { if (C) { C.draw(x, T, still); tell(T); } };
  const src = t => { const { S, k } = C.where(t); return S.src + (k + 0.5) / S.A.F; };
  const snap = t => { t = clamp(t, 0, C.dur - 1e-3); const { S, k, end } = C.where(t); return end > 0 ? t : C.timeOf(S, Math.round(k)); };

  // 저전력 모드의 아이폰은 누른 그 순간에 부른 재생만 허락한다. 장면을 옮긴 뒤에 틀면 늦으니, 누른 순간에 한 번 틀었다 멈춰 허락을 받아 둔다
  const prime = () => { if (!blank && C) { v.play().catch(() => {}); v.pause(); } };
  // o.stop: 여기까지 틀고 멈춘다
  async function start(t, o = {}) {
    if (!C) return;
    const my = ++run; T = ((t % C.dur) + C.dur) % C.dur; stopAt = o.stop ?? null; still = 0; want = null; back = false; say('play');
    const { si, end } = C.where(T);
    if (end > 0) return card(si, my);
    if (blank) return clock(si, my);
    await seekTo(v, src(T)); if (my !== run) return;
    v.playbackRate = slow ? 0.4 : 1;
    try { await v.play(); } catch (e) { if (my === run) { paint(); say('wait'); } return; }   // 기기가 저절로 트는 것을 막으면 누를 때까지 기다린다
    if (my === run) follow(si, my);
  }
  // 한 장 나아간다. 참 = 이 세트가 끝났거나 멈췄다
  function step(si, k, my) {
    const S = C.sets[si]; T = S.t0 + (clamp(k, S.k0, S.n - 1) - S.k0) / S.A.F;
    if (stopAt != null && T >= stopAt - 1e-4) { T = stopAt; pause(); return true; }
    if (k >= S.n - 1.2) { v.pause(); T = S.t1; card(si, my); return true; }
    paint(); return false;
  }
  function follow(si, my) {
    const at = m => { const S = C.sets[si]; return step(si, (m - S.src) * S.A.F, my); };
    if (useV) { const f = (t, md) => { if (my === run && mode === 'play' && !at(md.mediaTime)) v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); }
    const tick = () => { if (my !== run || mode !== 'play') return; if (v.ended ? at(1e6) : !useV && at(v.currentTime)) return; raf(tick); }; raf(tick);
  }
  function clock(si, my) {
    let s = now(), k = C.where(T).k; const F = C.sets[si].A.F;
    const f = () => { if (my !== run) return; const t = now(); if (t - s < 400) k += (t - s) / 1000 * F * (slow ? 0.4 : 1); s = t; if (!step(si, k, my)) raf(f); }; raf(f);
  }
  function card(si, my) {
    say('card'); const s = now() - Math.max(0, T - C.sets[si].t1) * 1000;
    const f = () => { if (my !== run) return; const S = C.sets[si]; T = S.t1 + (now() - s) / 1000; if (T >= S.t2 - 1e-3) { start(C.sets[(si + 1) % C.sets.length].t0); return; } paint(); raf(f); }; f();
  }
  async function pause() {
    if (!C || mode === 'off' || mode === 'pause') return;
    const my = ++run; v.pause(); stopAt = null; back = false; T = snap(T); say('pause'); tell(T);
    if (!blank && C.where(T).end <= 0) { await seekTo(v, src(T)); if (my !== run) return; }   // 그림과 숫자를 같은 장으로
    const s = now(), len = calm() ? 0 : 220, f = () => { if (my !== run) return; still = len ? clamp((now() - s) / len, 0.01, 1) : 1; paint(); if (still < 1) raf(f); }; f();
  }
  // 멈춘 채 옮긴다. 숫자는 곧바로, 그림은 영상이 따라오는 대로
  async function move(t) {
    if (!C) return;
    if (mode !== 'pause') { v.pause(); stopAt = null; back = false; say('pause'); }
    run++; still = 1; want = snap(t); tell(want);
    if (moving) return;
    moving = true;
    while (want != null && mode === 'pause' && C) { const w = want; want = null; if (!blank) await seekTo(v, src(w)); if (mode !== 'pause' || !C) break; T = w; C.draw(x, T, still); if (want == null) tell(T); }
    moving = false;
  }
  // 한 장 앞 · 뒤. 세트의 끝에서는 옆 세트로 넘어간다
  function nudge(d) {
    if (!C) return; if (mode !== 'pause') return pause();
    const at = want ?? T, { S, si, k, end } = C.where(at), n = C.sets.length;
    if (end > 0) return move(d > 0 ? C.sets[(si + 1) % n].t0 : C.timeOf(S, S.n - 1));
    const j = Math.round(k) + d; move(j > S.n - 1 ? C.sets[(si + 1) % n].t0 : j < S.k0 ? C.timeOf(C.sets[(si + n - 1) % n], 1e9) : C.timeOf(S, j));
  }
  document.addEventListener('visibilitychange', () => {
    if (!C) return;
    if (document.hidden) { if (mode === 'play' || mode === 'card') { back = true; run++; v.pause(); } } else if (back) start(T);
  });

  return {
    load(c, o = {}) {
      const same = C && mode !== 'off' && Math.abs(c.dur - C.dur) < 1e-6 && !o.fresh; C = c; blank = !!o.blank;
      if (cv.width !== c.W || cv.height !== c.H) { cv.width = c.W; cv.height = c.H; }
      if (!same) { mode = 'off'; still = 0; T = 0; start(0); } else if (mode === 'pause' || mode === 'wait') paint();
    },
    start, prime, pause, move, nudge, get T() { return want ?? T; }, get mode() { return mode === 'card' ? 'play' : mode; },
    toggle() { if (mode === 'play' || mode === 'card') pause(); else { prime(); start(T); } },
    slow(b) { slow = b; v.playbackRate = b ? 0.4 : 1; if (mode === 'pause' || mode === 'wait') { prime(); start(T); } },
    off() { run++; C = null; mode = 'off'; want = null; back = false; try { v.pause(); } catch (e) { /* 없음 */ } },
  };
}
