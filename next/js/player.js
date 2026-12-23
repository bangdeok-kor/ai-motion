// player.js — 코치 화면을 튼다. 여는 장면 → 세트를 차례로 돌리고, 멈추면 그 장에 그림과 숫자를 딱 맞추고, 시간을 옮긴다. 돌려 보기(몸을 밀어서 돌리기)도 여기서 돈다.
// 시각은 모두 코치 화면의 시각 T(초)다. 영상 시각과는 세트마다 S.src로 이어진다. 영상이 없으면(예시) 시계로 돈다.
import { seekTo } from './extract.js?v=9';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), raf = f => requestAnimationFrame(f), now = () => performance.now(), ease = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// 여는 장면. 방망이가 떨어지는 처음 0.5초는 영상을 원래 속도로 틀고(못 틀면 가장 무거운 순간에서 시작), 그 뒤는 시계로 간다.
// 몸이 도는 동안(영상이 안 보이는 동안) 영상을 끝 장으로 옮겨 두고, 늦으면 영상이 다시 보이기 전에 기다린다. 끝까지 가면 참
export async function playOpening(C, v, { from = 0, blank = false, alive, draw }) {
  const O = C.open, F = O.S.A.F, src = k => O.S.src + (k + 0.5) / F, at = async k => { if (!blank) await seekTo(v, src(k)); }, L = C.t0, two = O.k2 !== O.k1, D = O.drop, HID = 2.9, BACK = L - 1.7;   // HID 뒤에는 영상이 안 보이고, BACK에 다시 보인다
  let t = from;
  if (!blank && t < D - 0.05) {
    await at(C.where(t).k); if (!alive()) return false; draw(t);
    let ok = true; v.playbackRate = 1; try { await v.play(); } catch (e) { ok = false; } if (!alive()) return false;
    if (ok) await new Promise(res => { const s = now(), useV = typeof v.requestVideoFrameCallback === 'function', next = f => (useV ? v.requestVideoFrameCallback((_, m) => f(m.mediaTime)) : raf(() => f(v.currentTime))); let done = false; const end = () => { if (!done) { done = true; res(); } };
      const f = m => { if (done || !alive()) return end(); const q = D - (src(O.k1) - m); if (q >= D - 0.02 || v.ended) { v.pause(); return end(); } draw(clamp(q, from, D)); next(f); }, guard = () => { if (done) return; if (!alive() || now() - s > 2500) return end(); raf(guard); }; next(f); raf(guard); });
    if (!alive()) return false; v.pause(); t = D;
  }
  let ready = !two || t > HID; await at(two && t > HID ? O.k2 : t < D ? C.where(t).k : O.k1); if (!alive()) return false;
  let asked = ready, s = now();
  return new Promise(res => { const f = () => {
    if (!alive()) return res(false); const n = now(), d = Math.min(0.1, (n - s) / 1000); s = n; if (ready || t + d < BACK) t += d;
    if (!asked && t > HID) { asked = true; at(O.k2).then(() => { ready = true; }); }
    if (t >= L - 1e-3) return res(true); draw(t); raf(f); }; f(); });
}

