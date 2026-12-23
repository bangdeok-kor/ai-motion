// draw.js — 분석 영상 위 그림 · 끝 카드 · 공유 카드 · 「호」 그림. 영상은 늘 1080×1920(릴스 · 스토리 세로 화면).
// 기조(2026-12-19 「호」): 먹색 바탕, 뼈색 가는 선, 모래색 점과 자취. 얼음빛은 80%를 넘었을 때만.
// 빨간 펜은 고칠 한 곳에만, 영상 전체에서 한 번.
import { FPS, VIS, quantile } from './metrics.js?v=10';
import { REF } from './center.js?v=10';

export const OW = 1080, OH = 1920, END_S = 4.2, CARD_W = 1080, CARD_H = 1350;
export const COL = { ink: '#0D1118', ink2: '#161C26', line: '#2A313D', bone: '#F5F2EB', soft: '#C3C5C8', mute: '#9A9FA6', sand: '#63CDF6', ice: '#8FE26C', pen: '#FF5B6B' };
const KR = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", -apple-system, BlinkMacSystemFont, Roboto, "Segoe UI", sans-serif';
const NUM = `"Barlow Condensed", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", ${KR}`;
const kr = (w, px) => `${w} ${Math.round(px)}px ${KR}`, num = (w, px) => `${w} ${Math.round(px)}px ${NUM}`;
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
const MARKS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
// 글자는 이 안에 둔다(인스타 화면의 위 · 아래 · 옆 단추에 가리지 않는 곳)
const SAFE = { x0: 110, x1: 970, y0: 250, y1: 1560 };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = q => 1 - Math.pow(1 - clamp(q, 0, 1), 3);
const fin = Number.isFinite;
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

function T(g, s, x, y, f, col, align = 'left', maxW) {
  g.font = f; g.fillStyle = col; g.textAlign = align;
  if (maxW) g.fillText(s, x, y, maxW); else g.fillText(s, x, y);
}
// 글자 사이를 띄운 영문 · 숫자(브라우저마다 letterSpacing 지원이 달라 한 자씩 놓는다)
function spaced(g, s, x, y, f, col, gap, align = 'left') {
  g.font = f; g.fillStyle = col; g.textAlign = 'left';
  const ws = [...s].map(ch => g.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + gap * (s.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  [...s].forEach((ch, i) => { g.fillText(ch, cx, y); cx += ws[i] + gap; });
}
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
// 긴 문장을 폭에 맞춰 줄로 나눈다(어절 단위, 글에 든 \n은 그대로 끊는다)
export function wrap(g, s, maxW) {
  const out = [];
  for (const para of String(s).split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const t = line ? `${line} ${w}` : w;
      if (line && g.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

// 영상을 1080×1920 안에 어떻게 놓을지: 세로 영상은 꽉 채우고(조금 잘림), 나머지는 통째로 넣고 남는 곳은 흐린 바탕.
// 가로 · 네모 영상은 box(사람이 움직인 자리, 영상 픽셀)를 주면 그쪽으로 당겨 크게 보인다(최대 2.2배)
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
      x = OW / 2 - (bx0 + bx1) / 2 * s;
      y = 975 - (by0 + by1) / 2 * s;
      x = w >= OW ? clamp(x, OW - w, 0) : (OW - w) / 2;
      y = h >= OH ? clamp(y, OH - h, 0) : clamp(y, 0, OH - h);
    }
  }
  return { cover, x, y, w: vw * s, h: vh * s };
}
// 클립 전체에서 사람이 움직인 자리(영상 픽셀). 머리 위 · 옆은 도구 자리로 넉넉히
export function personBox(an, vw, vh) {
  const xs = [], ys = [];
  for (const f of an.frames) if (f.p) for (const q of f.p) if (q[2] >= VIS) { xs.push(q[0] * vw); ys.push(q[1] * vh); }
  if (xs.length < 100) return null;
  const m = (an.torso > 0 ? an.torso : 0.25) * vh;
  return { x0: quantile(xs, 0.01) - 0.8 * m, x1: quantile(xs, 0.99) + 0.8 * m, y0: quantile(ys, 0.01) - 0.9 * m, y1: quantile(ys, 0.99) + 0.25 * m };
}

// 뼈대: 가는 뼈색 선 + 색 점
export function skeleton(g, p, M, k, dot = COL.sand) {
  const on = i => p[i][2] >= VIS, P = i => M(p[i]);
  const segs = [];
  for (const [a, b] of BONES) if (on(a) && on(b)) segs.push([P(a), P(b)]);
  if (on(0) && on(11) && on(12)) { const A = P(11), B = P(12); segs.push([[(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], P(0)]); }
  g.save();
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [col, lw] of [['rgba(0,0,0,0.38)', 7 * k], [COL.bone, 3 * k]]) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    for (const [A, B] of segs) { g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); }
    g.stroke();
  }
  for (const i of MARKS) {
    if (!on(i)) continue;
    const [x, y] = P(i);
    g.beginPath(); g.arc(x, y, 6 * k, 0, Math.PI * 2);
    g.fillStyle = dot; g.fill();
    g.lineWidth = 1.5 * k; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke();
  }
  g.restore();
}

