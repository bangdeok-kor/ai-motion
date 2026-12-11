// draw.js — 분석 화면 · 기록 카드 그리기. 결과는 늘 1080×1920(릴스 · 스토리 세로 화면).
// 기조: 흰 모션캡처 선 + 흰 표지 점(검은 테두리), 강조는 얼음 파랑 한 색.
import { FPS, JOINTS, leanOf, quantile } from './metrics.js';

export const OW = 1080, OH = 1920;
const ICE = '#7FD8FF', INK = '#0B0D10', WHITE = '#F4F7F8', MUTED = '#9AA8B1';
const FONT = '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", Roboto, "Segoe UI", sans-serif';
const font = (w, px) => `${w} ${Math.round(px)}px ${FONT}`;
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
const MARKS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const VIS = 0.5;
// 글자 · 숫자는 이 안에 둔다(인스타 화면의 위 · 아래 · 옆 단추에 가리지 않는 곳)
const SAFE = { x0: 110, x1: 970, y0: 250, y1: 1560 };

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = q => 1 - Math.pow(1 - clamp(q, 0, 1), 3);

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
    if (p) {
      trails(g, an.frames, an.t0, t, this.M, this.k, p);
      skeleton(g, p, this.M, this.k);
      if (an.focus) deg = arc(g, p, an.focus, this.M, this.k);
    }
    this.panel(t, deg, p);
    this.footer();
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
    ]).concat(focus ? [[tx.joint[focus], deg == null ? '–' : `${Math.round(deg)}°`, R.ok ? WHITE : ICE, 1]] : []);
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
      skeleton(g, p, M, k);
      if (this.an.focus) arc(g, p, this.an.focus, M, k);
    }
    this.snap = c;
    return c;
  }

  // 기록 카드. q = 0~1, 숫자가 올라가고 막대가 자라는 정도
  card(g, q = 1) {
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

  // 영상 끝에 붙는 3초: 마지막 장면에서 기록 카드로 넘어가며 숫자가 올라간다
  ending(v, e) {
    const g = this.g, f = clamp(e / 0.45, 0, 1);
    if (f < 1) this.frame(v, this.an.t1);
    g.save(); g.globalAlpha = f; this.card(g, clamp((e - 0.25) / 1.0, 0, 1)); g.restore();
  }
}
