// draw.js — 분석 화면 · 기록 카드 · 데이터 시트 그리기. 결과는 늘 1080×1920(릴스 · 스토리 세로 화면).
// 기조: 흰 모션캡처 선 + 흰 표지 점(검은 테두리), 강조는 얼음 파랑 한 색.
import { FPS, JOINTS, leanOf, quantile } from './metrics.js';

export const OW = 1080, OH = 1920;
export const CARD_S = 3.2, SHEET_S = 3.6, COACH_S = 4.2;   // 영상 끝 기록 카드 · 데이터 시트 시간(초)
const ICE = '#7FD8FF', INK = '#0B0D10', WHITE = '#F4F7F8', MUTED = '#9AA8B1';
const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Roboto, "Segoe UI", sans-serif';
const font = (w, px) => `${w} ${Math.round(px)}px ${FONT}`;
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
const MARKS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const VIS = 0.5;
// 글자 · 숫자는 이 안에 둔다(인스타 화면의 위 · 아래 · 옆 단추에 가리지 않는 곳)
// 판정 글자 모양: 크기 · 색 · 빛(흰색 + 아이스 블루 안에서 차이를 낸다)
const JSTYLE = {
  PERFECT: { px: 120, grad: true, glow: true, dot: '#7FD8FF' },
  EXCELLENT: { px: 108, col: '#7FD8FF', glow: true, dot: '#7FD8FF' },
  GREAT: { px: 100, col: '#7FD8FF', dot: 'rgba(127,216,255,0.75)' },
  GOOD: { px: 92, col: '#F4F7F8', dot: '#F4F7F8' },
  ALMOST: { px: 84, col: '#9AA8B1', dot: '#9AA8B1' },
  BAD: { px: 80, col: '#6B7780', dot: '#4A5258' },
  READY: { px: 70, col: '#9AA8B1', dot: 'rgba(244,247,248,0.35)' },
  MISS: { px: 84, col: '#5E6A72', dot: '#353D43' },
};
const TIER_NAMES = ['PERFECT', 'EXCELLENT', 'GREAT', 'GOOD', 'ALMOST', 'BAD'];
const SAFE = { x0: 110, x1: 970, y0: 250, y1: 1560 };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = q => 1 - Math.pow(1 - clamp(q, 0, 1), 3);
const fin = Number.isFinite;

// 1/15초 표에서 t초 값(사이는 앞뒤를 이어서)
function at(arr, t0, t) {
  if (!arr) return NaN;
  const k = (t - t0) * FPS, i = Math.floor(k), f = k - i, a = arr[i], b = arr[i + 1];
  if (fin(a) && fin(b)) return a + (b - a) * f;
  return fin(a) ? a : f > 0.5 && fin(b) ? b : NaN;
}
function atPt(arr, t0, t) {
  if (!arr) return null;
  const k = (t - t0) * FPS, i = Math.floor(k), f = k - i, a = arr[i], b = arr[i + 1];
  if (a && b) return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  return a || (f > 0.5 ? b : null) || null;
}
function T(g, s, x, y, w, px, col, align = 'left', maxW) {
  g.font = font(w, px); g.fillStyle = col; g.textAlign = align;
  if (maxW) g.fillText(s, x, y, maxW); else g.fillText(s, x, y);
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 영상을 1080×1920 안에 어떻게 놓을지: 세로 영상은 꽉 채우고(조금 잘림), 나머지는 통째로 넣고 남는 곳은 흐린 바탕.
// 가로 · 네모 영상은 box(사람이 움직인 자리, 영상 픽셀)를 주면 그쪽으로 당겨 크게 보인다(최대 2.2배, 원본보다 2.4배 넘게 키우지 않음)
export function layout(vw, vh, box) {
  const a = vw / vh, A = OW / OH, cover = Math.abs(a - A) / A < 0.12;
  let s = cover ? Math.max(OW / vw, OH / vh) : Math.min(OW / vw, OH / vh);
  let x = (OW - vw * s) / 2, y = (OH - vh * s) / 2;
  if (!cover && box) {
    const bx0 = Math.max(0, box.x0), bx1 = Math.min(vw, box.x1), by0 = Math.max(0, box.y0), by1 = Math.min(vh, box.y1);
    if (bx1 - bx0 > 8 && by1 - by0 > 8) {
      const z = clamp(Math.min(1000 / ((bx1 - bx0) * s), 1080 / ((by1 - by0) * s), 2.4 / s, 2.2), 1, 2.2);
      s *= z;
      const w = vw * s, h = vh * s;
      // 사람 가운데를 숫자판(위)과 이름(아래) 사이 가운데에. 영상이 화면보다 크면 빈 곳이 생기지 않게 막는다
      x = OW / 2 - (bx0 + bx1) / 2 * s;
      y = 975 - (by0 + by1) / 2 * s;
      x = w >= OW ? clamp(x, OW - w, 0) : (OW - w) / 2;
      y = h >= OH ? clamp(y, OH - h, 0) : clamp(y, 0, OH - h);
    }
  }
  return { cover, x, y, w: vw * s, h: vh * s };
}

// 클립 전체에서 사람이 움직인 자리(영상 픽셀). 머리 위 · 옆은 도구 자리로 몸통 길이만큼 넉넉히
export function personBox(an, vw, vh) {
  const xs = [], ys = [];
  for (const f of an.frames) if (f.p) for (const q of f.p) if (q[2] >= VIS) { xs.push(q[0] * vw); ys.push(q[1] * vh); }
  if (xs.length < 100) return null;
  const m = (an.torso > 0 ? an.torso : 0.25) * vh;
  return { x0: quantile(xs, 0.01) - 0.8 * m, x1: quantile(xs, 0.99) + 0.8 * m, y0: quantile(ys, 0.01) - 0.9 * m, y1: quantile(ys, 0.99) + 0.25 * m };
}

export function skeleton(g, p, M, k) {
  const on = i => p[i][2] >= VIS, P = i => M(p[i]);
  const segs = [];
  for (const [a, b] of BONES) if (on(a) && on(b)) segs.push([P(a), P(b)]);
  if (on(0) && on(11) && on(12)) { const A = P(11), B = P(12); segs.push([[(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], P(0)]); }
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [col, lw] of [['rgba(0,0,0,0.5)', 9 * k], ['rgba(244,247,248,0.96)', 4.5 * k]]) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    for (const [A, B] of segs) { g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); }
    g.stroke();
  }
  for (const i of MARKS) {
    if (!on(i)) continue;
    const [x, y] = P(i);
    g.beginPath(); g.arc(x, y, 7.5 * k, 0, Math.PI * 2);
    g.fillStyle = WHITE; g.fill();
    g.lineWidth = 2.5 * k; g.strokeStyle = 'rgba(0,0,0,0.85)'; g.stroke();
  }
  g.restore();
}

// 두 손목이 지나온 길(최근 0.8초), 오래된 쪽일수록 옅고 가늘게
export function trails(g, frames, t0, t, M, k, cur) {
  const k1 = Math.floor((t - t0) * FPS), n = Math.round(0.8 * FPS);
  g.save(); g.lineCap = 'round';
  for (const w of [15, 16]) {
    const pts = [];
    for (let i = Math.max(0, k1 - n); i <= k1 && i < frames.length; i++) { const p = frames[i].p; pts.push(p && p[w][2] >= VIS ? M(p[w]) : null); }
    if (cur && cur[w][2] >= VIS) pts.push(M(cur[w]));
    const m = pts.length;
    for (let j = 1; j < m; j++) {
      const A = pts[j - 1], B = pts[j];
      if (!A || !B) continue;
      const f = j / (m - 1);
      g.strokeStyle = `rgba(127,216,255,${(0.85 * f).toFixed(3)})`;
      g.lineWidth = (2 + 5 * f) * k;
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    }
  }
  g.restore();
}

