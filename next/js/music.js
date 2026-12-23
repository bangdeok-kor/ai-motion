// music.js — 앱이 직접 만드는 곡(스테이지 1~4). 녹음 파일 없이 Web Audio로 그 자리에서 합성한다(저작권 걱정 없음).
// 방망이 수련용 북 장단처럼 타악기만 쓴다: 박마다 낮은 「둠」, 사이사이 손바닥 「탁」, 반복할 자리엔 작은 종 「팅」.
// 느린 곡(45~60 BPM)에서 한 박 = 스윙 한 번. 반복 한 번 = 두 박(인디언클럽 서클은 한 박).
// 장단은 두 박(16분음표 8칸)을 한 마디로 짠다. 칸마다 [소리, 세기]. D = 둠(낮은 북), T = 탁(높은 손바닥), P = 파(가운데), G = 꾸밈(아주 작은 탁)

const D = 'D', T = 'T', P = 'P', G = 'G';
export const STAGES = [
  // 1: 박마다 둠과 탁 하나씩, 사이는 비운다. 처음 맞추기 쉬운 장단
  { n: 1, bpm: 45, name: 'WARM UP', stars: 1, bell: 1,
    pat: [[[D, 1]], [], [[G, 0.25]], [], [[T, 0.8], [D, 0.45]], [], [[G, 0.3]], []] },
  // 2: 8분음표로 탁이 걸어간다
  { n: 2, bpm: 50, name: 'STEADY', stars: 2, bell: 0.85,
    pat: [[[D, 1]], [], [[T, 0.45]], [[G, 0.2]], [[D, 0.7], [T, 0.65]], [], [[T, 0.5]], [[G, 0.3]]] },
  // 3: 16분음표가 고르게 흐르고, 셋째 칸 엇박에 힘
  { n: 3, bpm: 55, name: 'DRIVE', stars: 3, bell: 0.7, flam: true,
    pat: [[[D, 1], [T, 0.5]], [[G, 0.25]], [[P, 0.45]], [[T, 0.6], [D, 0.35]], [[D, 0.7], [T, 0.8]], [[G, 0.25]], [[T, 0.6]], [[G, 0.35]]] },
  // 4: 쉬지 않는 장단, 둠이 엇박으로 밀고 네 마디마다 굴림
  { n: 4, bpm: 60, name: 'STORM', stars: 4, bell: 0.6, flam: true, fill: true,
    pat: [[[D, 1], [T, 0.6]], [[G, 0.3]], [[T, 0.55]], [[D, 0.55], [G, 0.35]], [[T, 0.85], [D, 0.6]], [[G, 0.3]], [[P, 0.55]], [[D, 0.5], [T, 0.5]]] },
];
export const PLAY_S = 27;   // 곡 길이(카운트 빼고) 안쪽. 분석 최대 30초 안에 들게
export const beatsPerRep = () => 2;   // 「둠」 두 번이 한 회(좌우를 번갈아 하면 한쪽에 한 번씩)
export const STEP_UP = 0.05;         // 한 단 오를 때마다 5% 빨라진다
// 내 박자(own = 한 회 초)로 만든 n단 곡. 1단은 내 박자 그대로
export function drumPlan(n, own) {
  const rep = own / (1 + STEP_UP * (n - 1));
  return stagePlan(n, 'any', 120 / rep);
}

// bar = 장단 한 바퀴(두 박). 반복 자리 = 장단 첫 칸(인디언클럽은 매 박)
export function stagePlan(n, ex, bpmOver) {
  const s = STAGES.find(x => x.n === n) || STAGES[0];
  const bpm = bpmOver || s.bpm, beat = 60 / bpm, bar = 2 * beat;
  const bars = Math.max(4, Math.floor(PLAY_S / bar));
  return { ...s, bpm, beat, bar, rep: beatsPerRep(ex) * beat, bars, play: bars * bar };
}

const noiseCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = s / 0x3fffffff - 1; }
    noiseCache.set(ctx, b);
  }
  return b;
}
// 방 울림: 짧게 사라지는 잡음으로 만든 잔향
const roomCache = new WeakMap();
function room(ctx) {
  let b = roomCache.get(ctx);
  if (!b) {
    const n = Math.floor(ctx.sampleRate * 0.9);
    b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      let s = 777 + c * 31;
      for (let i = 0; i < n; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x3fffffff - 1) * Math.pow(1 - i / n, 3.2); }
    }
    roomCache.set(ctx, b);
  }
  return b;
}
function env(ctx, t, a, peak, d, dest) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  g.connect(dest);
  return g;
}
function osc(ctx, type, f, t, dur, out) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(f, t);
  o.connect(out); o.start(t); o.stop(t + dur + 0.05);
  return o;
}
function hiss(ctx, t, dur, type, freq, q, out) {
  const n = ctx.createBufferSource(); n.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  n.connect(f); f.connect(out);
  n.start(t, (t * 7.31) % 0.5); n.stop(t + dur + 0.05);
}
// 둠: 손바닥으로 북 가운데를 치는 낮은 소리(음높이가 살짝 내려가며 울림)
function doum(ctx, t, v, out) {
  const g = env(ctx, t, 0.004, 0.9 * v, 0.55, out);
  const o = osc(ctx, 'sine', 118, t, 0.6, g);
  o.frequency.exponentialRampToValueAtTime(62, t + 0.18);
  const g2 = env(ctx, t, 0.003, 0.22 * v, 0.28, out);
  const o2 = osc(ctx, 'sine', 196, t, 0.3, g2);
  o2.frequency.exponentialRampToValueAtTime(150, t + 0.2);
  // 휴대폰 스피커는 낮은 소리를 못 낸다. 두 배 · 세 배 높이의 소리를 얹어 작은 스피커에서도 「둠」이 들리게 한다
  const o3 = osc(ctx, 'triangle', 236, t, 0.3, env(ctx, t, 0.003, 0.3 * v, 0.22, out));
  o3.frequency.exponentialRampToValueAtTime(124, t + 0.18);
  const o4 = osc(ctx, 'sine', 354, t, 0.25, env(ctx, t, 0.003, 0.16 * v, 0.16, out));
  o4.frequency.exponentialRampToValueAtTime(186, t + 0.18);
  hiss(ctx, t, 0.05, 'lowpass', 900, 0.7, env(ctx, t, 0.001, 0.35 * v, 0.04, out));   // 가죽 닿는 소리
}
// 탁: 테두리 가까이를 손끝으로 치는 높고 마른 소리
function tek(ctx, t, v, out, short) {
  hiss(ctx, t, 0.1, 'bandpass', 3100, 1.4, env(ctx, t, 0.001, 0.55 * v, short ? 0.03 : 0.06, out));
  osc(ctx, 'triangle', 820, t, 0.06, env(ctx, t, 0.001, 0.3 * v, short ? 0.02 : 0.035, out));
  hiss(ctx, t, 0.04, 'highpass', 6500, 0.7, env(ctx, t, 0.001, 0.18 * v, 0.02, out));
}
// 파: 가운데와 테두리 사이, 손바닥 전체로 치는 소리
function pa(ctx, t, v, out) {
  hiss(ctx, t, 0.15, 'bandpass', 900, 1.1, env(ctx, t, 0.002, 0.5 * v, 0.1, out));
  osc(ctx, 'sine', 310, t, 0.15, env(ctx, t, 0.002, 0.35 * v, 0.1, out));
}
// 종(팅): 반복할 자리. 금속 종처럼 배음이 어긋난 맑은 소리
function zang(ctx, t, v, out) {
  for (const [r, a, d] of [[1, 0.16, 0.9], [2.76, 0.07, 0.5], [5.4, 0.04, 0.25]]) osc(ctx, 'sine', 1180 * r, t, d + 0.1, env(ctx, t, 0.002, a * v, d, out));
}
function click(ctx, t, hi, out) {
  tek(ctx, t, hi ? 1 : 0.7, out, true);
  if (hi) zang(ctx, t, 0.8, out);
}
// 바람: 방망이가 떨어지며 가르는 소리. 0.5초 뒤가 가장 세다
function wind(ctx, t, v, out) {
  const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = noise(ctx); n.loop = true; f.type = 'bandpass'; f.Q.value = 1.1;
  f.frequency.setValueAtTime(240, t); f.frequency.exponentialRampToValueAtTime(1700, t + 0.5); f.frequency.exponentialRampToValueAtTime(420, t + 0.95);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.55 * v), t + 0.48); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
  n.connect(f); f.connect(g); g.connect(out); n.start(t); n.stop(t + 1);
}
const PLAY = { D: doum, T: tek, P: pa, G: (ctx, t, v, out) => tek(ctx, t, v, out, true), Z: zang, W: wind };
// 소리가 모이는 길: 세기를 고르고 방 울림을 조금 섞는다
function mix(ctx, dests) {
  const out = ctx.createGain(); out.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 3;
  const wet = ctx.createConvolver(); wet.buffer = room(ctx);
  const wg = ctx.createGain(); wg.gain.value = 0.16;
  out.connect(comp); out.connect(wet); wet.connect(wg); wg.connect(comp); for (const d of dests) comp.connect(d);
  return { out, end: comp };
}
// 저장하는 영상의 소리. events = [{ t 초, w 소리, v 세기 }]. at(T) = 영상이 T초까지 왔다. 그 시각에 닿기 직전에 예약하니 그림이 늦어지면 소리도 함께 늦어진다
export function drummer(ctx, dests, events) {
  const m = mix(ctx, dests), E = [...events].sort((a, b) => a.t - b.t); let i = 0;
  return { at(T) { while (i < E.length && E[i].t <= T + 0.1) { const e = E[i++]; if (e.t > T - 0.1) PLAY[e.w](ctx, ctx.currentTime + Math.max(0.004, e.t - T), e.v, m.out); } }, stop() { try { m.end.disconnect(); } catch (e) { /* 이미 끊김 */ } } };
}

