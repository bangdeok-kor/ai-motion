// fixpic.js — 「다음 세트에는 이것 하나」 카드의 그림. 올린 영상에서 그 순간 한 장을 떠서, 벗어난 것 하나만 그 위에 그린다.
// 폭은 같은 방향으로 돈 가장 넓은 스윙(흰색)과 고칠 스윙(점검 색)을 겹쳐, 속도 · 박자는 스윙마다 막대로, 나머지는 잰 곳(점검 색)과 목표(초록)를 보인다. 숫자는 모두 리포트에 나오는 그 값이다.
// fixPlan = 무엇을 어느 장에 어떤 눈금으로 · grab = 영상 요소에서 그 장을 떠 두기 · paint = 그리기(말이 바뀌면 이것만 다시)
import { LIMIT, handAt, worstOf } from './grade.js?v=14';
import { FILM, PAGE } from './words.js?v=14';
import { drawOrbit } from './orbit.js?v=14';
import { haftOf } from './solid.js?v=14';
export const FW = 1040, FH = 780;
const TONE = ['#FF5B6B', '#FFB43C', '#8FE26C'], GOOD = TONE[2], BONE = '#F5F2EB', LEFT = 0.37 * FW, BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PT = '"AIM KR","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, span = (r, n) => Array.from({ length: Math.min(r.b, n) - r.a }, (_, i) => r.a + i);

export function fixPlan({ q, S }, video) {
  const A = S.A, r = worstOf({ q, S }), c = r.c[q], n = A.n, two = q === 'width' || q === 'speed', cm = 0.01 / A.sc, ks = span(r, n);
  const top = L => L.reduce((a, o) => (!a || o.c[q].v > a.c[q].v ? o : a), null), all = two ? S.reps.filter(o => o.full && o.c[q].s != null) : [], best = (q === 'width' && top(all.filter(o => o.dir === r.dir && o !== r))) || top(all);   // 방향이 다른 스윙끼리 겹치면 좌우가 뒤집혀 견줄 수 없다
  // 머리: 방망이 끝이 골반에서 가장 멀리 간 장 · 느려진 시간: 느려진 구간의 가운데 · 폭 · 속도 · 박자: 가장 낮은 순간
  const side = k => Math.abs(A.ball[k][0] - A.hip[k][0]), k = q === 'head' ? ks.reduce((a, i) => (side(i) > side(a) ? i : a)) : q === 'pause' ? clamp(Math.round((c.from + c.k) / 2), 0, n - 1) : two || q === 'tempo' ? r.k : c.k;
  // 볼 칸: 무엇이 들어와야 하나
  const X = [], Y = [], put = (p, d = 0) => { X.push(p[0] - d, p[0] + d); Y.push(p[1] - d, p[1] + d); }, P = A.P[k], up = q === 'elbow' || q === 'hands';
  if (two || q === 'pause') { for (const o of [r, best].filter(Boolean)) for (const i of span(o, n)) put(A.ball[i], 1.2 * A.R); } else if (up) { for (const j of [11, 12, 13, 14, 15, 16]) put(P[j], 8 * cm); put(A.head[k], 16 * cm); put([A.sho[k][0], lerp(A.sho[k][1], A.hip[k][1], 0.55)], 0); } else if (q === 'hips') { for (const i of ks) put(A.hip[i], 34 * cm); put(A.sho[k], 24 * cm); put(A.head[k], 14 * cm); put([A.hip[k][0], A.hip[k][1] + 44 * cm]); } else { put(A.ball[k], 1.4 * A.R); for (const j of [13, 14]) put(P[j], 6 * cm); put(A.head[k], 18 * cm); put(q === 'head' ? A.hip[k] : A.ank[k], 8 * cm); }
  const x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), foot = q === 'width' ? 128 : 26, z = Math.min((FW - LEFT - 34) / (x1 - x0), (FH - 26 - foot) / (y1 - y0), 2.6 * video.h);   // z = 영상 높이 1이 그림의 몇 눈금인가
  const ox = (LEFT + FW - 34) / 2 + 6 - (x0 + x1) / 2 * z, oy = (26 + FH - foot) / 2 - (y0 + y1) / 2 * z;
  return { key: `${S.src}|${q}|${k}`, q, S, r, best, k, z, w: video.w / video.h * z, h: z, pr: p => [p[0] * z + ox, p[1] * z + oy], ox, oy, low: y1 * z + oy };
}
// 그 장을 떠 둔다. 영상 요소가 이미 그 장에 가 있어야 한다. 영상 밖은 짙은 바탕으로 녹인다
export function grab({ ox, oy, w, h }, v) {
  const c = Object.assign(document.createElement('canvas'), { width: FW, height: FH }), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(v, ox, oy, w, h);
  const edge = (a, b, vert) => { if (Math.abs(a - b) < 1) return; const q = vert ? x.createLinearGradient(0, a, 0, b) : x.createLinearGradient(a, 0, b, 0); q.addColorStop(0, 'rgba(13,17,24,1)'); q.addColorStop(1, 'rgba(13,17,24,0)'); x.fillStyle = q; vert ? x.fillRect(0, Math.min(a, b) - 1, FW, Math.abs(a - b) + 2) : x.fillRect(Math.min(a, b) - 1, 0, Math.abs(a - b) + 2, FH); };
  if (ox > 0) edge(ox - 1, ox + 60); if (ox + w < FW) edge(ox + w + 1, ox + w - 60); if (oy > 0) edge(oy - 1, oy + 60, 1); if (oy + h < FH) edge(oy + h + 1, oy + h - 60, 1); return c;
}