// 진자 궤적: 회차마다 두 손목이 그린 길을 옅게 겹쳐 쌓는다. 같은 길로 돌수록 한 줄로 모여 진해지고,
// 흔들리면 여러 갈래로 흩어진다. 방망이 머리는 재지 않는다(손목 점만).
// all = 영상 전체(기록 카드), 아니면 t까지 끝난 회차만(최근 8회)
export function orbits(g, an, t, M, k, all) {
  const fr = an.frames, ev = an.reps && an.reps.ok ? an.reps.events : [];
  if (!fr.length) return;
  const at = s => clamp(Math.round((s - an.t0) * FPS), 0, fr.length - 1);
  const spans = [];
  for (let i = 1; i < ev.length; i++) if (all || ev[i] <= t) spans.push([ev[i - 1], ev[i]]);
  if (!spans.length) spans.push([all ? an.t0 : Math.max(an.t0, t - 3), all ? an.t1 : t]);   // 회차를 못 찾았으면 최근 3초
  const use = all ? spans : spans.slice(-8), n = use.length;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  use.forEach(([a, b], j) => {
    const last = j === n - 1;
    g.strokeStyle = `rgba(127,216,255,${last && !all ? 0.42 : all ? 0.3 : 0.2})`;
    g.lineWidth = (last && !all ? 4 : 3) * k;
    for (const w of [15, 16]) {
      g.beginPath();
      let pen = false;
      for (let i = at(a); i <= at(b); i++) {
        const p = fr[i].p;
        if (!p || p[w][2] < VIS) { pen = false; continue; }
        const [x, y] = M(p[w]);
        if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; }
      }
      g.stroke();
    }
  });
  g.restore();
}

function pill(g, x, y, text, k) {
  g.save();
  g.font = font(800, 30 * k);
  const w = g.measureText(text).width + 26 * k, h = 46 * k, W = g.canvas.width, H = g.canvas.height;
  x = clamp(x, w / 2 + 8, W - w / 2 - 8); y = clamp(y, h / 2 + 8, H - h / 2 - 8);
  rr(g, x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle = 'rgba(8,10,12,0.74)'; g.fill();
  g.fillStyle = ICE; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, x, y + 1);
  g.restore();
}

// 주로 움직인 관절의 각도 호와 숫자. 화면 좌표로 재니 영상 비율과 상관없이 맞다.
export function arc(g, p, id, M, k) {
  const J = JOINTS.find(j => j[0] === id);
  if (!J) return null;
  const [, a, b, c] = J;
  if (!(p[a][2] >= VIS && p[b][2] >= VIS && p[c][2] >= VIS)) return null;
  const A = M(p[a]), B = M(p[b]), C = M(p[c]);
  const t1 = Math.atan2(A[1] - B[1], A[0] - B[0]), t2 = Math.atan2(C[1] - B[1], C[0] - B[0]);
  let d = t2 - t1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  const deg = Math.abs(d) * 180 / Math.PI;
  const R = Math.max(10, Math.min(48 * k, 0.45 * Math.min(Math.hypot(A[0] - B[0], A[1] - B[1]), Math.hypot(C[0] - B[0], C[1] - B[1]))));
  g.save();
  g.beginPath(); g.moveTo(B[0], B[1]); g.arc(B[0], B[1], R, t1, t1 + d, d < 0); g.closePath();
  g.fillStyle = 'rgba(127,216,255,0.2)'; g.fill();
  g.beginPath(); g.arc(B[0], B[1], R, t1, t1 + d, d < 0);
  g.strokeStyle = ICE; g.lineWidth = 4 * k; g.lineCap = 'round'; g.stroke();
  g.restore();
  const bis = t1 + d / 2, off = R + 42 * k;
  pill(g, B[0] + Math.cos(bis) * off, B[1] + Math.sin(bis) * off, `${Math.round(deg)}°`, k);
  return deg;
}

export class Painter {
  // an이 없으면(분석 전) 영상과 찾은 뼈대만 그린다
  constructor(canvas, vw, vh, an, tx) {
    this.g = canvas.getContext('2d');
    this.vw = vw; this.vh = vh; this.an = an; this.tx = tx;
    const L = this.L = layout(vw, vh, an ? personBox(an, vw, vh) : null);
    this.M = q => [L.x + q[0] * L.w, L.y + q[1] * L.h];
    // 선 굵기는 사람 크기에 맞춘다(멀리서 찍은 사람은 가늘게)
    this.k = an && an.torso > 0 ? clamp(an.torso * L.h / 260, 0.55, 1.5) : clamp(L.h / 1500, 0.55, 1.3);
    this.s1 = Object.assign(document.createElement('canvas'), { width: 27, height: 48 });
    this.s2 = Object.assign(document.createElement('canvas'), { width: 108, height: 192 });
    this.date = new Date().toLocaleDateString(tx.lang, { year: 'numeric', month: 'short', day: 'numeric' });
    this.snap = null;
    const ph = an && an.ph;
    this.gLo = 0.4; this.gHi = 2;
    if (ph && ph.ok) {
      this.gLo = Math.min(0.4, Math.floor((quantile(ph.grf.ratio, 0.005) - 0.05) * 10) / 10);
      this.gHi = Math.max(2, Math.ceil((quantile(ph.grf.ratio, 0.995) + 0.05) * 10) / 10);
    }
  }

  bg(v) {
    const g = this.g, L = this.L;
    if (!L.cover) {
      // 아주 작게 줄였다 키우면 흐린 바탕이 된다(모든 브라우저에서 빠름)
      let sw = this.vw, sh = this.vh;
      if (sw / sh > 9 / 16) sw = sh * 9 / 16; else sh = sw * 16 / 9;
      this.s1.getContext('2d').drawImage(v, (this.vw - sw) / 2, (this.vh - sh) / 2, sw, sh, 0, 0, 27, 48);
      this.s2.getContext('2d').drawImage(this.s1, 0, 0, 108, 192);
      g.imageSmoothingEnabled = true;
      g.drawImage(this.s2, 0, 0, OW, OH);
      g.fillStyle = 'rgba(6,8,10,0.55)'; g.fillRect(0, 0, OW, OH);
    }
    g.drawImage(v, L.x, L.y, L.w, L.h);
  }

  // 분석 전 미리보기 · 관절 찾는 중
  scan(v, p) {
    this.bg(v);
    if (p) skeleton(this.g, p, this.M, this.k);
  }

  // t초의 뼈대(1/15초 사이는 앞뒤 장을 이어 부드럽게)
  poseAt(t) {
    const fr = this.an.frames, k = (t - this.an.t0) * FPS;
    if (!fr.length || k < 0) return null;
    const i = Math.min(fr.length - 1, Math.floor(k)), f = k - i, a = fr[i].p, b = fr[i + 1] && fr[i + 1].p;
    if (a && b && f > 0) return a.map((q, m) => [q[0] + (b[m][0] - q[0]) * f, q[1] + (b[m][1] - q[1]) * f, Math.min(q[2], b[m][2])]);
    return a || (f > 0.5 ? b : null) || null;
  }