// 위와 같은 소리를 한 번에 버퍼로 뽑는다(한 장씩 그려 담는 영상용). 너무 크면 조금 낮춘다
export async function renderBeats(events, seconds, sr = 48000) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new OAC(2, Math.ceil(sr * seconds), sr), m = mix(ctx, [ctx.destination]);
  for (const e of events) if (e.t < seconds) PLAY[e.w](ctx, Math.max(0.004, e.t), e.v, m.out);
  const b = await ctx.startRendering(); let top = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) top = Math.max(top, Math.abs(v));
  if (top > 0.92) for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.92 / top; }
  return b;
}

// ctx 위에 곡을 예약한다. when = 카운트(네 박) 시작 시각. 곡 시작 = when + 네 박
// opts.count: 카운트 소리 · opts.tail: 곡 뒤로 이어 둘 마디(끝 화면용, 점점 작아짐)
export function schedule(ctx, dest, plan, when, opts = {}) {
  const { count = true, tail = 0, ex = 'none' } = opts;
  const { out } = mix(ctx, [dest]);
  const B = plan.beat, s16 = B / 4;
  if (count) for (let i = 0; i < 4; i++) click(ctx, when + i * B, i === 3, out);
  const start = when + (count ? 4 * B : 0), total = plan.bars + tail;
  const per = beatsPerRep();
  for (let k = 0; k < total; k++) {
    const t = start + k * plan.bar, v = k < plan.bars ? 1 : Math.max(0.05, 1 - (k - plan.bars + 1) / (tail + 1));
    // 사람 손 같은 작은 흔들림(늘 같은 값이 나오게 칸 번호로 정한다)
    const hum = i => (((k * 8 + i) * 2654435761 >>> 0) % 1000 / 1000 - 0.5);
    const fillNow = plan.fill && k % 4 === 3 && k < plan.bars - 1;
    plan.pat.forEach((hits, i) => {
      const ti = t + i * s16 + hum(i) * 0.006;
      if (fillNow && i >= 4) { tek(ctx, ti, 0.35 + 0.1 * (i - 4), out); tek(ctx, ti + s16 / 2, 0.3 + 0.1 * (i - 4), out, true); if (i === 7) doum(ctx, ti + s16 / 2, 0.6 * v, out); return; }
      for (const [w, a] of hits) {
        const vv = a * v * (1 + hum(i + 3) * 0.12);
        if (plan.flam && w === T && a >= 0.6) tek(ctx, ti - 0.022, vv * 0.45, out, true);
        PLAY[w](ctx, ti, vv, out);
      }
    });
    // 반복할 자리 「팅」(곡 안에서만)
    if (k < plan.bars) for (let b = 0; b < 2; b += per) zang(ctx, t + b * B, (b === 0 ? 1 : 0.6) * plan.bell, out);
  }
  return { start, end: start + total * plan.bar, out };
}

// 결과 영상용: 곡 시작을 0초로 둔 소리 버퍼(카운트 없음). seconds = 버퍼 길이
export async function renderMusic(plan, seconds, ex) {
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!OAC) return null;
  const sr = 44100, ctx = new OAC(2, Math.ceil(sr * seconds), sr);
  const tail = Math.max(0, Math.ceil(seconds / plan.bar) - plan.bars);
  schedule(ctx, ctx.destination, plan, 0, { count: false, tail, ex });
  return await ctx.startRendering();
}