export function paint(cv, plan, still, { lang = 'ko' } = {}) {
  const { q, S, r, best, k, z, pr } = plan, A = S.A, Q = S.Q, T = FILM[lang] || FILM.en, W = (PAGE[lang] || PAGE.en).pic, c = r.c[q], tone = TONE[c.s ?? 1], cm = 0.01 / A.sc * z, x = (cv.width = FW, cv.height = FH, cv.getContext('2d', { alpha: false })), loc = s => (lang === 'es' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s);
  x.fillStyle = '#0D1118'; x.fillRect(0, 0, FW, FH); x.lineCap = x.lineJoin = 'round';
  if (still) { x.drawImage(still, 0, 0); x.fillStyle = 'rgba(13,17,24,.24)'; x.fillRect(0, 0, FW, FH); }
  else if (Q) { const g = x.createRadialGradient(0.68 * FW, 0.45 * FH, 40, 0.68 * FW, 0.45 * FH, 640); g.addColorStop(0, '#26303D'); g.addColorStop(1, '#0D1118'); x.fillStyle = g; x.fillRect(0, 0, FW, FH); drawOrbit(x, Q, k, { rect: [0, 0, FW, FH], view: { u0: pr([Q.cx, 0.5])[0], v0: pr([0, 0.5])[1], px: z / A.sc }, cam: { dist: Q.D }, q: 1, R: A.R * A.sc, only: true, floor: 0.5 }); x.fillStyle = 'rgba(13,17,24,.18)'; x.fillRect(0, 0, FW, FH); }
  else return false;
  { const e = 0.64 * FW, g = x.createLinearGradient(0, 0, e, 0); for (let i = 0; i <= 12; i++) { const u = i / 12; g.addColorStop(u, `rgba(13,17,24,${(0.97 * (1 - u * u * u * (u * (6 * u - 15) + 10))).toFixed(3)})`); } x.fillStyle = g; x.fillRect(0, 0, e, FH); }
  // 도구: 어두운 테두리를 두른 선 · 점 · 글
  const ln = (pts, col, w, dash) => { x.save(); for (const [cc, ww] of [['rgba(6,9,14,.62)', w + 5], [col, w]]) { x.strokeStyle = cc; x.lineWidth = ww; if (dash) x.setLineDash(dash); x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.stroke(); } x.restore(); }, dot = (p, rr, col) => { x.beginPath(); x.arc(...p, rr + 3, 0, 7); x.fillStyle = 'rgba(6,9,14,.7)'; x.fill(); x.beginPath(); x.arc(...p, rr, 0, 7); x.fillStyle = col; x.fill(); };
  const font = (t, s, wt) => { x.font = /[가-힣]/.test(t) ? `${wt >= 700 ? 700 : 600} ${Math.round(s * 0.88)}px ${PT}` : `${wt} ${s}px ${BC}`; }, say = (t, X, Y, s, wt, col, al = 'left', max = 0) => { let v = s; font(t, v, wt); while (max && x.measureText(t).width > max && v > s * 0.6) font(t, --v, wt); x.textAlign = al; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(9,12,18,.8)'; x.lineWidth = Math.max(4, v * 0.13); x.strokeText(t, X, Y); x.fillStyle = col; x.fillText(t, X, Y); return x.measureText(t).width; };
  const way = (a, b) => { const o = []; for (let i = a; i < Math.min(b, A.n) - 1; i++) { const p = [i - 1, i, i + 1, i + 2].map(j => pr(A.ball[clamp(j, 0, A.n - 1)])); for (let j = 0; j < 3; j++) { const t = j / 3, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(d => 0.5 * (2 * p[1][d] + (p[2][d] - p[0][d]) * t + (2 * p[0][d] - 5 * p[1][d] + 4 * p[2][d] - p[3][d]) * t2 + (3 * p[1][d] - p[0][d] - 3 * p[2][d] + p[3][d]) * t3))); } } o.push(pr(A.ball[Math.min(b, A.n) - 1])); return o; };
  const ruler = (xa, xb, y, col, w = 6) => { ln([[xa, y - 13], [xa, y + 13]], col, w); ln([[xb, y - 13], [xb, y + 13]], col, w); ln([[xa, y], [xb, y]], col, w); }, level = (y, col) => ln([[LEFT + 26, y], [FW - 30, y]], col, 4, [14, 12]), tags = list => { const pts = [[12, 11], [11, 13], [13, 15], [12, 14], [14, 16]].flatMap(([a, b]) => Array.from({ length: 9 }, (_, i) => [0, 1].map(d => lerp(P(a)[d], P(b)[d], i / 8)))), y = list[0][0], near = c => Math.min(...pts.map(p => Math.hypot(Math.max(0, Math.abs(p[0] - c) - 80), Math.max(0, Math.abs(p[1] - y) - 50)))), left = near(LEFT + 110) >= near(FW - 114); for (const [Y, col, t, under] of list) say(t, left ? LEFT + 30 : FW - 34, under ? Y + 39 : Y - 13, 34, 600, col, left ? 'left' : 'right'); }, P = j => pr(A.P[k][j]), bones = (list, col, w = 7) => { for (const [a, b] of list) ln([P(a), P(b)], col, w); for (const j of new Set(list.flat())) dot(P(j), 7, '#fff'); };
  // 왼쪽 글: 몇 번째 스윙 · 잰 값(점검 색) · 견준 값
  const M = 40, left = (big, unit, ref, col = tone) => { const mid = FH / 2 + (ref ? -6 : 22); say(T.nth(S.reps.indexOf(r) + 1), M, mid - 84, 40, 600, BONE, 'left', LEFT - M); if (big) { let s = 128; font(big, s, 700); while (x.measureText(big).width > LEFT - M - (unit ? 62 : 0) && s > 60) font(big, --s, 700); const w = say(big, M - 4, mid + 22, s, 700, col); if (unit) say(unit, M + w + 6, mid + 22, 50, 600, col); } if (ref) { ln([[M + 2, mid + 82], [M + 34, mid + 82]], ref[2] || BONE, 7); say(ref[0], M + 48, mid + 94, 36, 600, BONE, 'left', LEFT - M - 40); say(ref[1], M + 48, mid + 142, 46, 700, BONE, 'left', LEFT - M - 40); } }, n0 = v => String(Math.round(v)), n1 = v => loc(v.toFixed(1)), n2 = v => loc(v.toFixed(2)), nth = o => T.nth(S.reps.indexOf(o) + 1);
  // 스윙마다 막대 하나. ok = 목표 구간(초록 띠) · line = 견줄 값(흰 선)
  const bars = (L, val, fmt, ok, line) => {
    const top = Math.max(...L.map(val), line, ok[0]) * 1.06, xa = LEFT + 34, xb = FW - 112, yb = FH - 96, hh = FH - 236, w = (xb - xa) / L.length, Y = v => yb - hh * v / top; x.fillStyle = 'rgba(13,17,24,.6)'; x.fillRect(0, 0, FW, FH);
    L.forEach((o, i) => { const X = xa + i * w, v = val(o), g = Math.min(9, w * 0.12); x.fillStyle = o === r ? tone : 'rgba(245,242,235,.42)'; x.beginPath(); x.roundRect ? x.roundRect(X + g, Y(v), w - 2 * g, yb - Y(v), [8, 8, 0, 0]) : x.rect(X + g, Y(v), w - 2 * g, yb - Y(v)); x.fill(); });
    x.fillStyle = 'rgba(143,226,108,.24)'; x.fillRect(xa, Y(ok[1]), xb - xa, Y(ok[0]) - Y(ok[1])); say(W.goal, xb + 14, (Y(ok[0]) + Y(ok[1])) / 2 + 12, 34, 600, GOOD, 'left', FW - xb - 20); ln([[xa, Y(line)], [xb, Y(line)]], BONE, 4);
    L.forEach((o, i) => { const X = xa + (i + 0.5) * w; if (w > 62 || o === r) say(fmt(val(o)), X, yb - 20, 42, 700, BONE, 'center', w > 62 ? w - 24 : 0); say(String(S.reps.indexOf(o) + 1), X, yb + 50, 40, 600, o === r ? tone : BONE, 'center', w - 2); });
  };
  if (q === 'width') {
    // 고칠 스윙의 자 양옆에 목표까지 모자란 만큼을 초록으로 잇는다
    const ends = o => { const xs = span(o, A.n).map(i => pr(A.ball[i])[0]); return [Math.min(...xs), Math.max(...xs)]; }, y = Math.min(FH - 84, plan.low + 26), [a, b] = ends(r), goal = S.G.med.wide * LIMIT.width[0], g = goal * cm / 2, m = (a + b) / 2;
    ln(way(best.a, best.b), BONE, 7); ln(way(r.a, r.b), tone, 8); ruler(...ends(best), y, BONE); if (g > (b - a) / 2 + 4) { ln([[m - g, y + 46], [m + g, y + 46]], GOOD, 6, [3, 11]); for (const X of [m - g, m + g]) ln([[X, y + 33], [X, y + 59]], GOOD, 6); } ruler(a, b, y + 46, tone);
    say(`${W.goal} ${n0(goal)} cm`, Math.min(m - g, a) - 18, y + 59, 36, 600, GOOD, 'right'); left(n0(c.v), 'cm', [best.c.width.v >= S.G.med.wide - 0.01 ? W.wide : W.same(S.reps.indexOf(best) + 1), `${n0(best.c.width.v)} cm`]);
  } else if (q === 'speed') { const hi = S.G.med.speed; bars(S.reps.filter(o => o.c.speed.s != null), o => o.c.speed.v, n1, [hi * LIMIT.speed[0], hi], hi); left(n1(c.v), 'm/s', [W.fast, `${n1(hi)} m/s`]); } else if (q === 'elbow') {
    const drop = ([s, e]) => A.P[k][s][1] - A.P[k][e][1], seen = [[11, 13, 15], [12, 14, 16]].filter(([, e]) => !A.arm?.[e] || A.arm[e][k] > 0.5), arm = (seen.length ? seen : [[11, 13, 15]]).reduce((a, b) => (drop(b) < drop(a) ? b : a)), sy = P(arm[0])[1];
    level(sy, 'rgba(245,242,235,.75)'); level(sy - LIMIT.elbow[0] * cm, GOOD); bones([[11, 12], [11, 13], [13, 15], [12, 14], [14, 16]], BONE, 6); bones([[arm[0], arm[1]], [arm[1], arm[2]]], tone, 9); dot(P(arm[1]), 13, tone); tags([[sy, BONE, W.sho, true], [sy - LIMIT.elbow[0] * cm, GOOD, W.goal]]); left(`${c.v < 0 ? '−' : '+'}${n0(Math.abs(c.v))}`, 'cm');
  } else if (q === 'hands') {
    const ey = pr((A.ear || A.head)[k])[1]; level(ey, 'rgba(245,242,235,.75)'); level(ey + LIMIT.hands[0] * cm, GOOD); bones([[11, 12], [11, 13], [13, 15], [12, 14], [14, 16]], BONE, 6); dot(pr([haftOf(A)[k][0], A.grip[k][1]]), 17, tone); tags([[ey, BONE, W.ear], [ey + LIMIT.hands[0] * cm, GOOD, W.goal, true]]); left([T.neck, T.ears, T.high][handAt(c.v)], '');
  } else if (q === 'head') {
    const b = pr(A.ball[k]), h = pr(A.head[k]), hx = pr(A.hip[k])[0], s = Math.sign(b[0] - hx) || 1, rr = 13 * cm, arrow = (p, d, col) => { const e = [p[0] + d, p[1]], u = Math.sign(d); ln([p, e], col, 9); ln([[e[0] - 22 * u, e[1] - 18], e, [e[0] - 22 * u, e[1] + 18]], col, 9); };
    ln([[hx, h[1] - 1.7 * rr], [hx, pr(A.hip[k])[1]]], 'rgba(245,242,235,.7)', 4, [4, 14]); x.lineWidth = 8; x.strokeStyle = tone; x.beginPath(); x.arc(...h, rr, 0, 7); x.stroke(); arrow([h[0] - s * (rr + 14), h[1]], -s * 92, GOOD); x.strokeStyle = '#63CDF6'; x.lineWidth = 7; x.beginPath(); x.arc(...b, 1.15 * A.R * z, 0, 7); x.stroke(); left('', ''); say(W.goal, h[0] - s * (rr + 60), h[1] - 34, 34, 600, GOOD, 'center');
  } else if (q === 'hips') {
    const xs = span(r, A.n).map(i => pr(A.hip[i])[0]), a = Math.min(...xs), b = Math.max(...xs), y = pr(A.hip[k])[1], m = (a + b) / 2, g = LIMIT.hips[0] * cm / 2; for (const X of [a, b]) ln([[X, y - 40 * cm], [X, y + 26 * cm]], tone, 4, [12, 12]); bones([[11, 12], [11, 23], [12, 24], [23, 24]], BONE, 6); ruler(a, b, y + 26 * cm + 16, tone, 8); ruler(m - g, m + g, y + 26 * cm + 70, GOOD, 6); say(W.goal, m + g + 16, y + 26 * cm + 82, 34, 600, GOOD); left(n0(c.v), 'cm');
  } else if (q === 'pause') {
    ln(way(r.a, r.b), 'rgba(245,242,235,.8)', 5); ln(way(clamp(c.from, 0, A.n - 2), clamp(c.k + 1, 2, A.n)), tone, 14); const b = pr(A.ball[k]); x.strokeStyle = tone; x.lineWidth = 6; x.beginPath(); x.arc(...b, 1.5 * A.R * z, 0, 7); x.stroke(); left(n2(c.v), W.sec, [W.low, '', tone]);
  } else {
    // 박자: 스윙마다 걸린 시간. 가운데 값에서 7% 안이 초록 띠다. 앞 스윙이 없어 가운데 값에 들지 않은 스윙은 고칠 스윙일 때만 세운다
    const mid = S.G.med.tempo, near = LIMIT.tempo[0]; bars(S.reps.filter(o => Number.isFinite(o.c.tempo.v) && (o === r || o.c.tempo.from !== o.a)), o => o.c.tempo.v, n2, [mid * (1 - near), mid * (1 + near)], mid); left(n2(c.v), W.sec, [W.mid, `${n2(mid)} ${W.sec}`]);
  }
  return true;
}
