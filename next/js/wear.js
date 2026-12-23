// wear.js — 올린 영상에서 옷 · 살 · 머리카락 · 신발의 색을 떠서 돌려 보는 몸에 입힌다. 남기는 것은 색 일곱 개뿐이고 사진은 남기지 않는다.
// 그늘이 져서 까맣게만 보이거나 색이 믿을 만하지 않으면 정해 둔 색(figure.js의 WEAR)을 쓴다.
import { WEAR } from './figure.js?v=9';
const mid = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), med = a => a.sort((x, y) => x - y)[a.length >> 1];
// 살빛인가: 붉은 쪽이 푸른 쪽보다 뚜렷이 밝고, 지나치게 짙지 않다
const skin = c => { const m = Math.max(...c); return m > 0.12 && c[0] >= c[1] && c[1] >= c[2] * 0.92 && (c[0] - c[2]) / m > 0.07 && (c[0] - c[2]) / m < 0.6; };

export function wearer(video) {
  const H = 360, W = Math.max(2, Math.round(video.w / video.h * H)), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d', { willReadFrequently: true }), bag = Array.from({ length: 7 }, () => []);
  return {
    // v = 지금 k번째 장에 가 있는 영상
    add(v, A, k) {
      g.drawImage(v, 0, 0, W, H); const P = A.P[k], put = (i, p) => { const X = Math.round(p[0] * H), Y = Math.round(p[1] * H); if (X < 2 || Y < 2 || X > W - 3 || Y > H - 3) return; const d = g.getImageData(X - 1, Y - 1, 3, 3).data, o = [0, 0, 0]; for (let q = 0; q < 36; q += 4) for (let j = 0; j < 3; j++) o[j] += d[q + j] / 2295; bag[i].push(o); };
      for (const u of [0.28, 0.72]) for (const w of [0.3, 0.5]) put(0, mid(mid(P[11], P[12], u), mid(P[23], P[24], u), w));
      for (const [h, n, a, e, w] of [[23, 25, 27, 13, 15], [24, 26, 28, 14, 16]]) { put(1, mid(P[h], P[n], 0.3)); put(3, mid(P[n], P[a], 0.45)); put(5, mid(P[n], P[a], 1.1)); if (!A.arm || A.arm[e][k] > 0.5) { put(2, mid(P[e], P[w], 0.45)); put(6, P[w]); } }
      put(4, A.head[k]);
    },
    done() {
      const raw = bag.map(b => (b.length > 4 ? [0, 1, 2].map(j => med(b.map(o => o[j]))) : null)); c.width = c.height = 1; if (!raw[0] || !raw[1]) return null;
      const top = Math.max(...raw.filter(Boolean).map(lum)); if (top < 0.1) return null; const gain = Math.min(2.6, Math.max(1, 0.72 / top)), C = raw.map((o, i) => (o ? o.map(q => 0.1 + 0.9 * Math.pow(Math.min(1, q * gain), 0.66)) : WEAR[i]));   // 어두운 바탕에 묻히지 않게 밝기만 들어 올린다. 색감과 밝고 어두운 차례는 그대로다
      const flesh = [2, 3, 6].find(i => raw[i] && skin(C[i])), S = flesh == null ? WEAR[6] : C[flesh]; C[6] = S;
      for (const [i, j] of [[2, 0], [3, 1]]) if (!skin(C[i]) && far(C[i], C[j]) > 0.16) C[i] = S;   // 살빛도 아니고 옷과도 다르면 배경을 뜬 것이다
      if (Math.max(...C[5]) - Math.min(...C[5]) > 0.3) C[5] = WEAR[5];
      return C.map(o => o.map(q => Math.round(q * 1000) / 1000));
    },
  };
}