// on.state('play' | 'pause' | 'wait' | 'off' | 'open' | 'turn' | 'hold') · on.time(T). turn = 돌려 보기가 흐르는 중, hold = 돌려 보기에서 순간을 멈춘 채
export function makePlayer(v, cv, on = {}) {
  const x = cv.getContext('2d', { alpha: false }), useV = typeof v.requestVideoFrameCallback === 'function';
  let C = null, T = 0, mode = 'off', slow = false, stopAt = null, run = 0, still = 0, want = null, moving = false, blank = false, back = false, tu = null, fine = 0.72, late = 0, crisp = 0, out = false;
  const say = m => { mode = m; if (on.state) on.state(m === 'card' ? 'play' : m); };
  const tell = t => { if (on.time) on.time(t); };
  const paint = () => { if (C) { C.draw(x, T, still); tell(T); } };
  const src = t => { const { S, k } = C.where(t); return S.src + (k + 0.5) / S.A.F; };
  const snap = t => { t = clamp(t, C.t0, C.dur - 1e-3); const { S, k, end } = C.where(t); return end > 0 ? t : C.timeOf(S, Math.round(k)); };
  // 입체 그림이 느리면 그림을 덜 곱게 그려서라도 움직임을 지킨다
  const tune = d => { if (d > 0.04) { if (++late > 5 && fine > 0.34) { fine *= 0.82; late = 0; } } else late = Math.max(0, late - 0.4); C.fine = fine; };

  // 예시의 몸은 멈춘 채 옮기고 나면 잠깐 뒤에 한 번 더 곱게 그린다
  const sharpen = () => { clearTimeout(crisp); if (!blank) return; const my = run; crisp = setTimeout(() => { if (C && !tu && mode === 'pause' && my === run && still === 1) { C.fine = Math.min(1, fine * 2); paint(); C.fine = fine; } }, 160); };

  // 저전력 모드의 아이폰은 누른 그 순간에 부른 재생만 허락한다. 장면을 옮긴 뒤에 틀면 늦으니, 누른 순간에 한 번 틀었다 멈춰 허락을 받아 둔다
  const prime = () => { if (!blank && C) { v.play().catch(() => {}); v.pause(); } };
  // o.stop: 여기까지 틀고 멈춘다
  async function start(t, o = {}) {
    if (!C) return;
    // 범위 안이면 그대로 쓴다. 나머지셈을 거치면 아주 조금 작아질 때가 있어(셋 중 하나꼴), 세트의 처음이 앞 세트의 끝이 되고 거기서 끝없이 돌았다
    const my = ++run; tu = null; T = t >= 0 && t < C.dur ? t : ((t % C.dur) + C.dur) % C.dur; stopAt = o.stop ?? null; still = 0; want = null; back = false;
    if (T < C.t0 - 1e-6) { if (calm()) T = C.t0; else return open(my); }
    say('play');
    const { si, end } = C.where(T);
    if (end > 0) return card(si, my);
    if (blank) return clock(si, my);
    await seekTo(v, src(T)); if (my !== run) return;
    v.playbackRate = slow ? 0.4 : 1;
    try { await v.play(); } catch (e) { if (my === run) { paint(); say('wait'); } return; }   // 기기가 저절로 트는 것을 막으면 누를 때까지 기다린다
    if (my === run) follow(si, my);
  }
  async function open(my) {
    say('open'); v.pause(); C.fine = fine; let s = now();
    if (await playOpening(C, v, { from: T, blank, alive: () => my === run && !!C, draw: t => { T = t; const n = now(); tune((n - s) / 1000); s = n; paint(); } }) && my === run) start(C.t0);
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
    const f = () => { if (my !== run) return; const t = now(); if (t - s < 400) k += (t - s) / 1000 * F * (slow ? 0.4 : 1); tune((t - s) / 1000); s = t; if (!step(si, k, my)) raf(f); }; raf(f);
  }
  function card(si, my) {
    say('card'); const s = now() - Math.max(0, T - C.sets[si].t1) * 1000;
    const f = () => { if (my !== run) return; const S = C.sets[si]; T = S.t1 + (now() - s) / 1000; if (T >= S.t2 - 1e-3) { start(C.sets[(si + 1) % C.sets.length].t0); return; } paint(); raf(f); }; f();
  }
  async function pause() {
    if (!C || mode === 'off' || mode === 'pause') return;
    const my = ++run; tu = null; v.pause(); stopAt = null; back = false; T = snap(T); say('pause'); tell(T);
    if (!blank && C.where(T).end <= 0) { await seekTo(v, src(T)); if (my !== run) return; }   // 그림과 숫자를 같은 장으로
    const s = now(), len = calm() ? 0 : 220, f = () => { if (my !== run) return; still = len ? clamp((now() - s) / len, 0.01, 1) : 1; if (blank && still >= 1) C.fine = Math.min(1, fine * 2); paint(); C.fine = fine; if (still < 1) raf(f); }; f();
  }
  // 멈춘 채 옮긴다. 숫자는 곧바로, 그림은 영상이 따라오는 대로
  async function move(t, grab = false) {   // grab = 방망이를 잡고 있다(무게가 손가락 위에 뜬다)
    if (!C) return;
    if (tu) { const q = C.turnTime(clamp(t, C.t0, C.dur - 1e-3)); if (q >= 0 && !tu.out) { T = q; tu.span = C.turnSpan(T); hold(true); } return; }   // 돌려 보는 중에는 돌린 채로 옮긴다
    if (mode !== 'pause') { v.pause(); stopAt = null; back = false; say('pause'); }
    run++; still = grab ? 2 : 1; want = snap(t); tell(want);
    if (moving) return;
    moving = true;
    while (want != null && mode === 'pause' && C) { const w = want; want = null; if (!blank) await seekTo(v, src(w)); if (mode !== 'pause' || !C) break; T = w; C.draw(x, T, still); if (want == null) tell(T); }
    moving = false; sharpen();
  }
  // 한 장 앞 · 뒤. 세트의 끝에서는 옆 세트로 넘어간다
  function nudge(d) {
    if (!C) return; if (tu) { if (!tu.hold) return hold(true); const F = C.where(T).S.A.F, [a, b] = tu.span; T = a + (Math.round((T - a) * F) + d) / F; if (T > b) T = a; if (T < a) T = b; return; }
    if (mode !== 'pause') return pause();
    const at = want ?? T, { S, si, k, end } = C.where(at), n = C.sets.length;
    if (end > 0) return move(d > 0 ? C.sets[(si + 1) % n].t0 : C.timeOf(S, S.n - 1));
    const j = Math.round(k) + d; move(j > S.n - 1 ? C.sets[(si + 1) % n].t0 : j < S.k0 ? C.timeOf(C.sets[(si + n - 1) % n], 1e9) : C.timeOf(S, j));
  }

  // ── 돌려 보기 ──────────────────────────────────────────
  // 순간이 멈춘 채 영상이 걷히고 몸이 서서 옆으로 돈 다음, 느리게 흐른다. 밀면 돌고, 누르면 그 순간에서 멈춘다
  const SIDE = [[0, 0.12], [-Math.PI / 2, 0.12], [Math.PI, 0.12], [0, 1.32]], SPEED = 0.45;
  async function turn(side = 1) {
    if (!C || !C.canTurn) return; if (tu) return go(side);
    const t = (mode === 'pause' ? C.turnTime : C.turnHeavy)(Math.max(want ?? T, C.t0)); if (t < 0) return; const my = ++run; v.pause(); stopAt = null; still = 0; want = null; back = false; T = t;
    tu = { u: 0, c: 0, yaw: 0, pitch: 0, dip: 0, hold: false, side, span: C.turnSpan(T), from: 0, ang: null, out: 0 }; say('turn');
    if (!blank) { await seekTo(v, src(T)); if (my !== run) return; }
    C.fine = fine; tu.from = now(); go(side, 1.25); let s = now(); const len = calm() ? 0.01 : 1;
    const f = () => {
      if (my !== run || !tu) return; const n = now(); if (out && !tu.out) { tu.from += n - s; if (tu.ang) tu.ang.s += n - s; s = n; return raf(f); } const d = Math.min(0.1, (n - s) / 1000), e = (n - tu.from) / 1000 / len; tune((n - s) / 1000); s = n;
      if (tu.out) {   // 영상으로 돌아간다: 돌린 것을 풀고, 제자리로 옮기고, 영상이 그 장에 와 있으면 걷는다. 다 걷힌 장까지 그리고 넘긴다(반쯤 흐린 장이 재생을 기다리며 남지 않게)
        const q = (n - tu.out) / 1000 / len; tu.c = tu.c0 * (1 - ease((q - 0.15) / 0.75)); if (q > 0.85 && tu.there) tu.u = Math.max(0, tu.u - d / 0.3 / len); if (tu.u <= 0) { const { then } = tu; tu.ang = null; C.drawTurn(x, T, { ...tu, yaw: 0, pitch: 0, c: 0, dip: 0, held: false }); tu = null; return then ? then() : start(T); }
      } else { tu.u = ease(e / 0.4); tu.c = ease((e - 0.15) / 1); }
      if (tu.ang) { const a = tu.ang, q = ease((n - a.s) / 1000 / a.len / len); tu.yaw = a.a[0] + (a.b[0] - a.a[0]) * q; tu.pitch = a.a[1] + (a.b[1] - a.a[1]) * q; if (q >= 1) tu.ang = null; }
      if (!tu.hold && !tu.out && e > 1.3) { const [a, b] = tu.span; T += d * SPEED * (slow ? 0.5 : 1); if (T >= b) T = a; tu.dip = Math.max(1 - (T - a) / 0.12, 1 - (b - T) / 0.12, 0) * (b - a > 0.6 ? 1 : 0); } else tu.dip = Math.max(0, tu.dip - d * 6);
      // 멈춰 있으면 다시 그리지 않는다. 다만 멈춘 뒤 잠깐 가만있으면 한 번 더, 더 곱게 그린다
      const key = [T, tu.yaw, tu.pitch, tu.u, tu.c, tu.dip, tu.hold].join(), same = key === tu.key && C === tu.C, sharp = same && tu.hold && !tu.sharp && n - tu.at > 160;
      if (!same || sharp) { if (!same) { tu.key = key; tu.C = C; tu.at = n; } tu.sharp = sharp; if (sharp) C.fine = Math.min(1, fine * 2); C.drawTurn(x, T, { ...tu, held: tu.hold }); C.fine = fine; tell(T); } raf(f);
    }; f();
  }
  // 정한 쪽으로 가까운 길로 돈다
  function go(side, len = 0.75) { if (!tu || tu.out) return; const [y, p] = SIDE[side], a = [tu.yaw, tu.pitch]; let dy = (y - a[0]) % (2 * Math.PI); if (dy > Math.PI + 1e-6) dy -= 2 * Math.PI; if (dy < -Math.PI - 1e-6) dy += 2 * Math.PI; tu.side = side; tu.ang = { a, b: [a[0] + dy, p], s: now(), len }; }
  const spin = (dy, dp) => { if (!tu || tu.out) return; tu.ang = null; tu.side = -1; tu.yaw += dy; tu.pitch = clamp(tu.pitch + dp, -0.1, 1.4); };
  function hold(b = !(tu && tu.hold)) { if (!tu || tu.out) return; tu.hold = b; if (b) T = C.timeOf(C.where(T).S, Math.round(C.where(T).k)); say(b ? 'hold' : 'turn'); }
  // 영상으로 돌아간다. then이 있으면 재생하는 대신 그것을 한다
  function flat(then) {
    if (!tu || tu.out) return; tu.then = then || null; tu.hold = false; if (on.state) on.state('flat'); const S = C.where(T); T = C.timeOf(S.S, Math.round(S.k)); const y = 2 * Math.PI * Math.round(tu.yaw / (2 * Math.PI)), dy = Math.abs(y - tu.yaw); tu.ang = { a: [tu.yaw, tu.pitch], b: [y, 0], s: now(), len: clamp(dy * 0.35, 0.45, 0.85) }; tu.out = now(); tu.c0 = tu.c; tu.there = blank;   // c0 = 돌아서기 시작한 자리. 다 서기 전에 돌아가도 튀지 않는다
    if (!blank) { const me = tu; seekTo(v, src(T)).then(() => { me.there = true; }); }
  }

  // 화면이 꺼지거나(hidden) 영상이 화면 밖으로 밀려나면(out) 쉬고, 다시 보이면 그 자리에서 잇는다
  const rest = () => { if (!C || tu) return; if (document.hidden || out) { if (mode === 'play' || mode === 'card' || mode === 'open') { back = true; run++; v.pause(); } } else if (back) start(T); };
  document.addEventListener('visibilitychange', rest);

  return {
    load(c, o = {}) {
      const same = C && mode !== 'off' && Math.abs(c.dur - C.dur) < 1e-6 && !o.fresh; C = c; C.fine = fine; blank = !!o.blank;
      if (cv.width !== c.W || cv.height !== c.H) { cv.width = c.W; cv.height = c.H; }
      if (!same) { mode = 'off'; still = 0; T = 0; start(0); } else if (mode === 'pause' || mode === 'wait') { paint(); sharpen(); }
    },
    see(b) { out = !b; rest(); }, start, prime, pause, move, nudge, turn, go, spin, hold, flat, get turning() { return tu; }, get T() { return want ?? T; }, get mode() { return mode === 'card' ? 'play' : mode; },
    toggle() { if (tu) hold(); else if (mode === 'open') { prime(); start(C.t0); } else if (mode === 'play' || mode === 'card') pause(); else { prime(); start(T); } },
    slow(b) { slow = b; v.playbackRate = b ? 0.4 : 1; if (mode === 'pause' || mode === 'wait') { prime(); start(T); } },
    off() { run++; C = null; tu = null; mode = 'off'; want = null; back = false; try { v.pause(); } catch (e) { /* 없음 */ } },
  };
}