  frame(v, t) {
    const an = this.an, g = this.g;
    t = clamp(t, an.t0, an.t1);
    this.bg(v);
    const p = this.poseAt(t);
    let deg = null;
    orbits(g, an, t, this.M, this.k, false);
    if (p) {
      trails(g, an.frames, an.t0, t, this.M, this.k, p);
      skeleton(g, p, this.M, this.k);
      if (an.focus) deg = arc(g, p, an.focus, this.M, this.k);
    }
    this.comLayer(t, p);
    this.panel(t, deg, p);
    this.grfStrip(t);
    this.lane(t);
    this.judgePop(t, p);
    this.footer();
  }

  // 지금까지 나온 판정 중 마지막 것(t 이전)
  lastJudge(t) {
    const G = this.an.game;
    if (!G) return null;
    let r = null;
    for (const x of G.reps) { if (x.t <= t) r = x; else break; }
    return r;
  }

  // 판정 글자: 회차가 끝나는 순간 튀어나왔다가(0.12초) 0.9초 뒤 사라진다. 아래에 콤보 · 빠름/느림
  judgePop(t, p) {
    const r = this.lastJudge(t);
    if (!r) return;
    const e = t - r.t;
    if (e > 1.0) return;
    const g = this.g, k = 1;
    const pop = e < 0.12 ? 1.45 - 0.45 * (e / 0.12) : 1;
    const a = e < 0.75 ? 1 : clamp(1 - (e - 0.75) / 0.25, 0, 1);
    const st = JSTYLE[r.tier] || JSTYLE.GOOD;
    // 자리: 머리 위(보이면), 아니면 화면 가운데 위
    let x = OW / 2, y = 760;
    if (p && p[0][2] >= VIS) { const h = this.M(p[0]); x = clamp(h[0], SAFE.x0 + 230, SAFE.x1 - 230); y = clamp(h[1] - 150, 640, 1180); }
    y -= 26 * clamp(e / 0.6, 0, 1);   // 살짝 떠오른다
    g.save();
    g.globalAlpha = a;
    g.translate(x, y); g.scale(pop, pop);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.font = `italic 900 ${st.px}px ${FONT}`;
    g.lineJoin = 'round';
    if (st.glow) { g.shadowColor = 'rgba(127,216,255,0.95)'; g.shadowBlur = 34; }
    g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(r.tier, 0, 0);
    g.shadowBlur = 0;
    if (st.grad) {
      const gr = g.createLinearGradient(0, -st.px, 0, 0);
      gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, ICE);
      g.fillStyle = gr;
    } else g.fillStyle = st.col;
    g.fillText(r.tier, 0, 0);
    // 아래 줄: 콤보 · 빠름/느림
    const sub = [];
    if (r.combo >= 2) sub.push(`${r.combo} COMBO`);
    if (r.timing) sub.push(r.timing);
    if (sub.length) {
      g.font = `italic 800 40px ${FONT}`;
      g.lineWidth = 9; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(sub.join('  ·  '), 0, 56);
      g.fillStyle = r.combo >= 2 ? WHITE : MUTED; g.fillText(sub.join('  ·  '), 0, 56);
    }
    g.restore();
  }

  // 박자 줄(화면 아래): 다음 회차들이 오른쪽에서 다가와 판정선(왼쪽)에 닿는다. 가는 눈금은 「맞는 박자」 자리
  lane(t) {
    const G = this.an.game;
    if (!G) return;
    const g = this.g, x0 = SAFE.x0, x1 = SAFE.x1, y = 1462, h = 58, hitX = x0 + 80, ahead = 3.0;
    const X = tt => hitX + (tt - t) / ahead * (x1 - 30 - hitX);
    g.save();
    rr(g, x0, y, x1 - x0, h, h / 2); g.fillStyle = 'rgba(8,10,12,0.62)'; g.fill();
    g.save(); rr(g, x0, y, x1 - x0, h, h / 2); g.clip();
    if (G.stage && fin(G.beat) && fin(G.m0)) {
      // 곡 박자 눈금: 매 박 가는 선, 마디 첫 박은 굵게
      const b0 = Math.ceil((t - 0.6 - G.m0) / G.beat), b1 = Math.floor((t + ahead + 0.3 - G.m0) / G.beat);
      for (let b = b0; b <= b1; b++) {
        const xx = X(G.m0 + b * G.beat), bar = ((b % 4) + 4) % 4 === 0;
        g.strokeStyle = bar ? 'rgba(244,247,248,0.4)' : 'rgba(244,247,248,0.16)'; g.lineWidth = bar ? 3 : 2;
        g.beginPath(); g.moveTo(xx, y + (bar ? 10 : 18)); g.lineTo(xx, y + h - (bar ? 10 : 18)); g.stroke();
      }
    } else {
      // 맞는 박자 눈금: 마지막 회차에서 박자 간격마다
      const ev = G.reps.map(r => r.t), P = G.period;
      if (fin(P) && P > 0.3) {
        g.strokeStyle = 'rgba(244,247,248,0.28)'; g.lineWidth = 2;
        for (let i = 0; i < ev.length; i++) {
          const nx = ev[i] + P;
          if (i + 1 < ev.length || nx > t - 0.5) { const xx = X(nx); if (xx > x0 && xx < x1) { g.beginPath(); g.moveTo(xx, y + 14); g.lineTo(xx, y + h - 14); g.stroke(); } }
        }
      }
    }
    // 음표: 스테이지는 반복 자리, 자기 박자는 회차. 지나가면 판정 색
    for (const r of G.notes || G.reps) {
      const xx = X(r.t);
      if (xx < x0 - 30 || xx > x1 + 30) continue;
      const past = r.t <= t, st = JSTYLE[r.tier] || JSTYLE.GOOD;
      g.beginPath(); g.arc(xx, y + h / 2, past ? 11 : 15, 0, Math.PI * 2);
      g.fillStyle = past ? st.dot : WHITE; g.fill();
      if (!past) { g.lineWidth = 4; g.strokeStyle = ICE; g.stroke(); }
    }
    g.restore();
    if (G.stage) {
      g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 8;
      T(g, `STAGE ${G.stage.n} · ${G.stage.name} · ${G.stage.bpm} BPM`, x0 + 8, y - 12, 800, 24, WHITE, 'left', x1 - x0);
      g.shadowBlur = 0;
    }
    // 판정선
    const r = this.lastJudge(t), e = r ? t - r.t : 9, flash = e < 0.35 && r.tier !== 'MISS' ? 1 - e / 0.35 : 0;
    g.beginPath(); g.arc(hitX, y + h / 2, 21 + 7 * flash, 0, Math.PI * 2);
    g.lineWidth = 5; g.strokeStyle = flash > 0 ? `rgba(127,216,255,${(0.5 + 0.5 * flash).toFixed(3)})` : 'rgba(244,247,248,0.6)'; g.stroke();
    if (flash > 0) { g.fillStyle = `rgba(127,216,255,${(0.35 * flash).toFixed(3)})`; g.fill(); }
    g.restore();
  }

  // 무게중심(흰 점 + 지나온 길) · 바닥까지 내린 선 · 두 발 받침 · 땅을 누르는 힘 화살표(1배 = 150px)
  comLayer(t, p) {
    const ph = this.an.ph;
    if (!ph || !ph.ok) return;
    const g = this.g, M = this.M, k = this.k, t0 = this.an.t0;
    const fy = M([0, ph.floorN])[1];
    g.save(); g.lineCap = 'round';
    if (p) {
      const xs = [27, 28, 29, 30, 31, 32].filter(i => p[i][2] >= VIS).map(i => M(p[i])[0]);
      if (xs.length >= 2) {
        const a = Math.min(...xs), b = Math.max(...xs);
        for (const [col, lw] of [['rgba(0,0,0,0.45)', 7 * k], ['rgba(244,247,248,0.85)', 3 * k]]) {
          g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
          g.moveTo(a, fy); g.lineTo(b, fy);
          g.moveTo(a, fy - 10 * k); g.lineTo(a, fy + 10 * k); g.moveTo(b, fy - 10 * k); g.lineTo(b, fy + 10 * k);
          g.stroke();
        }
      }
    }
    const c = atPt(ph.comN, t0, t);
    if (!c) { g.restore(); return; }
    // 지나온 길(최근 1.5초)
    const i1 = Math.floor((t - t0) * FPS), n = Math.round(1.5 * FPS), pts = [];
    for (let i = Math.max(0, i1 - n); i <= i1 && i < ph.comN.length; i++) pts.push(ph.comN[i] ? M(ph.comN[i]) : null);
    pts.push(M(c));
    for (let j = 1; j < pts.length; j++) {
      const A = pts[j - 1], B = pts[j];
      if (!A || !B) continue;
      const f = j / (pts.length - 1);
      g.strokeStyle = `rgba(244,247,248,${(0.6 * f).toFixed(3)})`; g.lineWidth = (1.5 + 2.5 * f) * k;
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke();
    }
    const C = M(c);
    // 바닥까지 내린 점선
    g.setLineDash([8 * k, 9 * k]); g.strokeStyle = 'rgba(244,247,248,0.7)'; g.lineWidth = 2.5 * k;
    g.beginPath(); g.moveTo(C[0], C[1] + 14 * k); g.lineTo(C[0], fy); g.stroke(); g.setLineDash([]);
    // 땅을 누르는 힘: 바닥(무게중심 아래)에서 위로, 옆 힘만큼 기운다
    const r = at(ph.grf.ratio, t0, t), lat = at(ph.grf.lat, t0, t);
    if (fin(r) && r > 0.02) {
      const L = 150 * k * Math.min(r, 3), dx = 150 * k * clamp(fin(lat) ? lat : 0, -1.5, 1.5);
      const x0 = C[0], y0 = fy, x1 = x0 + dx, y1 = fy - L, ang = Math.atan2(y1 - y0, x1 - x0), hs = 20 * k;
      const hx = x1 - Math.cos(ang) * hs * 0.8, hy = y1 - Math.sin(ang) * hs * 0.8;
      for (const [col, lw] of [['rgba(0,0,0,0.45)', 12 * k], [ICE, 7 * k]]) {
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(hx, hy); g.stroke();
      }
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1 - Math.cos(ang - 0.5) * hs, y1 - Math.sin(ang - 0.5) * hs);
      g.lineTo(x1 - Math.cos(ang + 0.5) * hs, y1 - Math.sin(ang + 0.5) * hs);
      g.closePath(); g.fillStyle = ICE; g.fill();
      g.lineWidth = 2 * k; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke();
    }
    // 무게중심 점
    g.beginPath(); g.arc(C[0], C[1], 12 * k, 0, Math.PI * 2);
    g.fillStyle = WHITE; g.fill();
    g.lineWidth = 4.5 * k; g.strokeStyle = ICE; g.stroke();
    g.beginPath(); g.arc(C[0], C[1], 14.5 * k, 0, Math.PI * 2);
    g.lineWidth = 1.5 * k; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.stroke();
    g.restore();
  }

  // 숫자판 아래 띠: 땅을 누르는 힘(가만히 섰을 때의 몇 배) + 최근 4초 그래프
  grfStrip(t) {
    const ph = this.an.ph;
    if (!ph || !ph.ok) return;
    const g = this.g, tx = this.tx, t0 = this.an.t0, x = SAFE.x0, w = SAFE.x1 - SAFE.x0, y = SAFE.y0 + 180, h = 96;
    const r = at(ph.grf.ratio, t0, t), kg = ph.grf.kg ? at(ph.grf.kg, t0, t) : NaN;
    g.save();
    rr(g, x, y, w, h, 22); g.fillStyle = 'rgba(8,10,12,0.62)'; g.fill();
    g.textBaseline = 'alphabetic';
    T(g, tx.grf, x + 26, y + 36, 600, 24, MUTED, 'left', 280);
    const val = fin(r) ? tx.times(r) : '–';
    T(g, val, x + 26, y + 80, 800, 40, ICE);
    if (fin(kg)) { const vw = g.measureText(val).width; T(g, `${Math.round(kg)}kg`, x + 26 + vw + 12, y + 80, 600, 26, WHITE); }
    // 그래프
    const gx0 = x + 330, gx1 = x + w - 26, gy0 = y + 14, gy1 = y + h - 14, lo = this.gLo, hi = this.gHi;
    const Y = v => gy1 - (clamp(v, lo, hi) - lo) / (hi - lo) * (gy1 - gy0);
    g.strokeStyle = 'rgba(244,247,248,0.35)'; g.lineWidth = 2; g.setLineDash([6, 7]);
    g.beginPath(); g.moveTo(gx0, Y(1)); g.lineTo(gx1, Y(1)); g.stroke(); g.setLineDash([]);
    const win = 4, n = Math.round(win * FPS), i1 = Math.floor((t - t0) * FPS);
    g.strokeStyle = ICE; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
    let pen = false;
    for (let i = i1 - n; i <= i1; i++) {
      const v = i >= 0 ? ph.grf.ratio[i] : NaN;
      if (!fin(v)) { pen = false; continue; }
      const X = gx1 - (i1 - i) / n * (gx1 - gx0);
      if (pen) g.lineTo(X, Y(v)); else { g.moveTo(X, Y(v)); pen = true; }
    }
    if (fin(r)) { if (pen) g.lineTo(gx1, Y(r)); g.stroke(); g.beginPath(); g.arc(gx1, Y(r), 5, 0, Math.PI * 2); g.fillStyle = ICE; g.fill(); }
    else g.stroke();
    g.restore();
  }

  setTexts(tx) {
    this.tx = tx;
    this.date = new Date().toLocaleDateString(tx.lang, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  panel(t, deg, p) {
    const g = this.g, tx = this.tx, R = this.an.reps, ev = R.ok ? R.events : [];
    let c = 0;
    while (c < ev.length && ev[c] <= t) c++;
    const since = c ? t - ev[c - 1] : 99;
    const x = SAFE.x0, y = SAFE.y0, w = SAFE.x1 - SAFE.x0, h = 168;
    g.save();
    rr(g, x, y, w, h, 26);
    g.fillStyle = 'rgba(8,10,12,0.62)'; g.fill();
    if (since < 0.45) { g.lineWidth = 3; g.strokeStyle = `rgba(127,216,255,${(1 - since / 0.45).toFixed(3)})`; g.stroke(); }
    const focus = this.an.focus, lean = p ? leanOf(p, this.an.asp) : NaN;
    // 반복이 뚜렷하면 반복 · 이번 한 번 · 주로 움직인 관절, 아니면 몸통 기울기 · 관절
    const cells = (R.ok ? [
      [tx.reps, String(c), ICE, since < 0.3 ? 1 + 0.25 * (1 - since / 0.3) : 1],
      [tx.thisRep, c >= 2 ? tx.sec(ev[c - 1] - ev[c - 2]) : '–', WHITE, 1],
    ] : [
      [tx.lean, Number.isFinite(lean) ? `${Math.round(lean)}°` : '–', WHITE, 1],
    ]).concat(this.an.game ? [['SCORE', String((this.lastJudge(t) || { total: 0 }).total), ICE, since < 0.3 ? 1 + 0.15 * (1 - since / 0.3) : 1]]
      : focus ? [[tx.joint[focus], deg == null ? '–' : `${Math.round(deg)}°`, R.ok ? WHITE : ICE, 1]] : []);
    const wf = cells.length === 3 ? [0.27, 0.35, 0.38] : cells.length === 2 ? [0.45, 0.55] : [1];
    let cx = x;
    cells.forEach(([lab, val, col, sc], i) => {
      const cw = wf[i] * w, mx = cx + cw / 2;
      if (i) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(cx, y + 32, 2, h - 64); }
      g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.fillStyle = MUTED; g.font = font(600, 26); g.fillText(lab, mx, y + 52, cw - 28);
      g.save(); g.translate(mx, y + 130); g.scale(sc, sc);
      g.fillStyle = col; g.font = font(800, 60); g.fillText(val, 0, 0, cw - 28);
      g.restore();
      cx += cw;
    });
    g.restore();
  }

  footer() {
    const g = this.g, tx = this.tx;
    g.save();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8;
    if (this.an && this.an.game) {   // 박자 줄 아래 한 줄로
      g.fillStyle = 'rgba(244,247,248,0.85)'; g.font = font(600, 22);
      g.fillText(`${tx.brand} · ${tx.disclaimer}`, SAFE.x0, 1552, SAFE.x1 - SAFE.x0);
      g.restore(); return;
    }
    g.fillStyle = 'rgba(244,247,248,0.92)'; g.font = font(700, 28); g.fillText(tx.brand, SAFE.x0, 1512, SAFE.x1 - SAFE.x0);
    g.fillStyle = 'rgba(244,247,248,0.72)'; g.font = font(500, 22); g.fillText(tx.disclaimer, SAFE.x0, 1546, SAFE.x1 - SAFE.x0);
    g.restore();
  }

  // 기록 카드에 넣을 장면 한 장: 사람 전체(머리~발)가 들어오게 맞추고, 영상 밖 자리는 같은 장면을 흐리게 깐다
  makeSnap(v, i) {
    const W = 860, H = 760, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
    const p = this.an.frames[i] && this.an.frames[i].p, vw = this.vw, vh = this.vh;
    let x0 = 0, y0 = 0, x1 = vw, y1 = vh;
    if (p) {
      const xs = [], ys = [];
      for (const q of p) if (q[2] >= VIS) { xs.push(q[0] * vw); ys.push(q[1] * vh); }
      if (xs.length > 4) {
        x0 = Math.min(...xs); x1 = Math.max(...xs); y0 = Math.min(...ys); y1 = Math.max(...ys);
        const bh = y1 - y0, bw = x1 - x0;
        y0 -= bh * 0.16; y1 += bh * 0.06; x0 -= bw * 0.2 + bh * 0.05; x1 += bw * 0.2 + bh * 0.05;   // 정수리 · 발끝 · 도구 자리
      }
    }
    const s = Math.min(W / (x1 - x0), H / (y1 - y0), 4 * W / vw);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const M = q => [(q[0] * vw - cx) * s + W / 2, (q[1] * vh - cy) * s + H / 2];
    // 바탕: 같은 장면을 꽉 채워 흐리게
    const bs = Math.max(W / vw, H / vh), b1 = Object.assign(document.createElement('canvas'), { width: 43, height: 38 });
    b1.getContext('2d').drawImage(v, 0, 0, 43, 38);
    g.imageSmoothingEnabled = true;
    g.drawImage(b1, (W - vw * bs) / 2, (H - vh * bs) / 2, vw * bs, vh * bs);
    g.fillStyle = 'rgba(6,8,10,0.55)'; g.fillRect(0, 0, W, H);
    // 장면
    const [dx, dy] = M([0, 0]);
    g.drawImage(v, dx, dy, vw * s, vh * s);
    const gr = g.createLinearGradient(0, H * 0.6, 0, H);
    gr.addColorStop(0, 'rgba(11,13,16,0)'); gr.addColorStop(1, 'rgba(11,13,16,0.5)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    if (p) {
      const k = clamp((this.an.torso || 0.25) * vh * s / 260, 0.55, 1.4);
      orbits(g, this.an, this.an.t1, M, k, true);
      skeleton(g, p, M, k);
      if (this.an.focus) arc(g, p, this.an.focus, M, k);
    }
    this.snap = c;
    return c;
  }

  // 결과판(리듬 게임이 있을 때 기록 카드 자리): 등급 · 점수 · 최대 콤보 · 판정별 개수
  result(g, q = 1) {
    const tx = this.tx, G = this.an.game, e = ease(q), X0 = SAFE.x0, X1 = SAFE.x1, W = X1 - X0;
    g.save();
    g.fillStyle = INK; g.fillRect(0, 0, OW, OH);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left'; g.fillStyle = WHITE; g.font = `italic 900 52px ${FONT}`; g.fillText('RESULT', X0, 304, 500);
    T(g, this.date, X1, 300, 500, 24, MUTED, 'right');
    const exName = G.ex && G.ex !== 'none' && tx.exN[G.ex] ? tx.exN[G.ex] : tx.cardTitle;
    T(g, G.stage ? `STAGE ${G.stage.n} · ${G.stage.name} · ${G.stage.bpm} BPM  ·  ${exName}` : exName, X0, 354, 700, 28, MUTED, 'left', W);
    // 장면 띠
    g.save(); rr(g, X0, 384, W, 420, 28); g.clip();
    if (this.snap) {
      // 바탕은 같은 장면을 흐리게, 가운데에 사람 전체(머리~발)
      const b1 = Object.assign(document.createElement('canvas'), { width: 34, height: 17 });
      b1.getContext('2d').drawImage(this.snap, 0, 200, 860, 430, 0, 0, 34, 17);
      g.imageSmoothingEnabled = true; g.drawImage(b1, X0, 384, W, 420);
      g.fillStyle = 'rgba(6,8,10,0.5)'; g.fillRect(X0, 384, W, 420);
      const sw = 860 * 420 / 760;
      g.drawImage(this.snap, X0 + (W - sw) / 2, 384, sw, 420);
    } else { g.fillStyle = '#15191D'; g.fillRect(X0, 384, W, 420); }
    g.restore();
    if (G.stage) {
      const ok = G.clear, word = ok ? 'STAGE CLEAR' : 'FAILED';
      g.save(); g.globalAlpha = clamp((q - 0.25) * 3, 0, 1);
      g.font = `italic 900 76px ${FONT}`; g.textAlign = 'left'; g.lineJoin = 'round';
      g.lineWidth = 14; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(word, X0 + 28, 782, W - 56);
      if (ok) { g.shadowColor = 'rgba(127,216,255,0.9)'; g.shadowBlur = 30; }
      g.fillStyle = ok ? ICE : '#9AA8B1'; g.fillText(word, X0 + 28, 782, W - 56);
      g.restore();
    }
    // 등급
    const gs = 0.6 + 0.4 * e;
    g.save(); g.translate(X0 + 120, 1080); g.scale(gs, gs);
    g.textAlign = 'center'; g.font = `italic 900 260px ${FONT}`;
    g.shadowColor = 'rgba(127,216,255,0.8)'; g.shadowBlur = G.grade === 'S' ? 40 : 18;
    const gr = g.createLinearGradient(0, -230, 0, 0); gr.addColorStop(0, '#FFFFFF'); gr.addColorStop(1, ICE);
    g.fillStyle = gr; g.globalAlpha = clamp(q * 3, 0, 1); g.fillText(G.grade, 0, 0);
    g.restore();
    // 점수 · 최대 콤보
    const rx = X0 + 300;
    T(g, 'SCORE', rx, 900, 700, 26, MUTED);
    g.font = `italic 900 96px ${FONT}`; g.fillStyle = WHITE; g.textAlign = 'left'; g.fillText(String(Math.round(G.total * e)), rx, 990, X1 - rx);
    T(g, 'MAX COMBO', rx, 1046, 700, 24, MUTED);
    T(g, String(Math.round(G.maxCombo * e)), rx + 200, 1048, 800, 40, ICE);
    if (G.fullCombo && G.judged >= 3) {
      g.save(); g.font = `italic 900 30px ${FONT}`; const fw = g.measureText('FULL COMBO').width + 36;
      rr(g, X1 - fw, 1014, fw, 46, 23); g.fillStyle = ICE; g.globalAlpha = clamp((q - 0.5) * 3, 0, 1); g.fill();
      g.fillStyle = INK; g.textAlign = 'center'; g.fillText('FULL COMBO', X1 - fw / 2, 1047); g.restore();
    }
    // 판정별 개수
    let y = 1130;
    const names = G.stage ? TIER_NAMES.concat('MISS') : TIER_NAMES, gap = G.stage ? 43 : 48;
    const maxN = Math.max(1, ...names.map(n => G.counts[n] || 0));
    for (const n of names) {
      const st = JSTYLE[n], c = G.counts[n] || 0;
      g.font = `italic 900 30px ${FONT}`; g.textAlign = 'left'; g.fillStyle = st.grad ? ICE : st.col; g.fillText(n, X0, y + 30, 260);
      g.fillStyle = 'rgba(255,255,255,0.08)'; rr(g, X0 + 280, y + 10, W - 380, 22, 11); g.fill();
      if (c) { g.fillStyle = st.dot; rr(g, X0 + 280, y + 10, Math.max(22, (W - 380) * c / maxN * e), 22, 11); g.fill(); }
      T(g, String(c), X1, y + 31, 800, 32, WHITE, 'right', 90);
      y += gap;
    }
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(X0, 1440, W, 2);
    T(g, G.stage ? tx.gameNoteStage : tx.gameNote, X0, 1482, 500, 20, MUTED, 'left', W);
    T(g, `${tx.brand} · ${tx.disclaimer2}`, X0, 1516, 500, 20, MUTED, 'left', W);
    g.restore();
  }

  // 기록 카드. q = 0~1, 숫자가 올라가고 막대가 자라는 정도
  card(g, q = 1) {
    if (this.an.game) return this.result(g, q);
    const tx = this.tx, an = this.an, R = an.reps, e = ease(q);
    g.save();
    g.fillStyle = INK; g.fillRect(0, 0, OW, OH);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left'; g.fillStyle = WHITE; g.font = font(800, 46); g.fillText(tx.cardTitle, SAFE.x0, 300, 600);
    g.textAlign = 'right'; g.fillStyle = MUTED; g.font = font(500, 26); g.fillText(this.date, SAFE.x1, 300);
    g.save(); rr(g, SAFE.x0, 330, 860, 760, 28); g.clip();
    if (this.snap) g.drawImage(this.snap, SAFE.x0, 330); else { g.fillStyle = '#15191D'; g.fillRect(SAFE.x0, 330, 860, 760); }
    g.restore();

    const cells = [];
    if (R.ok) {
      cells.push([tx.reps, `${Math.round(R.events.length * e)}${tx.unitRep}`, ICE]);
      cells.push([tx.avgRep, Number.isFinite(R.mean) ? tx.sec(R.mean * e) : '–', WHITE]);
      cells.push([tx.spread, Number.isFinite(R.sd) ? '±' + tx.sec(R.sd * e) : '–', WHITE]);
    }
    if (an.focus) {
      const j = an.joints[an.focus];
      cells.push([tx.rangeOf(tx.joint[an.focus]), `${Math.round(j.lo)}–${Math.round(j.lo + (j.hi - j.lo) * e)}°`, WHITE]);
    }
    if (!R.ok && Number.isFinite(an.leanMax)) cells.push([tx.leanMax, `${Math.round(an.leanMax * e)}°`, WHITE]);
    g.textAlign = 'left';
    cells.slice(0, 4).forEach(([lab, val, col], i) => {
      const cx = SAFE.x0 + (i % 2) * 440, cy = 1112 + Math.floor(i / 2) * 132;
      g.fillStyle = MUTED; g.font = font(600, 26); g.fillText(lab, cx, cy + 30, 410);
      g.fillStyle = col; g.font = font(800, 58); g.fillText(val, cx, cy + 96, 410);
    });

    const d = R.durations;
    if (R.ok && d.length >= 2) {
      const top = 1404, BH = 84, W = 860, n = d.length, gap = n > 30 ? 3 : 6;
      const bw = Math.min(56, (W - gap * (n - 1)) / n), mx = Math.max(...d);
      g.fillStyle = MUTED; g.font = font(600, 26); g.fillText(tx.perRep, SAFE.x0, top - 16);
      d.forEach((x, i) => {
        const h = Math.max(4, BH * x / mx * e);
        g.fillStyle = i === 0 && R.used < n ? 'rgba(127,216,255,0.35)' : ICE;
        rr(g, SAFE.x0 + i * (bw + gap), top + BH - h, bw, h, Math.min(6, bw / 2)); g.fill();
      });
      if (Number.isFinite(R.mean)) {
        const my = top + BH - BH * R.mean / mx * e;
        g.strokeStyle = 'rgba(244,247,248,0.55)'; g.lineWidth = 2; g.setLineDash([8, 8]);
        g.beginPath(); g.moveTo(SAFE.x0, my); g.lineTo(SAFE.x0 + n * (bw + gap) - gap, my); g.stroke();
        g.setLineDash([]);
      }
    } else if (!R.ok) {
      g.fillStyle = MUTED; g.font = font(500, 28); g.fillText(tx.noReps, SAFE.x0, 1440, 860);
    }
    g.fillStyle = WHITE; g.font = font(700, 28); g.fillText(tx.brand, SAFE.x0, 1520, 860);
    g.fillStyle = MUTED; g.font = font(500, 22); g.fillText(tx.disclaimer, SAFE.x0, 1554, 860);
    g.restore();
  }

  // 영상 끝: 마지막 장면 → 기록 카드(3.2초, 숫자가 올라감) → 데이터 시트(그래프가 그려짐)
  ending(v, e) {
    const g = this.g;
    if (e < CARD_S) {
      const f = clamp(e / 0.45, 0, 1);
      if (f < 1) this.frame(v, this.an.t1);
      g.save(); g.globalAlpha = f; this.card(g, clamp((e - 0.25) / 1.0, 0, 1)); g.restore();
      return;
    }
    if (e < CARD_S + SHEET_S || !this.an.coach) {
      const f = clamp((e - CARD_S) / 0.45, 0, 1);
      if (f < 1) this.card(g, 1);
      g.save(); g.globalAlpha = f; this.sheet(g, clamp((e - CARD_S - 0.25) / 1.4, 0, 1)); g.restore();
      return;
    }
    const e2 = e - CARD_S - SHEET_S, f = clamp(e2 / 0.45, 0, 1);
    if (f < 1) this.sheet(g, 1);
    g.save(); g.globalAlpha = f; this.coach(g, clamp((e2 - 0.25) / 1.2, 0, 1)); g.restore();
  }

  // 코칭 카드(1080×1920): 종목 · 점수 · 점검표 · 다음엔 이렇게 · 회차별
  coach(g, q = 1) {
    const tx = this.tx, C = this.an.coach, e = ease(q);
    const X0 = SAFE.x0, X1 = SAFE.x1, W = X1 - X0;
    g.save();
    g.fillStyle = INK; g.fillRect(0, 0, OW, OH);
    g.textBaseline = 'alphabetic';
    T(g, tx.coachTitle, X0, 300, 800, 44, WHITE, 'left', 640);
    T(g, this.date, X1, 300, 500, 24, MUTED, 'right');
    if (!C) { g.restore(); return; }
    T(g, tx.exN[C.ex], X0, 362, 800, 32, WHITE, 'left', 520);
    if (fin(C.pace)) T(g, tx.paceFmt(tx.num(C.pace, 1)), X1, 362, 600, 24, MUTED, 'right', 320);
    // 큰 점수
    T(g, tx.scoreL, X0, 430, 600, 24, MUTED);
    if (fin(C.score)) {
      const s = String(Math.round(C.score * e));
      T(g, s, X0, 560, 800, 132, ICE);
      const w = g.measureText(s).width;
      T(g, '/ 100', X0 + w + 18, 560, 600, 40, MUTED);
    } else {
      T(g, '–', X0, 560, 800, 132, MUTED);
    }
    // 글을 폭에 맞춰 줄바꿈(낱말 단위, 최대 n줄)
    const wrap = (s, x, y, px, col, maxW, lines, lh) => {
      g.font = font(500, px);
      const words = s.split(' '), out = [];
      let cur = '';
      for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (g.measureText(t).width > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
      if (cur) out.push(cur);
      out.slice(0, lines).forEach((ln, i) => T(g, ln, x, y + i * lh, 500, px, col, 'left', maxW));
      return Math.min(out.length, lines);
    };
    // 점검표
    let y = 640;
    T(g, tx.checksT, X0, y, 800, 30, WHITE);
    y += 20;
    for (const c of C.checks) {
      y += 64;
      T(g, tx.ck[c.id], X0, y, 600, 27, WHITE, 'left', 500);
      const val = c.ok && fin(c.v) ? tx.cv[c.id](tx.num(c.id === 'fade' ? Math.max(0, c.v) : c.v, c.id === 'small' ? 1 : 0)) : tx.notMeasured;
      T(g, val, X1 - 110, y, 500, 23, MUTED, 'right', 230);
      T(g, c.ok ? `${Math.round(c.pts * e)}/${c.max}` : '–', X1, y, 700, 25, c.ok ? WHITE : MUTED, 'right', 100);
      g.fillStyle = 'rgba(255,255,255,0.10)'; rr(g, X0, y + 14, W, 8, 4); g.fill();
      if (c.ok && c.s > 0.01) { g.fillStyle = ICE; rr(g, X0, y + 14, Math.max(8, W * c.s * e), 8, 4); g.fill(); }
    }
    // 다음엔 이렇게
    y = 1050;
    if (!fin(C.score)) {
      wrap(tx.noScore, X0, y, 27, WHITE, W, 3, 40);
    } else {
      T(g, tx.nextT, X0, y, 800, 30, WHITE);
      y += 50;
      if (!C.cues.length) y += 44 * wrap(tx.allGood, X0, y, 27, WHITE, W, 2, 40);
      C.cues.forEach((id, i) => {
        T(g, String(i + 1), X0, y, 800, 27, ICE);
        y += 40 * wrap(tx.cue[id], X0 + 34, y, 27, WHITE, W - 34, 3, 40) + 14;
      });
      if (C.best && !C.cues.includes(C.best)) { T(g, `${tx.goodT} · ${tx.ck[C.best]}`, X0, Math.min(y + 10, 1318), 600, 24, MUTED, 'left', W); }
    }
    // 회차별 고름 점수
    const reps = C.reps.filter(r => fin(r.score));
    if (reps.length) {
      const y0 = 1356;
      T(g, tx.repT, X0, y0, 600, 22, MUTED);
      const show = reps.slice(0, 12), bw = Math.min(64, (W - (show.length - 1) * 8) / show.length);
      show.forEach((r, i) => {
        const x = X0 + i * (bw + 8), h = 6 + 44 * r.score / 100 * e;
        g.fillStyle = 'rgba(255,255,255,0.10)'; rr(g, x, y0 + 16, bw, 50, 6); g.fill();
        g.fillStyle = ICE; rr(g, x, y0 + 66 - h, bw, h, 6); g.fill();
        T(g, String(r.score), x + bw / 2, y0 + 92, 600, 20, WHITE, 'center', bw);
      });
    }
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(X0, 1470, W, 2);
    T(g, tx.coachNote, X0, 1510, 500, 19, MUTED, 'left', W);
    T(g, `${tx.brand} · ${tx.disclaimer2}`, X0, 1544, 500, 19, MUTED, 'left', W);
    g.restore();
  }

  // 데이터 시트(1080×1920): 관절 · 움직임(잰 값) / 땅을 누르는 힘 · 부위별 부하(어림값) / 회차별 / 넣은 값 · 방법
  sheet(g, q = 1) {
    const tx = this.tx, an = this.an, ph = an.ph || { ok: false, reason: 'few' }, R = an.reps, e = ease(q);
    const X0 = SAFE.x0, X1 = SAFE.x1, W = X1 - X0;
    const kgS = x => (fin(x) ? `${Math.round(x)}kg` : '–');
    const head = (y, title, tag) => {
      T(g, title, X0, y, 800, 32, WHITE);
      if (tag) { const w = g.measureText(title).width; T(g, tag, X0 + w + 14, y, 600, 22, ICE, 'left', X1 - X0 - w - 14); }
    };
    const why = ph.reason === 'feet' ? tx.needFeet : ph.reason === 'scale' ? tx.needScale : tx.needMore;
    g.save();
    g.fillStyle = INK; g.fillRect(0, 0, OW, OH);
    g.textBaseline = 'alphabetic';
    T(g, tx.sheetTitle, X0, 300, 800, 44, WHITE, 'left', 640);
    T(g, this.date, X1, 300, 500, 24, MUTED, 'right');

    // A. 관절 · 움직임
    let y = 362;
    head(y, tx.secA, ph.scale && ph.scale.assumed ? tx.measuredH(Math.round(ph.scale.H * 100)) : tx.measured);
    y += 40;
    const cL = X0 + 300, cR = X0 + 520;
    T(g, tx.thJoint, X0, y, 600, 22, MUTED, 'left', cL - X0 - 16); T(g, tx.left, cL, y, 600, 22, MUTED, 'left', cR - cL - 16);
    T(g, tx.right, cR, y, 600, 22, MUTED, 'left', X1 - 130 - cR); T(g, tx.diff, X1, y, 600, 22, MUTED, 'right', 120);
    const rows = [['shoulder', 'lShoulder', 'rShoulder'], ['elbow', 'lElbow', 'rElbow'], ['hip', 'lHip', 'rHip'], ['knee', 'lKnee', 'rKnee']];
    const has = j => j && j.cov >= 0.4 && fin(j.lo) && fin(j.hi);
    for (const [nm, l, r] of rows) {
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(X0, y + 13, W, 2);
      y += 46;
      const A = an.joints[l], B = an.joints[r];
      T(g, tx.jn[nm], X0, y, 600, 30, WHITE);
      T(g, has(A) ? `${Math.round(A.lo)}–${Math.round(A.hi)}°` : '–', cL, y, 700, 30, WHITE);
      T(g, has(B) ? `${Math.round(B.lo)}–${Math.round(B.hi)}°` : '–', cR, y, 700, 30, WHITE);
      T(g, has(A) && has(B) ? `${Math.round(Math.abs(A.range - B.range))}°` : '–', X1, y, 700, 30, ICE, 'right');
    }
    y += 26;
    const hand = ph.handMax ? Math.max(fin(ph.handMax.l) ? ph.handMax.l : -1, fin(ph.handMax.r) ? ph.handMax.r : -1) : NaN;
    const st = ph.ok ? ph.stats : null;
    const cells = [
      [tx.handTop, hand > 0 ? `${tx.num(hand, 1)} m/s` : '–'],
      [tx.leanMaxS, fin(an.leanMax) ? `${Math.round(an.leanMax)}°` : '–'],
      [tx.comSide, st && fin(st.com.side) ? `${Math.round(st.com.side)} cm` : '–'],
      [tx.footW, st && fin(st.com.foot) ? `${Math.round(st.com.foot)} cm` : '–'],
    ];
    cells.forEach(([lab, val], i) => {
      const cx = X0 + i * (W / 4);
      T(g, lab, cx, y + 24, 600, 22, MUTED, 'left', W / 4 - 12);
      T(g, val, cx, y + 70, 800, 38, WHITE, 'left', W / 4 - 12);
    });

    // B. 땅을 누르는 힘
    y = 752;
    head(y, tx.secB, tx.est);
    const gx0 = X0, gx1 = X1, gy0 = y + 22, gy1 = y + 162;
    if (!ph.ok) T(g, why, X0, y + 70, 500, 26, MUTED, 'left', W);
    else {
      const v = ph.grf.ratio, n = v.length, lo = this.gLo, hi = this.gHi;
      const Y = x => gy1 - (clamp(x, lo, hi) - lo) / (hi - lo) * (gy1 - gy0), X = i => gx0 + i / Math.max(1, n - 1) * (gx1 - gx0);
      g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      g.strokeStyle = 'rgba(244,247,248,0.4)'; g.lineWidth = 2; g.setLineDash([8, 8]);
      g.beginPath(); g.moveTo(gx0, Y(1)); g.lineTo(gx1, Y(1)); g.stroke();
      // 점선 뜻은 제목 줄 오른쪽에(선 위에 쓰면 그래프와 겹친다)
      const lg = `${tx.standLine} = ${tx.times(1)}`;
      g.font = font(600, 20); const lw = g.measureText(lg).width;
      g.beginPath(); g.moveTo(X1 - lw - 52, y - 7); g.lineTo(X1 - lw - 12, y - 7); g.stroke(); g.setLineDash([]);
      T(g, lg, X1, y, 600, 20, MUTED, 'right');
      // 반복 표시
      const ev = R.ok ? R.events : [];
      g.fillStyle = 'rgba(127,216,255,0.5)';
      for (const te of ev) { const i = (te - an.t0) * FPS; if (i >= 0 && i <= n - 1) g.fillRect(X(i) - 1, gy1 - 10, 2, 10); }
      const m = Math.floor((n - 1) * e);
      g.strokeStyle = ICE; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
      let pen = false;
      for (let i = 0; i <= m; i++) { if (!fin(v[i])) { pen = false; continue; } if (pen) g.lineTo(X(i), Y(v[i])); else { g.moveTo(X(i), Y(v[i])); pen = true; } }
      g.stroke();
      let ip = -1;
      v.forEach((x, i) => { if (fin(x) && (ip < 0 || x > v[ip])) ip = i; });
      if (ip >= 0 && e >= 1) {
        g.beginPath(); g.arc(X(ip), Y(v[ip]), 7, 0, Math.PI * 2); g.fillStyle = WHITE; g.fill();
        const lab = `${tx.peak} ${tx.times(v[ip])}${ph.grf.kg && fin(ph.grf.kg[ip]) ? ` · ${Math.round(ph.grf.kg[ip])}kg` : ''}`;
        T(g, lab, clamp(X(ip), gx0 + 150, gx1 - 150), Math.max(gy0 + 22, Y(v[ip]) - 14), 700, 22, WHITE, 'center');
      }
      const s = ph.stats.grf;
      let line = `${tx.low} ${tx.times(s.ratioMin)} · ${tx.peak} ${tx.times(s.ratioMax)}`;
      if (fin(s.kgMax)) line += ` (${kgS(s.kgMin)}–${kgS(s.kgMax)})`;
      T(g, line, X0, gy1 + 34, 600, 24, WHITE, 'left', W);
      const note = ph.toolMode === 'end' ? tx.toolEndNote : ph.toolIgnored ? tx.toolNoWeight : !ph.bodyKg ? tx.needWeight : '';
      if (note) T(g, note, X0, gy1 + 62, 500, 20, MUTED, 'left', W);
    }

    // C. 부위별 부하
    y = 1030;
    head(y, tx.secC, tx.est);
    if (!ph.ok) T(g, why, X0, y + 52, 500, 26, MUTED, 'left', W);
    else if (!ph.loads) T(g, tx.needWeight, X0, y + 52, 500, 26, MUTED, 'left', W);
    else {
      const L = ph.stats.loads;
      [[tx.shoulders, kgS(L.sh.max), `${tx.still} ${kgS(L.sh.stand)}`],
        [tx.hips, kgS(L.hips.max), `${tx.still} ${kgS(L.hips.stand)}`],
        [tx.bend, fin(L.bend.max) ? `${tx.num(L.bend.max, 0)}kg·m` : '–', tx.bendSub]].forEach(([lab, val, sub], i) => {
        const cx = X0 + i * (W / 3);
        T(g, lab, cx, y + 36, 600, 22, MUTED, 'left', W / 3 - 14);
        T(g, val, cx, y + 80, 800, 38, WHITE, 'left', W / 3 - 14);
        T(g, sub, cx, y + 106, 500, 20, MUTED, 'left', W / 3 - 14);
      });
    }

    // 회차별
    y = 1196;
    head(y, tx.perRepT, '');
    const reps = (ph.reps || []);
    if (!R.ok || !reps.length) T(g, tx.noReps, X0, y + 46, 500, 24, MUTED, 'left', W);
    else {
      const cols = [X0, X0 + 70, X0 + 250, X0 + 450, X0 + 680];
      [tx.repNo, tx.repTime, tx.handTop, tx.grfTop, tx.comSide].forEach((s, i) => T(g, s, cols[i], y + 36, 600, 20, MUTED, 'left', (cols[i + 1] || X1) - cols[i] - 10));
      const show = reps.length > 5 ? reps.slice(0, 4) : reps;
      show.forEach((r, k) => {
        const yy = y + 68 + k * 30;
        const grf = fin(r.grfKg) ? `${Math.round(r.grfKg)}kg` : fin(r.grf) ? tx.times(r.grf) : '–';
        [String(r.n), fin(r.dur) ? tx.sec(r.dur) : '–', fin(r.hand) ? `${tx.num(r.hand, 1)} m/s` : '–', grf, fin(r.side) ? `${Math.round(r.side)} cm` : '–']
          .forEach((s, i) => T(g, s, cols[i], yy, 600, 24, WHITE));
      });
      if (reps.length > 5) T(g, tx.moreReps(reps.length - 4), X0, y + 68 + 4 * 30, 500, 22, MUTED, 'left', W);
    }

    // 넣은 값 · 방법 · 밝힘
    const H = ph.scale && ph.scale.H ? Math.round(ph.scale.H * 100) : 0;
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(X0, 1440, W, 2);
    T(g, tx.inputsFmt(H, !!(ph.scale && ph.scale.assumed), ph.bodyKg || 0, ph.toolKg || 0, ph.toolMode), X0, 1482, 600, 22, WHITE, 'left', W);
    T(g, tx.method, X0, 1516, 500, 19, MUTED, 'left', W);
    T(g, `${tx.brand} · ${tx.disclaimer2}`, X0, 1548, 500, 19, MUTED, 'left', W);
    g.restore();
  }
}
