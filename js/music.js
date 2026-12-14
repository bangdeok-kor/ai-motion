// music.js — 앱이 직접 만드는 곡(스테이지 1~4). 녹음 파일 없이 Web Audio로 그 자리에서 합성한다(저작권 걱정 없음).
// 한 마디 = 4박. 반복 한 번 = 한 마디(인디언클럽은 반 마디). 마디 첫 박마다 「팅」 소리로 반복할 자리를 알린다.

export const STAGES = [
  { n: 1, bpm: 76, name: 'WARM UP', stars: 1, root: 57, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']] },     // A단조
  { n: 2, bpm: 88, name: 'STEADY', stars: 2, root: 50, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']] },      // D단조
  { n: 3, bpm: 100, name: 'DRIVE', stars: 3, root: 52, prog: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']] },      // E단조
  { n: 4, bpm: 116, name: 'STORM', stars: 4, root: 54, prog: [[0, 'm'], [-4, 'M'], [-2, 'M'], [-5, 'm']] },     // F#단조
];
export const PLAY_S = 27;   // 곡 길이(카운트 빼고) 안쪽. 분석 최대 30초 안에 들게
export const beatsPerRep = ex => (ex === 'iclub' ? 2 : 4);

export function stagePlan(n, ex, bpmOver) {
  const s = STAGES.find(x => x.n === n) || STAGES[0];
  const bpm = bpmOver || s.bpm, beat = 60 / bpm, bar = 4 * beat;
  const bars = Math.max(4, Math.floor(PLAY_S / bar));
  return { ...s, bpm, beat, bar, rep: beatsPerRep(ex) * beat, bars, countBars: 1, play: bars * bar };
}

const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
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
function env(ctx, t, a, peak, d, dest) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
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
function kick(ctx, t, v, out) {
  const g = env(ctx, t, 0.003, 0.95 * v, 0.38, out);
  const o = osc(ctx, 'sine', 150, t, 0.45, g);
  o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
}
function snare(ctx, t, v, out) {
  const n = ctx.createBufferSource(); n.buffer = noise(ctx);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.8;
  n.connect(bp); bp.connect(env(ctx, t, 0.002, 0.45 * v, 0.17, out));
  n.start(t, Math.random() * 0.5); n.stop(t + 0.25);
  osc(ctx, 'triangle', 190, t, 0.12, env(ctx, t, 0.002, 0.3 * v, 0.09, out));
}
function clap(ctx, t, v, out) {
  for (const dt of [0, 0.011, 0.023]) {
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1300; bp.Q.value = 1.2;
    n.connect(bp); bp.connect(env(ctx, t + dt, 0.001, 0.32 * v, dt === 0.023 ? 0.16 : 0.03, out));
    n.start(t + dt, Math.random() * 0.5); n.stop(t + dt + 0.2);
  }
}
function hat(ctx, t, v, open, out) {
  const n = ctx.createBufferSource(); n.buffer = noise(ctx);
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7200;
  n.connect(hp); hp.connect(env(ctx, t, 0.001, 0.16 * v, open ? 0.2 : 0.035, out));
  n.start(t, Math.random() * 0.5); n.stop(t + (open ? 0.3 : 0.08));
}
function bass(ctx, t, m, dur, v, out) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 5;
  lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + Math.min(dur, 0.35));
  lp.connect(env(ctx, t, 0.005, 0.32 * v, dur, out));
  osc(ctx, 'sawtooth', mtof(m), t, dur, lp);
  osc(ctx, 'sine', mtof(m - 12), t, dur, env(ctx, t, 0.005, 0.25 * v, dur, out));
}
function pluck(ctx, t, m, dur, v, out) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
  lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + dur);
  lp.connect(env(ctx, t, 0.003, 0.11 * v, dur, out));
  osc(ctx, 'square', mtof(m), t, dur, lp);
}
function pad(ctx, t, notes, dur, v, out) {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.05 * v, t + dur * 0.3);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  lp.connect(g); g.connect(out);
  for (const m of notes) for (const det of [-6, 6]) { const o = osc(ctx, 'sawtooth', mtof(m), t, dur, lp); o.detune.value = det; }
}
// 반복할 자리 알림: 맑은 종소리
function ting(ctx, t, v, out) {
  const g = env(ctx, t, 0.002, 0.22 * v, 0.5, out);
  osc(ctx, 'sine', 1568, t, 0.55, g);
  osc(ctx, 'sine', 2349, t, 0.3, env(ctx, t, 0.002, 0.08 * v, 0.25, out));
}
function click(ctx, t, hi, out) {
  osc(ctx, 'sine', hi ? 1760 : 1175, t, 0.08, env(ctx, t, 0.001, 0.4, 0.06, out));
}
const chord = (root, [st, q]) => { const r = root + st; return [r, r + (q === 'm' ? 3 : 4), r + 7]; };

