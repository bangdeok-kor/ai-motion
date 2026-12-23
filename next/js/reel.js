// reel.js — 저장하는 영상의 짜임과 소리.
// 짧은 영상(15초쯤): 가장 무거운 순간 → 몸이 서서 한 바퀴 → 영상으로 돌아와 이어지는 스윙을 원래 속도로 → 방망이가 하나씩 찍히는 연속 사진.
// 소리는 스윙이 정한다: 방망이가 떨어질 때 바람, 가장 무거운 순간에 북. 녹음 파일 없이 music.js가 그 자리에서 만든다.
import { poster, over } from './strobe.js?v=10';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = u => { u = clamp(u); return u * u * (3 - 2 * u); }, W = 1080, H = 1920;

// 가장 무거운 순간 하나: 떨어지는 바람 뒤에 북
const beat = (t, v = 1) => [{ t: t - 0.5, w: 'W', v: 0.5 * v }, { t, w: 'D', v }, { t, w: 'T', v: 0.28 * v }];
// 여는 장면의 소리. 방망이가 떨어지는 바람 뒤에 가장 무거운 순간의 북, 몸이 도는 동안은 작게 걷다가, 되살린 몸이 다음 스윙의 가장 무거운 순간에 닿을 때 크게 친다
const openBeats = C => { const L = C.t0, O = C.open; if (!O) return []; const d = O.drop; return [{ t: 0, w: 'W', v: 0.8 }, { t: d, w: 'D', v: 1 }, { t: d, w: 'T', v: 0.6 }, { t: d, w: 'P', v: 0.3 }, ...(O.turn ? [{ t: 1.9, w: 'W', v: 0.6 }, ...[2.9, 3.7, 4.5, 5.3].map((t, i) => ({ t, w: i % 2 ? 'G' : 'P', v: 0.2 + 0.05 * i })), ...beat(O.hit)] : []), ...beat(L, O.turn ? 0.6 : 1)]; };

// 끝 카드: 연속 사진 없이 끝나는 영상의 마지막 1초. 화면을 어둡게 하고 이름만 남긴다
export const TAIL = 0.9;
export function nameCard(x, u) {
  u = ease(u); if (u <= 0) return; x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 0.86 * u; x.fillStyle = '#0D1118'; x.fillRect(0, 0, W, H); x.globalAlpha = u; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  x.fillStyle = '#F5F2EB'; x.font = '700 132px "Barlow Condensed"'; if ('letterSpacing' in x) x.letterSpacing = '10px'; x.fillText('AI MOTION', W / 2 + 5, 930); if ('letterSpacing' in x) x.letterSpacing = '0px'; x.fillStyle = 'rgba(245,242,235,.72)'; x.font = '600 62px "Barlow Condensed"'; x.fillText('@persianmeel', W / 2, 1015); x.restore();
}

// 짧은 영상의 시간표. 여는 장면이 영상과 다시 겹치는 장에서 끊지 않고 이어 튼다. 남은 스윙이 짧으면 한 스윙 앞에서 다시 시작한다
export function reelPlan(C, shot) {
  const O = C.open; if (!O) return null; const S = O.S, F = S.A.F, L = S.reps.filter(r => r.full), stop = a => { const e = L.map(r => Math.min(r.b, S.n) - 1).filter(b => (b - a) / F > 1.6 && (b - a) / F <= 4.6); return e.length ? e[e.length - 1] : Math.min(S.n - 2, a + Math.round(3.2 * F)); };
  let a = O.k2, b = stop(a), cut = false; if ((b - a) / F < 1.6) { const i = Math.max(0, S.reps.indexOf(O.r) - 1); a = S.reps[i].a; b = stop(a); cut = true; }
  const play = (b - a) / F, T1 = C.t0 + play, show = shot ? 0.2 + 0.075 * shot.kept.length + 0.35 + 2.3 : 0.35 + TAIL, n = shot ? shot.kept.length : 0;
  const hits = S.reps.filter(r => r.hi > a + 6 && r.hi < b).flatMap(r => beat(C.t0 + (r.hi - a) / F));
  const snaps = shot ? [{ t: T1, w: 'T', v: 0.9 }, { t: T1, w: 'P', v: 0.5 }, ...shot.kept.map((k, i) => ({ t: T1 + 0.2 + 0.075 * i, w: k === shot.r.hi ? 'D' : 'G', v: k === shot.r.hi ? 0.8 : 0.3 + 0.35 * i / n })), { t: T1 + 0.2 + 0.075 * n + 0.1, w: 'D', v: 1 }, { t: T1 + 0.2 + 0.075 * n + 0.1, w: 'Z', v: 0.8 }] : [];
  return { S, a, b, cut, T1, dur: T1 + show, show, beats: [...openBeats(C), ...hits, ...snaps] };
}
// 세트를 전부 담는 영상의 소리
export const fullBeats = C => [...openBeats(C), ...C.sets.flatMap((S, i) => [...S.reps.filter(r => r.hi >= 0).flatMap(r => beat(S.t0 + (r.hi - S.k0) / S.A.F)), { t: S.t1, w: 'Z', v: 0.5 }])];

// 연속 사진이 하나씩 찍히는 장면. draw(x, 이 장면이 시작하고 지난 초). 시각은 앞으로만 간다
export function strobeScene(shot, say, o) {
  const A = shot.S.A, { pr, R, kept, layers } = shot, done = poster(shot, say, o), n = kept.length, end = 0.2 + 0.075 * n, stage = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = stage.getContext('2d'); g.drawImage(shot.base, 0, 0); let put = 0;
  const stamp = (x, k, a) => { const { c, X, Y, op } = layers[k]; x.globalAlpha = a; x.globalCompositeOperation = op; x.drawImage(c, X, Y); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
  return {
    draw(x, t) {
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; const q = (t - 0.2) / 0.075, u = i => clamp((q - i) / 2.2);   // 하나가 찍히는 데 0.16초. 막 찍힌 것은 밝게 번쩍인다
      while (put < n && u(put) >= 1) stamp(g, kept[put++], 1); const f = ease((t - end - 0.05) / 0.35); if (f < 1) { x.drawImage(stage, 0, 0); let on = put; for (let i = put; i < n && i < q; i++) { stamp(x, kept[i], ease(u(i) * 2)); on = i + 1; } over(x, shot, say, on);
        for (let i = Math.max(0, put - 1); i < n && i < q; i++) if (u(i) < 1) { const b = pr(A.ball[kept[i]]); x.save(); x.globalAlpha = 0.7 * (1 - u(i)); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(b[0], b[1], R * (1.1 + 0.7 * u(i)), 0, 7); x.stroke(); x.restore(); } }
      if (f > 0) { x.globalAlpha = f; x.drawImage(done, 0, 0); x.globalAlpha = 1; }
      if (t < 0.22) { x.fillStyle = `rgba(255,255,255,${0.55 * (1 - ease(t / 0.22))})`; x.fillRect(0, 0, W, H); }   // 찰칵
    },
    still(x) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.drawImage(done, 0, 0); },   // 다 만든 사진 한 장
    drop() { for (const c of [stage, done]) c.width = c.height = 1; },
  };
}