// 손 자리(화면 비율 좌표): 한 손, 또는 두 손이 같이 잡은 도구의 가운데
export function handPt(p, name, joint = 'wrist') {
  if (!p) return null;
  const [il, ir] = joint === 'elbow' ? [13, 14] : [15, 16];
  const l = p[il][2] >= VIS ? p[il] : null, r = p[ir][2] >= VIS ? p[ir] : null;
  if (name === 'l') return l;
  if (name === 'r') return r;
  return l && r ? [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2, 1] : l || r;
}
function strokePath(g, pts, col, lw) {
  g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
  let pen = false;
  for (const q of pts) { if (!q) { pen = false; continue; } if (pen) g.lineTo(q[0], q[1]); else { g.moveTo(q[0], q[1]); pen = true; } }
  g.stroke();
}

// ---------- 「호」: 고리 안의 % + 회차마다 한 줄씩 그은 진자 자취 ----------
// 자취 한 줄 = 한 회. 그 회의 길이 본에서 벌어진 만큼 흔들리게 그린다(잰 값으로 그린 그림).
// d = { pct(없으면 null), label, big, small, reps: [벌어짐…], bad(0%가 되는 벌어짐), band(아래 영문 띠) }, q = 0~1 그려지는 정도
export function hero(g, cx, cy, S, d, q = 1) {
  const col = d.pct != null && d.pct >= 80 ? COL.ice : COL.sand, r = 52 * S, R = 176 * S;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = '#2A313D'; g.lineWidth = 1 * S; g.beginPath(); g.arc(cx, cy, r + 14 * S, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2 * S; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  const frac = (d.pct == null ? (d.frac || 0) : d.pct / 100) * ease(q);
  if (frac > 0) { g.strokeStyle = col; g.lineWidth = 2.5 * S; g.beginPath(); g.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); g.stroke(); }
  g.textBaseline = 'alphabetic';
  T(g, d.label || '', cx, cy - 20 * S, kr(500, 10.5 * S), COL.mute, 'center');
  if (d.big != null) {
    g.font = num(300, 46 * S); const w1 = g.measureText(d.big).width;
    g.font = num(300, 22 * S); const w2 = d.small ? g.measureText(d.small).width : 0;
    const x0 = cx - (w1 + w2) / 2;
    T(g, d.big, x0, cy + 18 * S, num(300, 46 * S), COL.bone);
    if (d.small) T(g, d.small, x0 + w1, cy + 18 * S, num(300, 22 * S), d.smallCol || COL.bone);
  }
  // 자취
  const reps = d.reps || [], n = reps.length, bad = d.bad || REF.def.path[1], show = Math.ceil(n * clamp(q * 1.15, 0, 1));
  for (let p = 0; p < show; p++) {
    const lv = clamp(fin(reps[p]) ? reps[p] / bad : 0.5, 0, 1), amp = (lv * 22 + 0.4) * S, e = lv * 8 * Math.sin(p * 2.7 + 1.3);
    g.strokeStyle = rgba(d.mark === p ? COL.pen : col, d.mark === p ? 0.95 : 0.22 + 0.5 * (p + 1) / n); g.lineWidth = (d.mark === p ? 1.8 : 1.2) * S;
    g.beginPath();
    for (let i = 0; i <= 44; i++) {
      const t = i / 44, a = (-40 - e + (80 + 2 * e) * t) * Math.PI / 180;
      const nz = Math.sin(t * 7 + p * 1.9 + 1.3) * 0.6 + Math.sin(t * 13.3 + p * 4.1 + 2.6) * 0.4;
      const rad = R + amp * nz * (0.6 + 0.4 * Math.sin(p * 2.3 + 1.3)), x = cx + rad * Math.sin(a), y = cy + rad * Math.cos(a);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
  }
  // 진자
  const a = (d.swing != null ? d.swing : 22) * Math.PI / 180, bx = cx + R * Math.sin(a), by = cy + R * Math.cos(a);
  g.strokeStyle = rgba(col, 0.7); g.lineWidth = 1 * S;
  g.beginPath(); g.moveTo(cx + r * Math.sin(a), cy + r * Math.cos(a)); g.lineTo(bx, by); g.stroke();
  g.fillStyle = COL.bone; g.beginPath(); g.arc(bx, by, 7 * S, 0, Math.PI * 2); g.fill();
  // 아래 영문 띠(호를 따라 한 자씩)
  if (d.band) {
    const RR = 214 * S, chars = [...d.band], step = 0.0335;
    g.font = num(500, 13 * S); g.fillStyle = rgba(COL.bone, 0.75); g.textAlign = 'center';
    chars.forEach((ch, i) => {
      const th = (i - (chars.length - 1) / 2) * step;   // 0 = 맨 아래, 왼쪽에서 오른쪽으로 읽힌다
      g.save(); g.translate(cx - RR * Math.sin(-th), cy + RR * Math.cos(th)); g.rotate(-th); g.fillText(ch, 0, 0); g.restore();
    });
  }
  g.restore();
}

// 빨간 펜을 댈 회차: 가장 벌어진 회차가 실제로 뚜렷이 벌어졌을 때만(길 점수 70 아래)
export function markOf(res) {
  const w = res.worst ? res.reps[res.worst - 1] : null;
  return w && fin(w.s) && w.s < 70 && res.n >= 4 ? w.n : 0;
}
// 「호」에 넣을 값(잰 결과 → 그림)
export function heroOf(res, tx) {
  const none = res.pct == null;
  return {
    pct: res.pct, frac: fin(res.pctRaw) ? res.pctRaw / 100 : 0, label: none ? tx.practice : tx.center,
    big: none ? String(res.n) : String(res.pct), small: none ? tx.repsUnit : '%',
    reps: res.reps.map(r => r.dev), bad: (REF[res.ex] && REF[res.ex].path ? REF[res.ex].path : REF.def.path)[1], mark: -1, band: 'STRENGTH PERFORMANCE',
  };
}

export class Painter {
  // an이 없으면(분석 전) 영상과 찾은 뼈대만 그린다. res = centering() 결과, meta = { ex, kg }
  constructor(canvas, vw, vh, an, tx, res, meta) {
    this.g = canvas.getContext('2d');
    this.vw = vw; this.vh = vh; this.an = an; this.tx = tx; this.res = res || null; this.meta = meta || {};
    const L = this.L = layout(vw, vh, an ? personBox(an, vw, vh) : null);
    this.M = q => [L.x + q[0] * L.w, L.y + q[1] * L.h];
    this.k = an && an.torso > 0 ? clamp(an.torso * L.h / 260, 0.55, 1.5) : clamp(L.h / 1500, 0.55, 1.3);
    this.s1 = Object.assign(document.createElement('canvas'), { width: 27, height: 48 });
    this.s2 = Object.assign(document.createElement('canvas'), { width: 108, height: 192 });
    this.snap = null;
    // 회차마다 손이 지나간 길(화면 좌표)을 미리 뽑아 둔다
    this.paths = [];
    if (an && res && res.ok) {
      const main = res.hands[0];
      this.hand = main.name; this.joint = main.joint;
      this.paths = main.rows.map(r => { const pts = []; for (let i = r.a; i <= r.b; i++) { const h = handPt(an.frames[i] && an.frames[i].p, main.name, main.joint); pts.push(h ? this.M(h) : null); } return pts; });
      const bad = (REF[res.ex] && REF[res.ex].path ? REF[res.ex].path : REF.def.path)[1];
      this.bad = bad;
      this.mark = markOf(res);
    }
  }
  setTexts(tx) { this.tx = tx; }

  bg(v, dim = 0) {
    const g = this.g, L = this.L;
    if (!L.cover) {
      let sw = this.vw, sh = this.vh;
      if (sw / sh > 9 / 16) sw = sh * 9 / 16; else sh = sw * 16 / 9;
      this.s1.getContext('2d').drawImage(v, (this.vw - sw) / 2, (this.vh - sh) / 2, sw, sh, 0, 0, 27, 48);
      this.s2.getContext('2d').drawImage(this.s1, 0, 0, 108, 192);
      g.imageSmoothingEnabled = true;
      g.drawImage(this.s2, 0, 0, OW, OH);
      g.fillStyle = rgba(COL.ink, 0.62); g.fillRect(0, 0, OW, OH);
    }
    g.drawImage(v, L.x, L.y, L.w, L.h);
    if (dim > 0) { g.fillStyle = rgba(COL.ink, dim); g.fillRect(0, 0, OW, OH); }
  }

  // 분석 전 미리보기
  // 읽는 동안: 돌아가는 표시 대신, 팔이 지나간 자취가 그려진다
  scan(v, p) {
    this.bg(v, 0.15);
    const T = this.trail || (this.trail = [[], []]), g = this.g;
    [[15, 13], [16, 14]].forEach(([w, e], s) => {
      const q = p && (p[w][2] >= VIS ? p[w] : p[e][2] >= VIS ? p[e] : null);
      T[s].push(q ? this.M(q) : null);
      if (T[s].length > 45) T[s].shift();
    });
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const tr of T) strokePath(g, tr, rgba(COL.sand, 0.75), 3 * this.k);
    g.restore();
    if (p) skeleton(g, p, this.M, this.k);
  }

  // t초의 뼈대(1/15초 사이는 앞뒤 장을 이어 부드럽게)
  poseAt(t) {
    const fr = this.an.frames, k = (t - this.an.t0) * FPS;
    if (!fr.length || k < 0) return null;
    const i = Math.min(fr.length - 1, Math.floor(k)), f = k - i, a = fr[i].p, b = fr[i + 1] && fr[i + 1].p;
    if (a && b && f > 0) return a.map((q, m) => [q[0] + (b[m][0] - q[0]) * f, q[1] + (b[m][1] - q[1]) * f, Math.min(q[2], b[m][2])]);
    return a || (f > 0.5 ? b : null) || null;
  }

  // 지금 몇 회째인가(0 = 첫 회 시작 전), 끝난 회차 수
  repAt(t) {
    const R = this.res ? this.res.reps : [];
    let cur = 0, done = 0;
    for (const r of R) { if (t >= r.t0) cur = r.n; if (t >= r.t1) done = r.n; }
    return { cur: cur && t < R[cur - 1].t1 ? cur : 0, done };
  }

  frame(v, t) {
    const an = this.an, g = this.g, res = this.res, tx = this.tx;
    t = clamp(t, an.t0, an.t1);
    this.bg(v, 0.2);
    const p = this.poseAt(t), ok = res && res.ok && res.reps.length;
    let zone = false, chip = '', chipPen = false;
    if (ok) {
      const { cur, done } = this.repAt(t), R = res.reps;
      // 얼음빛: 방금 끝난 두 회가 모두 80을 넘었을 때
      let run = 0;
      for (let i = done - 1; i >= 0 && fin(R[i].s) && R[i].s >= 80; i--) run++;
      zone = run >= 2;
      const col = zone ? COL.ice : COL.sand;
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      // 지나온 회차의 길(최근 6회)은 옅게
      for (let n = Math.max(1, done - 5); n <= done; n++) if (n !== this.mark) strokePath(g, this.paths[n - 1], rgba(col, 0.16 + 0.05 * (n - Math.max(1, done - 5))), 2.5 * this.k);
      // 지금 그리고 있는 회차의 길
      const pen = cur && cur === this.mark, held = !cur && done > 0 && done === this.mark && t - R[done - 1].t1 < 1.4;
      if (cur) {
        const r = R[cur - 1], f = clamp((t - r.t0) / (r.t1 - r.t0), 0, 1), pts = this.paths[cur - 1], m = Math.max(1, Math.round(f * (pts.length - 1)));
        const part = pts.slice(0, m + 1), h = handPt(p, this.hand, this.joint);
        if (h) part.push(this.M(h));
        strokePath(g, part, pen ? COL.pen : rgba(col, 0.9), (pen ? 5 : 4) * this.k);
      }
      if (this.mark && done >= this.mark) strokePath(g, this.paths[this.mark - 1], rgba(COL.pen, held || pen ? 0.95 : 0.5), (held ? 5 : 3) * this.k);
      g.restore();
      if (pen || held) { chip = tx.chipBreak; chipPen = true; }
      else if (zone) chip = run >= 3 ? tx.chipRun(run) : tx.chipSame;
      else if (done >= 2 && fin(R[done - 1].s) && R[done - 1].s >= 70) chip = tx.chipSame;
    }
    if (p) {
      skeleton(g, p, this.M, this.k, zone ? COL.ice : COL.sand);
      const h = handPt(p, this.hand || 'grip', this.joint);
      if (h) { const [x, y] = this.M(h); g.beginPath(); g.arc(x, y, 15 * this.k, 0, Math.PI * 2); g.strokeStyle = zone ? COL.ice : COL.sand; g.lineWidth = 2.5 * this.k; g.stroke(); }
    }
    // 글: 왼쪽 위 회차, 아래 한 줄
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 10;
    if (ok) {
      const { cur, done } = this.repAt(t);
      spaced(g, `${Math.max(cur, done)} / ${res.n}`, SAFE.x0, SAFE.y0 + 64, num(500, 62), zone ? COL.ice : COL.sand, 7);
    }
    g.restore();
    if (res && res.stage) this.beats(t);
    if (chip) this.chip(chip, chipPen, zone);
    this.footer();
  }

  chip(text, pen, zone) {
    const g = this.g;
    g.font = kr(pen ? 600 : 500, 36);
    const w = g.measureText(text).width + 56, h = 70, x = SAFE.x0, y = SAFE.y1 - 150;
    rr(g, x, y, w, h, h / 2);
    g.fillStyle = pen ? COL.pen : rgba(COL.ink, 0.74); g.fill();
    g.textBaseline = 'middle';
    T(g, text, x + 28, y + h / 2 + 2, kr(pen ? 600 : 500, 36), pen ? '#FFFFFF' : zone ? COL.ice : COL.bone);
    g.textBaseline = 'alphabetic';
  }

  // 북소리에 맞춰 찍은 영상: 박마다 작은 점이 켜진다(맞은 회차는 뼈색, 어긋난 회차는 흐리게)
  beats(t) {
    const g = this.g, st = this.res.stage, P = st.rep, x1 = SAFE.x1, y = SAFE.y0 + 44;
    const j = Math.floor((t - st.m0) / P), into = (t - st.m0) - j * P;
    for (let i = 0; i < 4; i++) {
      g.beginPath(); g.arc(x1 - 22 - (3 - i) * 44, y, 9, 0, Math.PI * 2);
      const on = ((j % 4) + 4) % 4 === i;
      g.fillStyle = on ? rgba(COL.bone, clamp(1 - into / Math.min(0.5, P), 0.35, 1)) : rgba(COL.bone, 0.22); g.fill();
    }
  }

  footer() {
    const g = this.g;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8;
    T(g, this.tx.footer, SAFE.x0, SAFE.y1 - 34, kr(400, 22), rgba(COL.bone, 0.72));
    g.restore();
  }

  // 공유 카드 · 끝 카드에 넣을 한 장(뼈대 없는 밝은 장면)
  makeSnap(v) {
    const c = Object.assign(document.createElement('canvas'), { width: CARD_W, height: 810 });
    const g = c.getContext('2d'), L = this.L;
    // 사람이 있는 자리를 가운데로: 1080×1920 배치에서 가운데 810 높이를 떼어 낸다
    const box = this.an ? personBox(this.an, this.vw, this.vh) : null;
    let cy = OH / 2;
    if (box) cy = clamp(L.y + (box.y0 + box.y1) / 2 * (L.h / this.vh), 405, OH - 405);
    g.fillStyle = COL.ink; g.fillRect(0, 0, CARD_W, 810);
    g.drawImage(v, L.x, L.y - (cy - 405), L.w, L.h);
    this.snap = c;
  }

  heroData(q) { return { ...heroOf(this.res, this.tx), swing: 22 + 16 * Math.cos(q * 5) * Math.pow(1 - clamp(q, 0, 1), 2) }; }

  // 끝 카드: 먹색 판이 아래에서 올라와 호 · % · 셋 · 「다음엔 이것 하나」를 보여 준다
  ending(v, e) {
    const g = this.g, res = this.res, tx = this.tx, q = ease(e / 0.7), H = 1330, y0 = OH - H * q;
    this.bg(v, 0.2 + 0.35 * q);
    g.fillStyle = COL.ink; rr(g, 0, y0, OW, H + 80, 54); g.fill();
    if (!res || !res.ok) return;
    const d = clamp((e - 0.35) / 1.4, 0, 1);
    hero(g, OW / 2, y0 + 250, 2.35, this.heroData(d), d);
    let y = y0 + 800;
    const bars = [['axis', tx.axis], ['path', tx.path], ['rhythm', tx.rhythm]];
    const low = res.fix && res.fix.low;
    bars.forEach(([k, name], i) => {
      const s = res.comp[k].s, yy = y + i * 64, a = clamp((e - 0.9 - i * 0.15) / 0.6, 0, 1);
      T(g, name, SAFE.x0, yy + 10, kr(500, 32), COL.bone);
      g.fillStyle = '#2A313D'; g.fillRect(SAFE.x0 + 130, yy - 2, 600, 3);
      if (fin(s)) { g.fillStyle = k === low ? COL.pen : s >= 0.8 ? COL.ice : COL.sand; rr(g, SAFE.x0 + 130, yy - 4, Math.max(6, 600 * s * ease(a)), 7, 3.5); g.fill(); }
      T(g, fin(s) ? String(Math.round(s * 100)) : '–', SAFE.x1, yy + 12, num(300, 40), COL.soft, 'right');
    });
    y += 64 * 3 + 30;
    g.fillStyle = COL.line; g.fillRect(SAFE.x0, y, SAFE.x1 - SAFE.x0, 2);
    const fa = clamp((e - 1.5) / 0.5, 0, 1);
    g.save(); g.globalAlpha = fa;
    T(g, tx.nextOne, SAFE.x0, y + 56, kr(500, 26), COL.sand);
    g.font = kr(500, 38);
    wrap(g, tx.fixText(res.fix), SAFE.x1 - SAFE.x0).slice(0, 3).forEach((ln, i) => T(g, ln, SAFE.x0, y + 112 + i * 54, kr(500, 38), COL.bone));
    g.restore();
    T(g, `${tx.credit}  ·  ${tx.brand}`, OW / 2, OH - 368, kr(400, 22), '#7C828B', 'center');
  }

  // 공유 카드(1080×1350): 실제 영상은 밝게 위에, 숫자는 아래 먹색 띠에
  card(g) {
    const res = this.res, tx = this.tx, m = this.meta;
    g.fillStyle = COL.ink; g.fillRect(0, 0, CARD_W, CARD_H);
    if (this.snap) g.drawImage(this.snap, 0, 0);
    const y0 = 810;
    g.fillStyle = COL.ink; g.fillRect(0, y0, CARD_W, CARD_H - y0);
    if (!res || !res.ok) return;
    const col = res.pct != null && res.pct >= 80 ? COL.ice : COL.sand;
    // 작은 호 한 줄과 진자
    g.strokeStyle = rgba(col, 0.9); g.lineWidth = 3; g.beginPath();
    g.moveTo(90, y0 + 70); g.quadraticCurveTo(CARD_W / 2, y0 + 190, CARD_W - 90, y0 + 70); g.stroke();
    const f = clamp((res.pct == null ? 50 : res.pct) / 100, 0.06, 0.94), bx = 90 + (CARD_W - 180) * f, by = y0 + 70 + 120 * 2 * f * (1 - f);
    g.fillStyle = COL.bone; g.beginPath(); g.arc(bx, by, 15, 0, Math.PI * 2); g.fill();
    g.textBaseline = 'alphabetic';
    const big = res.pct == null ? String(res.n) : String(res.pct), small = res.pct == null ? tx.repsUnit : '%';
    T(g, big, 90, y0 + 350, num(300, 190), COL.bone);
    g.font = num(300, 190); const w = g.measureText(big).width;
    T(g, small, 96 + w, y0 + 350, num(300, 88), COL.bone);
    g.font = num(300, 88); const w2 = g.measureText(small).width;
    T(g, res.pct == null ? tx.practice : tx.center, 96 + w + w2 + 26, y0 + 350, kr(500, 40), COL.mute);
    T(g, tx.cardLine(m.ex, m.kg, res.n), 90, y0 + 420, kr(500, 38), COL.soft, 'left', CARD_W - 180);
    T(g, `${tx.brand}  ·  ${tx.credit}`, 90, y0 + 486, kr(400, 26), '#7C828B', 'left', CARD_W - 180);
  }
}