// ctx 위에 곡을 예약한다. when = 카운트(한 마디) 시작 시각. 곡 시작 = when + 한 마디
// opts.count: 카운트 소리 · opts.tail: 곡 뒤로 이어 둘 마디(끝 화면용, 점점 작아짐) · opts.from: 이 마디부터
export function schedule(ctx, dest, plan, when, opts = {}) {
  const { count = true, tail = 0, ex = 'none' } = opts;
  const out = ctx.createGain(); out.gain.value = 0.7;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  out.connect(comp); comp.connect(dest);
  const B = plan.beat, bar = plan.bar, n = plan.n;
  if (count) for (let i = 0; i < 4; i++) click(ctx, when + i * B, i === 3, out);
  const start = when + (count ? bar : 0), total = plan.bars + tail;
  const per = beatsPerRep(ex);
  for (let k = 0; k < total; k++) {
    const t = start + k * bar, fade = k < plan.bars ? 1 : Math.max(0.05, 1 - (k - plan.bars + 1) / (tail + 1));
    const ch = chord(plan.root, plan.prog[k % plan.prog.length]);
    const v = fade;
    for (let b = 0; b < 4; b++) {
      const tb = t + b * B;
      // 북: 1단계는 반박자 느낌, 3 · 4단계는 매 박 킥
      if (n <= 1) { if (b === 0) kick(ctx, tb, v, out); if (b === 2) snare(ctx, tb, 0.8 * v, out); }
      else if (n === 2) { if (b === 0 || b === 2) kick(ctx, tb, v, out); if (b === 1 || b === 3) snare(ctx, tb, v, out); if (b === 1) kick(ctx, tb + B / 2, 0.6 * v, out); }
      else { kick(ctx, tb, v, out); if (b === 1 || b === 3) (n >= 4 ? clap : snare)(ctx, tb, v, out); }
      // 하이햇
      const sub = n <= 1 ? 1 : n <= 3 ? 2 : 4;
      for (let s = 0; s < sub; s++) {
        const th = tb + s * B / sub;
        if (n === 3 && s === 1) hat(ctx, th, 0.9 * v, true, out);
        else hat(ctx, th, (s === 0 ? 0.8 : 0.5) * v, false, out);
      }
      // 베이스
      if (n <= 1) { if (b === 0) bass(ctx, tb, ch[0] - 12, bar * 0.9, 0.8 * v, out); }
      else if (n === 2) bass(ctx, tb, ch[0] - 12, B * 0.85, 0.85 * v, out);
      else for (let s = 0; s < 2; s++) bass(ctx, tb + s * B / 2, ch[0] - 12 + (s ? 12 : 0), B * 0.42, 0.85 * v, out);
      // 위 선율: 3 · 4단계 아르페지오
      if (n >= 3) {
        const st = n >= 4 ? 4 : 2;
        for (let s = 0; s < st; s++) {
          const idx = (b * st + s) % 4, m = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[1] + 24][idx];
          pluck(ctx, tb + s * B / st, m, B / st * 0.9, v, out);
        }
      }
      // 반복할 자리 「팅」
      if (k < plan.bars && b % per === 0) ting(ctx, tb, b === 0 ? 1 : 0.6, out);
    }
    if (n <= 2) pad(ctx, t, ch.map(m => m + 12), bar, v, out);
    // 4단계: 네 마디마다 마지막 박 스네어 연타
    if (n >= 4 && k % 4 === 3 && k < plan.bars - 1) for (let s = 0; s < 4; s++) snare(ctx, t + 3 * B + s * B / 4, (0.4 + s * 0.15) * v, out);
  }
  return { start, end: start + total * bar, out };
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
