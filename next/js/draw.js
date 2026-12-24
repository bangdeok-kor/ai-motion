// draw.js — 지난 기록 그래프.

const COL = { line: '#2A313D', bone: '#F5F2EB', mute: '#9A9FA6', sand: '#63CDF6', ice: '#8FE26C' };
const KR = '"AIM KR", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", -apple-system, BlinkMacSystemFont, Roboto, "Segoe UI", sans-serif';
const NUM = `"Barlow Condensed", "Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", ${KR}`;
const num = (w, px) => `${w} ${Math.round(px)}px ${NUM}`;
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;

function strokePath(g, pts, col, lw) {
  g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
  let pen = false;
  for (const q of pts) { if (!q) { pen = false; continue; } if (pen) g.lineTo(q[0], q[1]); else { g.moveTo(q[0], q[1]); pen = true; } }
  g.stroke();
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