// 한 회씩 보기: 가운데 길(뼈색) 위에 가장 같은 회(모래)와 가장 벌어진 회(빨간 펜)를 겹친다. 어깨 가운데가 + 표시
export function repsPlot(g, W, H, res) {
  g.clearRect(0, 0, W, H);
  const main = res && res.hands && res.hands[0];
  if (!main || !main.tmpl) return;
  const rows = main.rows.filter(r => r.pts), all = [main.tmpl, ...rows.map(r => r.pts)].flat();
  const xs = all.map(q => q[0]), ys = all.map(q => q[1]);   // 길에 맞춰 크게 그린다(어깨 가운데 +는 그림 안에 들어올 때만)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 46;
  const k = Math.min((W - 2 * pad) / Math.max(0.01, x1 - x0), (H - 2 * pad) / Math.max(0.01, y1 - y0));
  const ox = (W - (x1 - x0) * k) / 2 - x0 * k, oy = (H - (y1 - y0) * k) / 2 - y0 * k;
  const M = q => [ox + q[0] * k, oy + q[1] * k];
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const r of rows) strokePath(g, r.pts.map(M), rgba(COL.bone, 0.09), 2);
  strokePath(g, main.tmpl.map(M), rgba(COL.bone, 0.6), 2);
  const row = n => (n ? main.rows[n - 1] : null), b = row(res.best), w = row(res.worst);
  if (w && w.pts && res.worst !== res.best) strokePath(g, w.pts.map(M), COL.pen, 4);
  if (b && b.pts) strokePath(g, b.pts.map(M), COL.sand, 4);
  const [cx, cy] = M([0, 0]);
  if (cx < 12 || cx > W - 12 || cy < 12 || cy > H - 12) { g.restore(); return; }
  g.strokeStyle = COL.mute; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 9, cy); g.lineTo(cx + 9, cy); g.moveTo(cx, cy - 9); g.lineTo(cx, cy + 9); g.stroke();
  g.restore();
}

