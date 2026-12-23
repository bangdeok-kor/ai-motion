// watch.js — 뒤에서 찍은 메이스벨을 읽는 동안의 그림. 영상에서 사람 둘레만 크게 잘라 보이고, 방금 읽은 관절과 손이 지나온 길을 그 위에 남긴다.
// 지어낸 움직임은 없다: 보이는 선과 세는 수는 모두 그때 읽은 값이다.
const W = 864, H = 1080, SEE = 0.5, KEEP = 12, BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]], DOTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u;

// cv = 그릴 자리 · vw × vh = 올린 영상의 크기
export function watcher(cv, vw, vh) {
  cv.width = W; cv.height = H; const x = cv.getContext('2d', { alpha: false }), least = Math.max(W / vw, H / vh); let at = null, path = [[], []], read = 0, reach = 0;
  return {
    get read() { return read; }, cut() { path = [[], []]; },   // 다른 곳으로 건너뛰었다: 길을 새로 긋는다
    draw(img, p, trail) {
      const on = i => p && p[i] && p[i][2] >= SEE, L = DOTS.filter(on); read += L.length;
      if (L.length > 7) {   // 사람이 칸 높이의 6할이 되게 서서히 다가간다
        const X = L.map(i => p[i][0] * vw), Y = L.map(i => p[i][1] * vh), y0 = Math.min(...Y), y1 = Math.max(...Y), to = [clamp(0.6 * H / Math.max(1, y1 - y0), least, 3.4 * least), (Math.min(...X) + Math.max(...X)) / 2, (y0 + y1) / 2 - 0.07 * (y1 - y0)]; reach = 0.1 * (y1 - y0); at = at ? at.map((v, i) => lerp(v, to[i], 0.07)) : to;
      }
      const [s, cx, cy] = at || [least, vw / 2, vh / 2], w = W / s, h = H / s, ox = clamp(cx - w / 2, 0, vw - w), oy = clamp(cy - h / 2, 0, vh - h), iw = (img.videoWidth || img.width) / vw, ih = (img.videoHeight || img.height) / vh, pt = q => [(q[0] * vw - ox) * s, (q[1] * vh - oy) * s];
      x.imageSmoothingQuality = 'high'; x.drawImage(img, ox * iw, oy * ih, w * iw, h * ih, 0, 0, W, H); x.fillStyle = 'rgba(13,17,24,.34)'; x.fillRect(0, 0, W, H); x.lineCap = x.lineJoin = 'round';
      // 한 장(1/30초) 사이에 몸 길이의 1할을 넘게 뛴 자리는 잘못 읽은 것이라 잇지 않는다
      if (trail) [15, 16].forEach((j, i) => { const T = path[i]; T.push(on(j) ? [p[j][0], p[j][1]] : null); if (T.length > KEEP) T.shift(); const near = k => k < T.length && T[k] && T[k - 1] && Math.hypot((T[k][0] - T[k - 1][0]) * vw, (T[k][1] - T[k - 1][1]) * vh) < reach;
        for (let a = 1; a < T.length; a++) { if (!near(a)) continue; let b = a; while (near(b + 1)) b++; if (b - a > 1) for (let k = a; k <= b; k++) { const u = k / T.length; x.strokeStyle = `rgba(99,205,246,${(0.9 * u).toFixed(2)})`; x.lineWidth = 2 + 5 * u; x.beginPath(); x.moveTo(...pt(T[k - 1])); x.lineTo(...pt(T[k])); x.stroke(); } a = b; } });
      for (const [c, z] of [['rgba(8,12,18,.5)', 10], ['#fff', 4.5]]) { x.strokeStyle = c; x.lineWidth = z; x.beginPath(); for (const [a, b] of BONES) if (on(a) && on(b)) { x.moveTo(...pt(p[a])); x.lineTo(...pt(p[b])); } x.stroke(); }
      x.fillStyle = '#fff'; for (const i of L) { x.beginPath(); x.arc(...pt(p[i]), 7, 0, 7); x.fill(); }
    },
  };
}