// 지난 기록: 같은 조건의 중심화 %를 찍은 순서대로. 80% 선은 얼음빛
export function logPlot(g, W, H, rows, mark = 80) {   // mark: 얼음빛으로 바뀌는 자리(0이면 긋지 않는다)
  g.clearRect(0, 0, W, H);
  const L = 64, R = W - 30, T = 30, B = H - 44, Y = v => B - (B - T) * v / 100, n = rows.length;
  g.textBaseline = 'middle';
  for (const v of [0, 50, 100]) { g.fillStyle = COL.line; g.fillRect(L, Y(v), R - L, 1.5); T2(g, String(v), L - 12, Y(v), num(300, 24), COL.mute, 'right'); }
  if (mark) { g.fillStyle = rgba(COL.ice, 0.6); g.fillRect(L, Y(mark), R - L, 1.5); T2(g, String(mark), L - 12, Y(mark), num(300, 24), COL.ice, 'right'); }
  const X = i => (n <= 1 ? (L + R) / 2 : L + 14 + (R - L - 28) * i / (n - 1));
  const pts = rows.map((r, i) => (r.pct == null ? null : [X(i), Y(r.pct), r.pct]));
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  strokePath(g, pts, rgba(COL.sand, 0.8), 2.5);
  pts.forEach((q, i) => {
    if (!q) { g.fillStyle = COL.line; g.beginPath(); g.arc(X(i), B, 4, 0, Math.PI * 2); g.fill(); return; }
    g.fillStyle = mark && q[2] >= mark ? COL.ice : COL.sand; g.beginPath(); g.arc(q[0], q[1], i === n - 1 ? 9 : 6, 0, Math.PI * 2); g.fill();
  });
  g.restore();
  g.textBaseline = 'alphabetic';
}
function T2(g, s, x, y, f, col, align) { g.font = f; g.fillStyle = col; g.textAlign = align; g.fillText(s, x, y); }
