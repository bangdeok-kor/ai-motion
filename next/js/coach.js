// coach.js — 코치 화면을 그린다. 위: 숫자판(점수 · 단계 · 체감 무게 · 속도 · 높이 그래프 · 회마다 8가지 점검 · 관절 각도), 아래: 올린 영상 위에 관절선 · 각도 · 번호표 · 방망이 길 · 체감 무게 · 코치 그림자.
// 모든 그림이 시각 t의 함수라 보는 화면과 저장한 영상이 똑같다. 못 잰 값은 그리지 않고, 앞뒤가 잘린 스윙은 채점하지 않는다.
import { gradeSet, CHECKS, phaseAt, handAt } from './grade.js?v=8';
import { placeBadges } from './badges.js?v=8';
import { shadowOf, HID } from './shadow.js?v=8';
import { FILM } from './words.js?v=8';

export const FPS = 30, PANEL = 776;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, ease = u => { u = clamp(u); return u * u * (3 - 2 * u); };
const C = { bone: '#F5F2EB', soft: 'rgba(245,242,235,.66)', dim: 'rgba(245,242,235,.38)', mace: '#63CDF6', good: '#8FE26C', warn: '#FFB43C', bad: '#FF5B6B', ink: '#0C1016' };
const TONE = [C.bad, C.warn, C.good], n0 = v => String(Math.round(v)), n1 = v => v.toFixed(1), n2 = v => v.toFixed(2);
const BONE = [[11, 12, 'head'], [11, 23, 'head'], [12, 24, 'head'], [23, 24, 'hips'], [23, 25, 'hips'], [25, 27, 'hips'], [24, 26, 'hips'], [26, 28, 'hips'], [11, 13, 'arm'], [13, 15, 'arm'], [12, 14, 'arm'], [14, 16, 'arm']];
const BLANK = Object.fromEntries(CHECKS.map(q => [q, { v: NaN, d: 0, r: 0, s: null, k: 1e9, k1: 1e9, from: 1e9 }]));
const SHADE = [[0, 1], [0, 6], [1, 7], [6, 7], [0, 2], [2, 4], [1, 3], [3, 5]];   // 그림자에 긋는 뼈(shadow.js의 자리 번호)

// video: { w, h } 원본 크기 · sets0: [{ id, A, dark }] · getImg(세트, 장) → 그릴 수 있는 그림(영상 요소) 또는 null
// kg = 방망이 무게(모르면 0, 그러면 「몇 배」로 말한다) · cm = 키 · W/top/mx = 폭 · 숫자판 시작 · 좌우 여백 · tall = 전체 높이(0이면 vh[0]~vh[1] 안에서 영상에 맞춘다)
export function makeCoach(video, sets0, getImg, { lang = 'en', W = 912, top = 14, tall = 0, vh = [780, 1080], hold = 1.8, mx = 26, kg = 0, cm: HT = 170, panel: hasPanel = true } = {}) {
  const T = FILM[lang] || FILM.en, KO = lang === 'ko', ES = lang === 'es', YV = hasPanel ? top + PANEL : top, U = video.h, d_ = s => (ES ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s);
  const sets = sets0.map(o => { const G = gradeSet(o.A), reps = G.reps.filter(r => r.full && r.k < o.A.n - 4); return reps.length ? { ...o, G, reps, k0: Math.max(0, reps[0].a), n: Math.min(o.A.n, reps[reps.length - 1].b + 1) } : null; }).filter(Boolean);
  if (!sets.length) return { empty: true };
  // 채점한 스윙 사이에 빈 곳(쉬는 구간 · 끝까지 안 보인 스윙)이 있으면 앞 스윙의 점수나 색을 끌고 가지 않게 따로 자리를 둔다. missed = 그 안에 채점하지 못한 스윙이 있다
  for (const S of sets) { S.all = []; let z = S.k0; for (const r of S.reps) { if (r.a > z) { const a = z, b = r.a; S.all.push({ a, b, k: 1e9, full: false, gap: true, missed: S.G.reps.filter(o => !o.full && o.k >= a && o.k < b).length, hi: -1, lo: -1, score: null, ghost: null, c: BLANK }); } S.all.push(r); z = r.b; } }
  let t0 = 0; for (const S of sets) { S.t0 = t0; S.t1 = t0 + (S.n - S.k0) / S.A.F; S.t2 = S.t1 + hold; t0 = S.t2; }
  const dur = t0, total = sets.reduce((a, S) => a + S.reps.length, 0);

  // ── 화면에 담을 자리: 방망이가 지나는 폭과 머리~무릎은 꼭, 발은 되면 담는다 ──
  for (const S of sets) {
    const A = S.A, tor = A.sho.slice(S.k0, S.n).reduce((s, p, i) => s + Math.hypot(p[0] - A.hip[S.k0 + i][0], p[1] - A.hip[S.k0 + i][1]), 0) / (S.n - S.k0), r = A.R + 0.12 * tor;
    let x0 = 9, x1 = -9, y0 = 9, yk = -9, yf = -9;
    for (let k = S.k0; k < S.n; k++) { const b = A.ball[k], P = A.P[k]; x0 = Math.min(x0, b[0] - r, P[11][0], P[13][0]); x1 = Math.max(x1, b[0] + r, P[12][0], P[14][0]); y0 = Math.min(y0, b[1] - r, A.head[k][1] - 0.42 * tor); yk = Math.max(yk, b[1] + r, (P[25][1] + P[26][1]) / 2 + 0.2 * tor); yf = Math.max(yf, A.ank[k][1] + 0.3 * tor); }
    S.need = { x0: x0 * U, x1: x1 * U, y0: y0 * U, yk: yk * U, yf: yf * U };
  }
  const VH = tall ? tall - YV : Math.round(clamp(Math.max(...sets.map(({ need: q }) => (Math.min(q.yf, U) - Math.max(0, q.y0)) * Math.max(W / video.w, W / (q.x1 - q.x0)))), vh[0], vh[1])), H = YV + VH;
  for (const S of sets) {
    const q = S.need, wide = W / (q.x1 - q.x0), cover = Math.max(W / video.w, VH / video.h), full = Math.min(wide, VH / (q.yf - q.y0)), least = Math.min(wide, VH / (q.yk - q.y0));
    const s = full >= cover ? full : Math.min(least, cover), w = W / s, h = VH / s;
    S.s = s; S.ox = w <= video.w ? clamp((q.x0 + q.x1) / 2 - w / 2, 0, video.w - w) : (video.w - w) / 2;
    S.oy = h <= video.h ? clamp(h >= q.yf - q.y0 ? (q.y0 + q.yf) / 2 - h / 2 : q.y0, 0, video.h - h) : (video.h - h) / 2;
    S.bands = w > video.w + 1 || h > video.h + 1;
  }
  let cur = sets[0]; const pr = p => [(p[0] * U - cur.ox) * cur.s, YV + (p[1] * U - cur.oy) * cur.s];

  for (const S of sets) {
    const A = S.A, cm = A.sc * 100; S.cx = A.ank.slice(S.k0, S.n).reduce((a, p) => a + p[0], 0) / (S.n - S.k0);
    S.hgt = A.ball.map((p, k) => (A.sho[k][1] - p[1]) * cm); S.ph = Array.from({ length: A.n }, (_, k) => phaseAt(A, k));
    // 체감 무게: 길을 놓친 스윙은 말하지 않는다
    S.felt = Array.from({ length: A.n }, (_, k) => { const r = S.reps.find(o => k >= o.a && k < o.b); return r && r.loadOk ? A.load[k] : NaN; });
    const pc = (qs, u) => { const v = qs.flatMap(q => A.ang[q].slice(S.k0, S.n)).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.round(u * (v.length - 1))] : NaN; };
    S.span = [['elL', 'elR'], ['shL', 'shR'], ['trunk'], ['sho', 'hip'], ['knL', 'knR']].map(q => [pc(q, 0.02), pc(q, 0.98)]); S.tilt = ['sho', 'hip'].map(q => Math.max(-pc([q], 0.02), pc([q], 0.98)));
    S.reps.forEach(r => {   // 코치 그림자: 같은 쪽으로 돈 방덕 코치의 스윙을 이 사람의 키 · 발 자리에 맞춘다
      const m = (X, d) => { let z = 0; for (let k = r.a; k < r.b; k++) z += X[Math.min(k, A.n - 1)][d]; return z / (r.b - r.a); };
      const g = A.back ? shadowOf(A.one, A.alt, r.dir) : null; r.ghost = g && { ...g, x: m(A.ank, 0), y: m(A.hip, 1), z: HT / 100 / A.sc / 1000 };
      let hi = -1, lo = -1; for (let k = r.a; k < Math.min(r.b, A.n); k++) if (Number.isFinite(S.felt[k])) { if (hi < 0 || S.felt[k] > S.felt[hi]) hi = k; if (lo < 0 || S.felt[k] < S.felt[lo]) lo = k; } r.hi = hi; r.lo = lo;
    });
  }

  // ── 도구 ───────────────────────────────────────────────
  const BC = '"Barlow Condensed","Avenir Next Condensed","Roboto Condensed",sans-serif', PT = '"AIM KR","Apple SD Gothic Neo","Noto Sans KR",sans-serif', hasKo = v => /[가-힣]/.test(v);
  const font = (x, str, size, weight) => { const k = hasKo(str); x.font = k ? `${weight >= 700 ? 700 : 600} ${Math.round(size * (size < 33 ? 0.92 : 0.84))}px ${PT}` : `${weight} ${size}px ${BC}`; };
  const txt = (x, str, X, Y, size, weight = 600, col = C.bone, al = 'left', maxW = 0) => { font(x, str, size, weight); let q = size; while (maxW && x.measureText(str).width > maxW && q > size * 0.62) { q -= 1; font(x, str, q, weight); } x.fillStyle = col; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(str, X, Y); return x.measureText(str).width; };
  // 바뀌는 숫자는 칸 너비를 고정해 떨리지 않게 한다. 돌려주는 값은 너비
  const digits = (x, str, X, Y, size, weight, col, al = 'left', line = 0) => { x.font = `${weight} ${size}px ${BC}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; const w = x.measureText('0').width * 1.02, L = [...str].map(c => (/\d/.test(c) ? w : x.measureText(c).width)), sum = L.reduce((a, b) => a + b, 0), p0 = al === 'right' ? X - sum : al === 'center' ? X - sum / 2 : X; for (const pass of line ? [0, 1] : [1]) { let p = p0; [...str].forEach((c, i) => { if (pass) { x.fillStyle = col; x.fillText(c, p + L[i] / 2, Y); } else { x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,12,18,.85)'; x.lineWidth = line; x.strokeText(c, p + L[i] / 2, Y); } p += L[i]; }); } return sum; };
  const edge = (x, str, X, Y, size, al, col = C.bone, weight = 600) => { font(x, str, size, weight); x.textAlign = al; x.textBaseline = 'alphabetic'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(8,12,18,.8)'; x.lineWidth = 6; x.strokeText(str, X, Y); x.fillStyle = col; x.fillText(str, X, Y); };
  const rr = (x, X, Y, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else { x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); } };
  const at = (X, k) => { const i = clamp(Math.floor(k), 0, X.length - 1), j = Math.min(X.length - 1, i + 1), u = clamp(k - i); return X[i].length ? X[i].map((v, d) => lerp(v, X[j][d], u)) : lerp(X[i], X[j], u); };
  const joint = (A, k, j) => { const i = clamp(Math.floor(k), 0, A.n - 1), m = Math.min(A.n - 1, i + 1), u = clamp(k - i); return [lerp(A.P[i][j][0], A.P[m][j][0], u), lerp(A.P[i][j][1], A.P[m][j][1], u)]; };
  const small = document.createElement('canvas'); small.width = 48; small.height = 27; const sx = small.getContext('2d'), mid = document.createElement('canvas'); mid.width = 192; mid.height = 118; const mdx = mid.getContext('2d');
  // 무게로 말하기: 무게를 알면 kg, 모르면 배수
  const feltT = v => (kg ? [n0(v * kg), 'kg'] : [d_(n1(v)), T.unitX]), feltLine = v => (kg ? T.ofKg(n1(v), kg) : T.ofMace(n1(v))), feltSay = v => { const [a, b] = feltT(v); return b === 'kg' ? (KO ? a + 'kg' : a + ' kg') : a + b; };
  let held = false; const still2 = k => (held ? Math.round(k) : 2 * Math.floor(k / 2 + 1e-6));   // 빠르게 바뀌는 숫자는 두 장에 한 번 고쳐 읽히게 한다. 멈추면 그 장의 값 그대로

  const valueOf = (q, c) => (q === 'hands' ? [T.neck, T.ears, T.high][handAt(c.v)] : q === 'tempo' || q === 'pause' ? d_(n2(c.v)) + ' s' : q === 'width' || q === 'speed' ? n0((1 + c.d) * 100) + '%' : (q === 'elbow' ? (c.v < -0.5 ? '−' : '+') : '') + n0(Math.abs(c.v)) + ' cm');
  // 지금 이 스윙에서 이미 판정이 난 점검
  const seen = (r, q, k) => r.c[q].s != null && k >= r.c[q].k, liveLost = (r, k) => CHECKS.reduce((a, q) => a + (seen(r, q, k) ? 2 - r.c[q].s : q === 'hips' && r.c.hips.s === 0 && k >= r.c.hips.k1 ? 1 : 0), 0);
  const scoreAt = (r, k) => (r.full ? Math.round(100 - liveLost(r, k) / (2 * CHECKS.filter(q => r.c[q].s != null).length) * 100) : null);
  const tone = (r, qs, k) => { if (!r || !r.full) return C.bone; let v = 3; for (const q of qs) if (seen(r, q, k)) v = Math.min(v, r.c[q].s); else if (q === 'hips' && k >= r.c.hips.k1) v = Math.min(v, 1); return v > 2 ? C.bone : TONE[v]; };   // 선 색: 판정이 난 부위만 바뀐다
  const repAt = (S, k) => S.all.find(r => k >= r.a && k < r.b) || [...S.all].reverse().find(r => r.b <= k) || S.all[0];

  // ── 영상 쪽 ─────────────────────────────────────────────
  const armA = (A, j, k) => (A.arm[j] ? clamp((at(A.arm[j], k) - 0.38) * 3.3) : j > 26 ? 0.55 : 1);
  const angAt = (A, q, k) => { const i = clamp(Math.round(k), 0, A.n - 1); return A.ang[q][i]; };
  const body = (x, S, k, r, mark) => {
    const A = S.A, p = {}, col = { head: tone(r, ['head'], k), hips: tone(r, ['hips'], k), arm: tone(r, ['elbow', 'hands'], k) };
    if (mark && { elbow: 1, hands: 1, head: 1, hips: 1 }[mark]) col[{ elbow: 'arm', hands: 'arm', head: 'head', hips: 'hips' }[mark]] = C.warn;
    for (const j of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) p[j] = pr(joint(A, k, j));
    const L = BONE.map(([i, j, g]) => [p[i], p[j], col[g], Math.min(armA(A, i, k), armA(A, j, k))]).concat([[[(p[11][0] + p[12][0]) / 2, (p[11][1] + p[12][1]) / 2], pr(at(A.head, k)), col.head, 1]]).filter(o => o[3] > 0.03);
    x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; for (const pass of [0, 1]) for (const [a, b, c, al] of L) { x.globalAlpha = al * (pass ? 1 : 0.5); x.strokeStyle = pass ? c : '#000'; x.lineWidth = pass ? 6.5 : 12.5; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
    for (const j of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26]) { const al = armA(A, j, k); if (al < 0.05) continue; x.globalAlpha = al; x.beginPath(); x.arc(...p[j], 10.5, 0, 7); x.fillStyle = '#0b0b0b'; x.fill(); x.beginPath(); x.arc(...p[j], 7, 0, 7); x.fillStyle = '#fff'; x.fill(); } x.restore(); return p;
  };
  const ghost = (x, S, k, r, al) => {
    const g = r.ghost; if (!g || al <= 0.01) return;
    const u = k < r.k ? (k - r.a) / (r.k - r.a) * g.mid : g.mid + (k - r.k) / (r.b - r.k) * (g.f.length - 1 - g.mid), i = clamp(Math.floor(u), 0, g.f.length - 1), m = Math.min(g.f.length - 1, i + 1), z = clamp(u - i);
    const q = j => { const a = g.f[i], b = g.f[m]; if (a[2 * j] === HID || b[2 * j] === HID) return null; return pr([r.ghost.x + lerp(a[2 * j], b[2 * j], z) * g.z, r.ghost.y + lerp(a[2 * j + 1], b[2 * j + 1], z) * g.z]); };
    x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.lineWidth = 22; x.globalAlpha = al; x.beginPath();
    for (const [a, b] of SHADE) { const A = q(a), B = q(b); if (!A || !B) continue; x.moveTo(...A); x.lineTo(...B); }
    const L = q(0), R = q(1), h = q(8); x.moveTo((L[0] + R[0]) / 2, (L[1] + R[1]) / 2); x.lineTo(...h); x.stroke();
    const B = q(9), Gg = q(10), near = pr(at(S.A.ball, k)), Rg = S.A.R * U * S.s * 0.96, dg = Math.hypot(B[0] - Gg[0], B[1] - Gg[1]) || 1; x.globalAlpha = Math.min(1, al * 1.5) * clamp(Math.hypot(B[0] - near[0], B[1] - near[1]) / Rg - 0.35); x.lineWidth = 4; x.beginPath(); x.arc(...B, Rg, 0, 7); x.stroke(); if (dg > Rg) { x.beginPath(); x.moveTo(...Gg); x.lineTo(B[0] - (B[0] - Gg[0]) / dg * Rg, B[1] - (B[1] - Gg[1]) / dg * Rg); x.stroke(); } x.restore();
  };
  const badge = (x, i, p, d, col, r0 = 21) => { const q = [p[0] + d[0], p[1] + d[1]]; x.save(); x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 7; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); x.strokeStyle = col; x.lineWidth = 3.5; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); x.beginPath(); x.arc(...q, r0 + 3.5, 0, 7); x.fillStyle = 'rgba(0,0,0,.7)'; x.fill(); x.beginPath(); x.arc(...q, r0, 0, 7); x.fillStyle = col; x.fill(); x.restore(); txt(x, String(i), q[0], q[1] + r0 * 0.5, r0 * 1.45, 700, '#0b0b0b', 'center'); };
  const bar = (x, a, b, y, col) => { x.save(); for (const [w, c] of [[9, 'rgba(0,0,0,.45)'], [4, col]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(a, y); x.lineTo(b, y); x.moveTo(a, y - 11); x.lineTo(a, y + 11); x.moveTo(b, y - 11); x.lineTo(b, y + 11); x.stroke(); } x.restore(); };
  // 관절 각도 부채꼴: 점 p에서 a 방향과 b 방향 사이
  const wedge = (x, p, a, b, r, al = 1) => { const u = Math.atan2(a[1] - p[1], a[0] - p[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]); let d = v - u; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; x.save(); x.globalAlpha = al; x.beginPath(); x.moveTo(...p); x.arc(...p, r, u, u + d, d < 0); x.closePath(); x.fillStyle = 'rgba(255,255,255,.3)'; x.fill(); x.beginPath(); x.arc(...p, r, u, u + d, d < 0); x.strokeStyle = 'rgba(8,12,18,.6)'; x.lineWidth = 6; x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke(); x.restore(); };

  // 멈춘 순간의 무게판: 방망이가 없는 쪽 어깨 아래가 먼저이고, 각도 글자 · 번호표 · 팔을 가리면 비킨다. 손까지 선을 잇는다
  const plate = (x, S, k, f, bp, gr, still, J) => {
    const A = S.A, e = ease(still), [a, b] = feltT(f), sh = pr(at(A.sho, k)), mid = pr([S.cx, 0])[0], off = bp[0] - mid, side = Math.abs(off) > 150 ? -Math.sign(off) : at(A.vel, k)[0] >= 0 ? 1 : -1, line = kg ? feltLine(f) : `${T.hold} ${T.x('1')}`;
    x.save(); x.font = `700 112px ${BC}`; const wn = x.measureText('0').width * 1.02 * a.replace(/\D/g, '').length + (/[.,]/.test(a) ? 28 : 0); font(x, b, b === '×' ? 84 : 50, 700); const wb = x.measureText(b).width; const ab = a === '0' || a === d_('0.0') ? T.near : T.about; font(x, ab, 34, 600); const wa = x.measureText(ab).width; font(x, T.load, 29, 600); const w1 = x.measureText(T.load).width; font(x, line, 31, 600); const w = Math.max(wa + wn + wb + 26, w1, x.measureText(line).width) + 40, h = 196;
    const y0 = YV + 64, y1 = Math.max(y0, YV + VH - h - 100), like = clamp(sh[1] + 24, y0, y1), R = A.R * U * S.s + 7, hd = pr(at(A.head, k)), sp = S.spot[clamp(Math.floor(k), S.k0, S.n - 1) - S.k0] || {}, box = [];
    const add = (c, bw, bh, wt) => { if (c) box.push([c[0] - bw / 2, c[1] - bh / 2, c[0] + bw / 2, c[1] + bh / 2, wt]); };
    add(sp.L, 92, 54, 3); add(sp.R, 92, 54, 3); for (const i of [1, 2, 3, 4]) add(sp[i], 54, 54, 3); for (const j of [13, 14, 15, 16]) add(J[j], 44, 44, 2); add(bp, 2 * R, 2 * R, 3); add(hd, 96, 120, 2); { const q = [11, 12, 23, 24].map(j => J[j]), xs = q.map(o => o[0]), ys = q.map(o => o[1]); box.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 1.5]); }
    let best = null; for (const d of [side, -side]) for (let y = y0; y <= y1 + 0.5; y += Math.max(1, Math.min(20, y1 - y0 || 1))) { const X0 = d > 0 ? W - mx - w : mx; let c = 22 * Math.abs(y - like) + (d === side ? 0 : 5000); for (const [a0, b0, a1, b1, wt] of box) c += wt * Math.max(0, Math.min(a1, X0 + w + 6) - Math.max(a0, X0 - 6)) * Math.max(0, Math.min(b1, y + h + 6) - Math.max(b0, y - 6)); if (!best || c < best.c) best = { c, d, y }; }
    const to = best.d, X = to > 0 ? W - mx - w : mx, Y = best.y + (1 - e) * 14, cx0 = to > 0 ? X : X + w, ly = clamp(gr[1], Y + 24, Y + h - 24); x.globalAlpha = e;
    for (const [lw, c] of [[7, 'rgba(8,12,18,.6)'], [2.5, '#fff']]) { x.strokeStyle = c; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx0 - to, ly); x.lineTo(...gr); x.stroke(); } x.beginPath(); x.arc(...gr, 9, 0, 7); x.fillStyle = '#fff'; x.fill();
    x.fillStyle = 'rgba(8,12,18,.84)'; rr(x, X, Y, w, h, 10); x.fill(); x.fillStyle = '#fff'; x.fillRect(to > 0 ? X : X + w - 4, Y + 14, 4, h - 28);
    const p = X + 22; txt(x, T.load, p, Y + 40, 29, 600, C.soft); txt(x, ab, p, Y + 138, 34, 600, C.bone); const dw = digits(x, a, p + wa + 10, Y + 138, 112, 700, '#fff'); txt(x, b, p + wa + 10 + dw + (b === '×' ? 2 : 8), Y + 138, b === '×' ? 84 : 50, 700, '#fff'); txt(x, line, p, Y + 178, 31, 600, C.soft); x.restore();
  };

  const elbowOf = (S, k) => { const A = S.A, i = clamp(Math.round(k), 0, A.n - 1); return !A.one ? (A.P[i][13][0] < A.P[i][14][0] ? 13 : 14) : 13 + Math.max(0, A.who[i]); };
  // 번호표 넷과 팔꿈치 각도 글자 둘의 자리를 세트마다 한꺼번에 정한다. 안 보이는 팔에는 글자를 두지 않는다
  const seenArm = (S, e, k) => S.A.arm[e][clamp(Math.round(k), 0, S.A.n - 1)] > 0.5 && Number.isFinite(S.A.ang[e === 13 ? 'elL' : 'elR'][clamp(Math.round(k), 0, S.A.n - 1)]);
  const trunkAt = (A, k) => { const h = pr(at(A.hip, k)), s = pr(at(A.sho, k)), side = s[0] >= h[0] ? -1 : 1; return [lerp(h[0], s[0], 0.5) + side * 36, lerp(h[1], s[1], 0.5)]; };
  for (const S of sets) {
    cur = S; const A = S.A, F = []; S.side = [];
    for (let k = S.k0; k < S.n; k++) {
      const r = repAt(S, k), P = j => pr(A.P[k][j]), on = j => armA(A, j, k) > 0.3; let q1 = -9; for (let i = r.a; i <= k; i++) q1 = Math.max(q1, A.hip[i][0]); if (q1 < -8) q1 = A.hip[k][0]; const neck = [0, 1].map(d => (P(11)[d] + P(12)[d]) / 2), e = elbowOf(S, k);
      F.push({ grip: pr(A.grip[k]), ball: pr(A.ball[k]), R: A.R * U * S.s + 7, el: P(e), elOn: armA(A, e, k) > 0.3, elL: seenArm(S, 13, k) ? P(13) : null, elR: seenArm(S, 14, k) ? P(14) : null, trunk: trunkAt(A, k), head: pr(A.head[k]), neck, hipEnd: [pr([q1, 0])[0], pr(A.hip[k])[1] + 34], joints: [11, 12, 13, 14, 15, 16, 23, 24].filter(on).map(j => [j, ...P(j)]), lines: BONE.filter(([a, b]) => b < 25 && on(a) && on(b)).map(([a, b]) => [P(a), P(b)]).concat([[neck, pr(A.head[k])]]) });
    }
    S.spot = placeBadges(F, { left: mx - 26, right: W - mx + 26, top: YV, foot: H - 120 });
  }

  const scene = (x, S, k, r, end, still) => {
    cur = S; const A = S.A, cm = A.sc * 100, ki = clamp(Math.round(k), 0, S.n - 1), im = getImg(S, ki);
    x.save(); x.beginPath(); x.rect(0, YV, W, VH); x.clip(); x.imageSmoothingQuality = 'high'; x.fillStyle = C.ink; x.fillRect(0, YV, W, VH);
    if (im) { if (S.bands) { sx.drawImage(im, 0, 0, 48, 27); x.save(); x.globalAlpha = 0.5; x.drawImage(small, 0, YV - 40, W, VH + 80); x.restore(); } x.drawImage(im, -S.ox * S.s, YV - S.oy * S.s, video.w * S.s, video.h * S.s); }
    if (S.dark) { x.save(); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.7; x.fillStyle = '#fff'; x.fillRect(0, YV, W, VH); x.restore(); }   // 역광: 몸이 까맣게 묻힌 영상만 그늘을 올린다
    const g = x.createLinearGradient(0, YV, 0, YV + 90); g.addColorStop(0, 'rgba(8,10,14,.45)'); g.addColorStop(1, 'rgba(8,10,14,0)'); x.fillStyle = g; x.fillRect(0, YV, W, 90); if (still > 0 && end <= 0) { x.fillStyle = `rgba(8,10,14,${0.3 * ease(still)})`; x.fillRect(0, YV, W, VH); } if (end > 0) { x.fillStyle = `rgba(8,10,14,${0.42 * end})`; x.fillRect(0, YV, W, VH); }
    const cx = pr([S.cx, 0])[0], bp = pr(at(A.ball, k)); x.save(); x.strokeStyle = 'rgba(255,255,255,.62)'; x.lineWidth = 4; x.lineCap = 'round'; x.setLineDash([0.1, 13]); x.beginPath(); x.moveTo(cx, YV + 8); x.lineTo(cx, YV + VH - 6); x.stroke(); x.restore();
    { font(x, T.centre, 29, 600); const wc = x.measureText(T.centre).width; font(x, T.ghost, 29, 600); const left = S.reps.some(o => o.ghost) && cx + 14 + wc + 22 > W - mx - x.measureText(T.ghost).width, a = left ? cx - 14 - wc : cx + 14, dc = Math.hypot(Math.max(0, a - bp[0], bp[0] - a - wc), YV + 32 - bp[1]); x.save(); x.globalAlpha = clamp((dc - 66) / 40); edge(x, T.centre, a, YV + 42, 29, 'left'); x.restore(); }   // 방망이 끝이 지나갈 때 글자가 비킨다. 그림자 설명과 겹치면 선의 왼쪽에 쓴다

    // 지난 스윙들의 길: 겹칠수록 한 줄로 보인다
    x.save(); x.lineJoin = x.lineCap = 'round'; for (const o of end > 0 ? [...S.reps].sort((a, b) => b.c.width.s - a.c.width.s) : S.reps) { const e = Math.min(o.b, S.n) - 1, short = end > 0 && o.c.width.s < 2; if (end <= 0 && (e >= k || o === r)) continue; x.globalAlpha = end > 0 ? lerp(0.2, 0.95, end) : 0.2; x.strokeStyle = short ? TONE[o.c.width.s] : '#fff'; x.lineWidth = end > 0 ? (short ? 6 : 4) : 3; x.beginPath(); for (let i = Math.max(0, o.a); i <= Math.min(e, S.n - 1); i++) { const p = pr(A.ball[i]); i === o.a ? x.moveTo(...p) : x.lineTo(...p); } x.stroke(); } x.restore();
    if (end <= 0) ghost(x, S, k, r, 0.5 * clamp((k - r.a) / 6));
    // 속도나 박자를 잃으면 그때부터 스윙이 끝날 때까지 방망이가 그 색이다. 앞에서 느려진 구간은 점을 주황으로 남긴다
    const slow = end <= 0 && r.full ? ['speed', 'tempo'].filter(q => seen(r, q, k) && r.c[q].s < 2) : [], hot = slow.length ? TONE[Math.min(...slow.map(q => r.c[q].s))] : C.mace, stopTo = end <= 0 && r.full && seen(r, 'pause', k) && r.c.pause.s < 2 ? r.c.pause.k : -1;
    // 이번 스윙의 길: 1/30초마다 점 하나. 점 사이가 넓을수록 빠르고, 점이 클수록 손에 걸리는 무게가 크다
    if (end <= 0) { x.save(); for (let i = stopTo > 0 ? Math.min(r.a, r.c.pause.from) : r.gap ? Math.max(r.a, Math.floor(k) - 40) : r.a; i <= Math.floor(k); i++) { const p = pr(A.ball[i]), age = k - i, f = S.felt[i], q = Number.isFinite(f) ? 2.4 + 2.5 * clamp(f, 0, 4.6) : 4.4; x.globalAlpha = i < stopTo ? 1 : clamp(1 - age / 80, 0.4, 1); x.beginPath(); x.arc(...p, q + 2, 0, 7); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill(); x.beginPath(); x.arc(...p, q, 0, 7); x.fillStyle = i < stopTo ? TONE[r.c.pause.s] : age < 9 ? hot : '#fff'; x.fill(); } x.restore(); }
    const next = end > 0 ? S.G.fix[0]?.q : null; if (next === 'pause') { x.save(); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = C.warn; x.lineWidth = 8; x.globalAlpha = end; for (const o of S.reps) if (o.c.pause.s < 2) { x.beginPath(); for (let i = o.c.pause.from; i <= Math.min(o.c.pause.k, S.n - 1); i++) { const q = pr(A.ball[i]); i === o.c.pause.from ? x.moveTo(...q) : x.lineTo(...q); } x.stroke(); } x.restore(); }
    const p = body(x, S, k, end > 0 ? null : r, next), gr = pr(at(A.grip, k)), R = A.R * U * S.s + 7, f = end > 0 ? NaN : at(S.felt, k);
    if (end <= 0) {   // 관절 각도: 팔꿈치 둘과 몸통 기울기
      for (const [e, s, w, q] of [[13, 11, 15, 'elL'], [14, 12, 16, 'elR']]) { const v = angAt(A, q, still2(k)), q2 = (a => (a > 180 ? 360 - a : a))(Math.abs(Math.atan2(p[s][1] - p[e][1], p[s][0] - p[e][0]) - Math.atan2(p[w][1] - p[e][1], p[w][0] - p[e][0])) * 180 / Math.PI), al = clamp((at(A.arm[e], k) - 0.5) * 5) * clamp((34 - Math.abs(q2 - v)) / 12); if (!Number.isFinite(v) || al < 0.05) continue; wedge(x, p[e], p[s], p[w], 34, al); }
      const h = pr(at(A.hip, k)), s = pr(at(A.sho, k)), l = Math.hypot(s[0] - h[0], s[1] - h[1]); x.save(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3; x.setLineDash([10, 9]); x.beginPath(); x.moveTo(...h); x.lineTo(...s); x.stroke(); x.restore(); wedge(x, h, [h[0], h[1] - l], s, 0.56 * l);
    }
    { const d = Math.hypot(bp[0] - gr[0], bp[1] - gr[1]) || 1, e = [bp[0] - (bp[0] - gr[0]) / d * R, bp[1] - (bp[1] - gr[1]) / d * R], ld = clamp(Number.isFinite(f) ? f : 0, 0, 4.5); x.save(); x.lineCap = 'round';
      if (Number.isFinite(f)) { const hr = R * (0.72 + 0.42 * clamp(f, 0, 5)); x.beginPath(); x.arc(...bp, hr, 0, 7); x.fillStyle = 'rgba(255,255,255,.2)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2.5; x.stroke(); }   // 무거워질수록 커지는 원
      for (const [w, c] of [[9.5, 'rgba(0,0,0,.45)'], [4, hot]]) { x.strokeStyle = c; x.lineWidth = w + 1.5 * ld; x.beginPath(); if (d > R) { x.moveTo(...gr); x.lineTo(...e); } x.stroke(); x.lineWidth = w; x.beginPath(); x.arc(...bp, R, 0, 7); x.stroke(); }
      if (still > 0 && Number.isFinite(f)) { const q = at(A.pull, k), m = Math.hypot(...q) || 1, u = [q[0] / m, q[1] / m], a = [gr[0] + u[0] * 6, gr[1] + u[1] * 6], L = (26 + 58 * clamp(f, 0, 4.6)) * ease(still), b = [a[0] + u[0] * L, a[1] + u[1] * L]; for (const [w, c, z] of [[21, 'rgba(8,12,18,.7)', 30], [11, '#fff', 23]]) { x.strokeStyle = c; x.fillStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); x.beginPath(); x.moveTo(b[0] + u[0] * z * 1.3, b[1] + u[1] * z * 1.3); x.lineTo(b[0] - u[1] * z * 0.85, b[1] + u[0] * z * 0.85); x.lineTo(b[0] + u[1] * z * 0.85, b[1] - u[0] * z * 0.85); x.closePath(); x.fill(); } }   // 멈췄을 때: 방망이가 손을 당기는 쪽과 세기(손에서 시작, 길수록 무겁다)
      if (Number.isFinite(f)) { x.beginPath(); x.arc(...bp, R - 3, 0, 7); x.fillStyle = 'rgba(8,12,18,.42)'; x.fill(); const [a, b] = feltT(at(S.felt, still2(k))), z = Math.max(R, 46), one = b === '×', w = a.length > 2 ? 0.86 : 1.04; digits(x, a, bp[0] - (one ? z * 0.14 : 0), bp[1] + z * (one ? 0.33 : 0.2), z * (one ? 0.92 : w), 700, '#fff', 'center', 6); font(x, b, z * (one ? 0.8 : 0.5), 700); x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = 'rgba(8,12,18,.85)'; const u = one ? [bp[0] + z * 0.56, bp[1] + z * 0.33] : [bp[0], bp[1] + z * 0.68]; x.strokeText(b, ...u); x.fillStyle = '#fff'; x.fillText(b, ...u); }
      x.restore(); }
    if (end <= 0) {
      // 자 셋: 방망이 끝 · 머리 · 골반이 지금까지 오간 폭
      let b0 = 9, b1 = -9, h0 = 9, h1 = -9, q0 = 9, q1 = -9; for (let i = r.a; i <= Math.max(r.a, Math.min(Math.floor(k), A.n - 1)); i++) { b0 = Math.min(b0, A.ball[i][0]); b1 = Math.max(b1, A.ball[i][0]); h0 = Math.min(h0, A.head[i][0]); h1 = Math.max(h1, A.head[i][0]); q0 = Math.min(q0, A.hip[i][0]); q1 = Math.max(q1, A.hip[i][0]); }
      const el = elbowOf(S, k), i0 = clamp(Math.floor(k), S.k0, S.n - 1) - S.k0, i1 = Math.min(S.spot.length - 1, i0 + 1), u = clamp(k - S.k0 - i0);
      if (!r.gap) {
      const yb = YV + VH - 30, X = v => pr([v, 0])[0], wcm = (b1 - b0) * cm, tw = tone(r, ['width'], k), cw = tw === C.good || tw === C.bone ? C.mace : tw; bar(x, X(b0), X(b1), yb, cw);
      // 좁았던 스윙은 가장 넓은 스윙까지 모자란 만큼을 점선으로 잇는다
      if (cw !== C.mace) { const o = S.reps.reduce((a, q) => (q.c.width.v > a.c.width.v ? q : a)), xs = A.ball.slice(o.a, o.b).map(v => v[0]), w0 = X(Math.min(...xs)), w1 = X(Math.max(...xs)); x.save(); x.strokeStyle = cw; x.lineWidth = 4; x.setLineDash([9, 9]); for (const [u, v] of [[w0, X(b0)], [X(b1), w1]]) if (v - u > 12) { x.beginPath(); x.moveTo(u, yb); x.lineTo(v, yb); x.stroke(); } x.restore(); const L = X(b0) - w0 >= w1 - X(b1); edge(x, '−' + n0(S.G.med.wide - r.c.width.v) + ' cm', clamp(L ? (w0 + X(b0)) / 2 : (X(b1) + w1) / 2, 60, W - 60), yb - 18, 36, 'center', cw, 700); }
      const hp = pr(at(A.hip, k)), yh = yb - 54, ch = tone(r, ['head'], k), cp = tone(r, ['hips'], k), ca = tone(r, ['elbow'], k), cb = tone(r, ['hands'], k); bar(x, X(h0), X(h1), yh, ch); bar(x, X(q0), X(q1), hp[1] + 34, cp);
      for (const [v, y, c] of [[clamp(at(A.ball, k)[0], b0, b1), yb, cw], [clamp(at(A.head, k)[0], h0, h1), yh, ch]]) { x.beginPath(); x.arc(X(v), y, 10, 0, 7); x.fillStyle = '#0b0b0b'; x.fill(); x.beginPath(); x.arc(X(v), y, 7.5, 0, 7); x.fillStyle = c; x.fill(); }
      const clear = (X0, Y0, w) => clamp((Math.hypot(Math.max(0, Math.abs(bp[0] - X0) - w / 2), Math.max(0, Math.abs(bp[1] - Y0) - 22)) - R) / 26);
      if (wcm > 25) { const w = 98, m = (X(b0) + X(b1)) / 2; x.save(); x.globalAlpha = clear(m, yb, w); x.fillStyle = 'rgba(8,10,14,.82)'; rr(x, m - w / 2, yb - 23, w, 46, 10); x.fill(); digits(x, n0(wcm) + ' cm', m, yb + 12, 34, 600, C.bone, 'center'); x.restore(); }
      { const v = (h1 - h0) * cm; if (v > 25) { const m = (X(h0) + X(h1)) / 2; x.save(); x.globalAlpha = clear(m, yh, 84); x.fillStyle = 'rgba(8,10,14,.82)'; rr(x, m - 42, yh - 19, 84, 38, 9); x.fill(); digits(x, n0(v) + ' cm', m, yh + 10, 28, 600, ch, 'center'); x.restore(); } x.save(); x.globalAlpha = clear(X(h1) + 26, yh, 30); x.beginPath(); x.arc(X(h1) + 26, yh, 15, 0, 7); x.fillStyle = ch; x.fill(); txt(x, '3', X(h1) + 26, yh + 8, 23, 700, '#0b0b0b', 'center'); x.restore(); }
      // 번호표: 세트마다 미리 정한 자리(badges.js)
      const sp = q => [0, 1].map(d => lerp(S.spot[i0][q][d], S.spot[i1][q][d], u)), put = (i, from, col) => { if (!S.spot[i0][i] || !S.spot[i1][i]) return; const q = sp(i); badge(x, i, from, [q[0] - from[0], q[1] - from[1]], col); };
      put(3, sp('crown'), ch); put(4, [X(q1), hp[1] + 34], cp); if (armA(A, el, k) > 0.4) put(1, p[el], ca); put(2, gr, cb);
      }
      // 각도 숫자는 맨 위에
      for (const [e, q, w] of [[13, 'elL', 'L'], [14, 'elR', 'R']]) { const v = angAt(A, q, still2(k)), al = clamp((at(A.arm[e], k) - 0.5) * 5), a = S.spot[i0][w], b = S.spot[i1][w] || a; if (!a || !Number.isFinite(v) || al < 0.05) continue; x.save(); x.globalAlpha = al; digits(x, n0(v) + '°', lerp(a[0], b[0], u) + 4, lerp(a[1], b[1], u) + 13, 38, 700, '#fff', 'center', 7); x.restore(); }
      { const v = angAt(A, 'trunk', still2(k)), p = trunkAt(A, k); if (Number.isFinite(v)) digits(x, n0(Math.abs(v)) + '°', p[0], p[1] + 13, 38, 700, '#fff', 'center', 7); }
      if (stopTo > 0) { const m = pr(A.ball[stopTo]), d = pr(A.ball[r.a])[0] > m[0] ? 1 : -1; const hi = m[1] < YV + 110; edge(x, d_(n2(r.c.pause.v)) + ' s', m[0] + 16 * d, m[1] + (hi ? 46 : -14), 34, d > 0 ? 'left' : 'right'); }
      if (r.ghost) { const dc = Math.hypot(Math.max(0, W - mx - 250 - bp[0]), YV + 32 - bp[1]); x.save(); x.globalAlpha = clamp((dc - 66) / 40); edge(x, T.ghost, W - mx, YV + 42, 29, 'right'); x.restore(); }
      if (still > 0 && Number.isFinite(f)) plate(x, S, k, f, bp, gr, still, p);
    }
    x.restore();
  };

  // ── 데이터 판 ───────────────────────────────────────────
  const panel = (x, S, si, k, r, end) => {
    const A = S.A, G = S.G, ki = clamp(Math.floor(k), 0, S.n - 1), im = getImg(S, clamp(Math.round(k), 0, S.n - 1)), Lx = mx, Rr = W - mx, CW = Rr - Lx, Lw = Math.round(CW * 0.42), Rx = Lx + Lw + 28, shown = S.reps; x.save();
    if (im) { sx.imageSmoothingQuality = 'high'; sx.drawImage(im, 0, 0, 48, 27); mdx.imageSmoothingQuality = 'high'; mdx.drawImage(small, 6, 1, 36, 20, 0, 0, 192, 118); x.imageSmoothingQuality = 'high'; x.drawImage(mid, 0, 0, W, YV); } else { x.fillStyle = C.ink; x.fillRect(0, 0, W, YV); }
    x.fillStyle = 'rgba(11,14,21,.84)'; x.fillRect(0, 0, W, YV); x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, YV - 2, W, 2);
    const y = top; if (top > 100) { const wm = txt(x, 'AI MOTION', Lx, top - 34, 34, 700, 'rgba(245,242,235,.5)'); txt(x, T.est, Lx + wm + 18, top - 34, 28, 500, 'rgba(245,242,235,.5)'); txt(x, '@persianmeel', Rr, top - 34, 30, 500, 'rgba(245,242,235,.4)', 'right'); }
    // 제목 · 점수
    if (KO) { x.font = `800 62px ${PT}`; x.fillStyle = C.bone; x.textAlign = 'left'; x.fillText(T.title, Lx - 3, y + 92); } else txt(x, T.title, Lx - 2, y + 92, 70, 700, C.bone, 'left', Lw - 8);
    txt(x, [T.view, ...(A.one && S.reps.some((o, i) => i && A.who[o.k] !== A.who[S.reps[i - 1].k]) ? [T.swap] : [T.hand[A.one ? 1 : 0], T.way[A.alt ? 1 : 0]])].join(', '), Lx, y + 134, 30, 500, C.soft, 'left', Lw);
    const f = end > 0 ? r : faceAt(S, k, r), off = end <= 0 && !!f.gap, idx = off ? Math.max(0, shown.filter(o => o.b <= k).length - 1) : shown.indexOf(f), sc = end > 0 ? G.avg : scoreAt(f, k), big = sc == null ? '–' : String(sc), lostNow = end <= 0 ? liveLost(f, k) : 0;
    txt(x, '/100', Rr, y + 112, 36, 500, C.soft, 'right'); const cutK = lostNow ? Math.max(...CHECKS.filter(q => (seen(f, q, k) && f.c[q].s < 2) || (q === 'hips' && f.c.hips.s < 2 && k >= f.c.hips.k1)).map(q => (q === 'hips' ? f.c.hips.k1 : f.c[q].k))) : -99, zz = clamp(1 - (k - cutK) / 10); digits(x, big, Rr - 72, y + 112, 148 * (1 + 0.09 * zz), 700, zz > 0 ? C.warn : C.bone, 'right');   // 깎이는 순간만 주황
    if (sets.length > 1) txt(x, T.set(si + 1, sets.length), Rx, y + 74, 30, 500, C.soft); txt(x, end > 0 ? T.avg : off ? T.cut : T.of(idx + 1, shown.length), Rx, y + 112, 34, 600, C.bone, 'left', 220);
    if (end <= 0 && !off) txt(x, T.done(CHECKS.filter(q => seen(f, q, k)).length), Rx, y + 150, 28, 500, C.soft);
    // 단계
    const ph = end > 0 ? -1 : S.ph[ki], cw = (Lw - 3 * 8) / 4; T.phase.forEach((v, i) => { const on = i === ph, X = Lx + i * (cw + 8); x.fillStyle = on ? C.mace : 'rgba(255,255,255,.1)'; rr(x, X, y + 160, cw, 50, 6); x.fill(); txt(x, v, X + cw / 2, y + 195, 30, 600, on ? '#08131A' : C.soft, 'center', cw - 10); });
    // 체감 무게(왼쪽 큰 숫자)와 속도
    const heavy = S.reps.filter(o => o.hi >= 0).reduce((a, o) => Math.max(a, S.felt[o.hi]), 0), fv = end > 0 ? heavy || NaN : at(S.felt, still2(k)), [fa, fb] = Number.isFinite(fv) ? feltT(fv) : ['–', ''], v = end > 0 ? G.med.speed : Math.max(0, at(G.sp, k)), vel = at(A.vel, k), Sx = Lx + 206;
    txt(x, T.felt, Lx, y + 246, 30, 600, C.bone, 'left', 196); { const dw = digits(x, fa, Lx - 2, y + 334, 108, 700, C.bone); txt(x, fb, Lx + dw + (fb === '×' ? 2 : 8), y + 334, fb === '×' ? 72 : 38, 600, C.soft); } if (Number.isFinite(fv)) txt(x, end > 0 ? T.top : feltLine(fv), Lx, y + 364, 27, 500, C.soft, 'left', 196);
    txt(x, T.now, Sx, y + 246, 28, 500, C.soft, 'left', Lw - 206); { const dw = digits(x, d_(n1(v)), Sx - 1, y + 310, 66, 700, C.bone); txt(x, 'm/s', Sx + dw + 7, y + 310, 30, 500, C.soft); if (end <= 0) { x.save(); x.translate(Sx + dw + 72, y + 288); x.rotate(v > 0.5 ? Math.atan2(vel[1], vel[0]) : 0); x.fillStyle = C.mace; x.beginPath(); x.moveTo(20, 0); x.lineTo(-14, -13); x.lineTo(-6, 0); x.lineTo(-14, 13); x.closePath(); x.fill(); x.restore(); } }
    txt(x, end > 0 ? T.max : T.move[ph], Sx, y + 350, 30, 600, C.mace, 'left', Lw - 206);
    // 그래프 둘: 방망이 끝 높이 · 체감 무게. 스윙이 많으면 옆 점검표와 같은 다섯 번만 보인다
    const N = 5, f0 = clamp(idx - (N - 1), 0, Math.max(0, shown.length - N)), cols = shown.slice(f0, f0 + N), ka = f0 ? cols[0].a : S.k0, kb = f0 + N < shown.length ? cols[cols.length - 1].b : S.n - 1;
    const gx = Lx, gw = Lw, gy = y + 412, gh = 72, vy = gy + gh + 10, vH = 72, hi = Math.max(60, ...S.hgt.slice(S.k0, S.n)), lo = Math.min(-100, ...S.hgt.slice(S.k0, S.n)), X = i => gx + gw * (i - ka) / Math.max(1, kb - ka), Y = q => gy + gh * (hi - q) / (hi - lo), kk = clamp(end > 0 ? S.n - 1 : ki, ka, kb), fm = Math.max(4.2, heavy * 1.06), Z = q => vy + vH - vH * clamp(q / fm);
    txt(x, T.chart, gx, gy - 12, 28, 600, C.bone, 'left', gw - 130); txt(x, d_(`${n1((Math.min(k + (end > 0 ? 1 : 0), S.n) - S.k0) / A.F)} / ${n1((S.n - S.k0) / A.F)} s`), gx + gw, gy - 12, 27, 500, C.soft, 'right');
    x.save(); rr(x, gx, gy, gw, gh + 10 + vH, 4); x.clip(); shown.forEach((o, i) => { x.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.085)'; x.fillRect(X(o.a), gy, X(o.b) - X(o.a), gh + 10 + vH); });
    const curve = (a, b) => { x.beginPath(); for (let i = a; i <= b; i++) i === a ? x.moveTo(X(i), Y(S.hgt[i])) : x.lineTo(X(i), Y(S.hgt[i])); }, hill = (a, b) => { x.beginPath(); x.moveTo(X(a), vy + vH); for (let i = a; i <= b; i++) x.lineTo(X(i), Z(Number.isFinite(S.felt[i]) ? S.felt[i] : 0)); x.lineTo(X(b), vy + vH); x.closePath(); };
    curve(ka, kb); x.strokeStyle = 'rgba(255,255,255,.3)'; x.lineWidth = 2.5; x.stroke();
    if (kk > ka) { curve(ka, kk); x.lineTo(X(kk), gy + gh); x.lineTo(X(ka), gy + gh); x.closePath(); x.fillStyle = 'rgba(99,205,246,.24)'; x.fill(); curve(ka, kk); x.strokeStyle = C.mace; x.lineWidth = 4; x.lineJoin = 'round'; x.stroke(); }
    hill(ka, kb); x.fillStyle = 'rgba(255,255,255,.14)'; x.fill(); if (kk > ka) { hill(ka, kk); x.fillStyle = 'rgba(245,242,235,.72)'; x.fill(); } x.restore();
    x.save(); x.setLineDash([5, 6]); x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 2; x.beginPath(); x.moveTo(gx, Y(0)); x.lineTo(gx + gw, Y(0)); x.moveTo(gx, Z(1)); x.lineTo(gx + gw, Z(1)); x.stroke(); x.restore();
    const lab = (str, X0, Y0, al) => { font(x, str, 26, 600); const w = x.measureText(str).width, a = al === 'left' ? X0 : X0 - w, gap = Math.max(0, a - X(kk), X(kk) - a - w); x.save(); x.globalAlpha = end > 0 ? 1 : clamp((gap - 7) / 12); edge(x, str, X0, Y0, 26, al); x.restore(); };   // 세로줄이 지나갈 때 글자가 비킨다
    lab(T.sho, gx + gw - 6, Y(0) - 7, 'right'); lab(T.felt, gx + 6, vy + 25, 'left'); lab(kg ? d_(`${kg} kg`) : T.x('1'), gx + gw - 6, Z(1) - 7, 'right');
    if (end <= 0) { x.fillStyle = '#fff'; x.fillRect(X(kk) - 1.5, gy, 3, gh + 10 + vH); for (const [yy, c] of [[Y(S.hgt[kk]), C.mace], [Z(Number.isFinite(S.felt[kk]) ? S.felt[kk] : 0), C.bone]]) { x.beginPath(); x.arc(X(kk), yy, 8, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 3; x.strokeStyle = c === C.mace ? '#fff' : C.ink; x.stroke(); } }
    // 회마다 점수 · 점검표
    const cwid = [48, 48, 48, 48, 40, 37][Math.min(N, shown.length)], gx0 = Rr - Math.min(N, shown.length) * cwid, rowH = 41, ry = y + 214; cols.forEach((o, i) => { const X = gx0 + i * cwid + cwid / 2, isCur = end <= 0 && o === f, done = end > 0 || k >= o.b - 1; txt(x, String(f0 + i + 1), X, y + 164, 26, 500, C.soft, 'center'); const v = done ? String(o.score) : isCur ? String(scoreAt(o, k)) : '·'; txt(x, v, X, y + 196, v.length > 2 ? (cwid < 40 ? 24 : 26) : cwid < 40 ? 28 : 30, 700, isCur ? C.mace : done ? C.bone : C.dim, 'center'); if (isCur) { x.strokeStyle = C.mace; x.lineWidth = 2.5; rr(x, X - cwid / 2 + 1, y + 142, cwid - 2, 64 + rowH * 8 + 6, 6); x.stroke(); } });
    CHECKS.forEach((q, i) => {
      const base = ry + i * rowH + 29, cf = end <= 0 ? f : null, now = cf && cf.c[q].k <= k ? cf.c[q].s ?? -1 : -1, next = end > 0 && G.fix[0]?.q === q, col = now >= 0 ? TONE[now] : C.soft;
      if (i < 4) { x.beginPath(); x.arc(Rx + 14, base - 10, 14, 0, 7); x.fillStyle = cf ? tone(f, [q], k) : next ? C.warn : 'rgba(245,242,235,.82)'; x.fill(); txt(x, String(i + 1), Rx + 14, base - 1, 25, 700, '#0b0b0b', 'center'); } else { x.beginPath(); x.arc(Rx + 14, base - 10, 5, 0, 7); x.fillStyle = now >= 0 ? TONE[now] : next ? C.warn : C.dim; x.fill(); }
      txt(x, T.check[q], Rx + 38, base, 31, 600, C.bone, 'left', 158);
      const val = end > 0 || off ? null : live(S, f, q, k); if (val) txt(x, val, gx0 - 10, base, 30, 600, col, 'right', gx0 - 10 - (Rx + 38 + 118));
      cols.forEach((o, j) => { const X = gx0 + j * cwid + cwid / 2, sN = end > 0 || (k >= o.c[q].k && o.a <= f.a) ? o.c[q].s ?? -1 : -1; x.fillStyle = sN >= 0 ? TONE[sN] : 'rgba(255,255,255,.12)'; if (sN >= 0) { const age = k - o.c[q].k, z = end > 0 || age > 9 ? 0 : 1 - age / 9, a = 12 * (1 + 0.5 * z * z), b = 12 * (1 + 1.7 * z); if (z > 0) { x.save(); x.globalAlpha = 0.4 * z; rr(x, X - b, base - 10 - b, 2 * b, 2 * b, 5 + 5 * z); x.fill(); x.restore(); } rr(x, X - a, base - 10 - a, 2 * a, 2 * a, 5); x.fill(); } else { rr(x, X - 11, base - 21, 22, 22, 5); x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 2; x.stroke(); } });
    });
    { const Y = y + 574, g = r.hi >= 0 && (end > 0 || k >= r.hi) ? r : S.reps.filter(o => o.hi >= 0 && o.hi <= k).pop(); x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(Rx, Y - 32, Rr - Rx, 2); txt(x, T.top, Rx, Y, 29, 500, C.soft); txt(x, end > 0 ? feltSay(heavy) : g ? feltSay(S.felt[g.hi]) : '…', Rr, Y, 30, 700, C.bone, 'right'); }
    // 관절 각도: 다섯 칸. 지금 값과 지난 2초의 움직임
    { const Y = y + 594, hh = 102, gap = 8, wide = [1.08, 1.08, 0.8, 0.96, 1.08], unit = (CW - 4 * gap) / 5, cells = [[T.ang.elbow, ['elL', 'elR'], 40, 180], [T.ang.raise, ['shL', 'shR'], 0, 180], [T.ang.trunk, ['trunk'], -30, 30], [T.ang.lines, ['sho', 'hip'], -30, 30], [T.ang.knee, ['knL', 'knR'], 110, 180]], kq = end > 0 ? S.n - 1 : still2(k);
      let X9 = Lx; cells.forEach(([name, qs, a0, a1], i) => { const w5 = unit * wide[i], X0 = X9; X9 += w5 + gap; x.fillStyle = 'rgba(255,255,255,.075)'; rr(x, X0, Y, w5, hh, 6); x.fill(); txt(x, name, X0 + 10, Y + 27, 26, 500, C.soft, 'left', w5 - 20);
        const say = q => { const v = angAt(A, q, kq); return Number.isFinite(v) ? n0(Math.abs(v)) + '°' : '–'; }, tri = (X, s) => { x.beginPath(); x.moveTo(X + 9 * s, Y + 51); x.lineTo(X - 7 * s, Y + 42); x.lineTo(X - 7 * s, Y + 60); x.closePath(); x.fillStyle = C.mace; x.fill(); };
        if (end > 0) { const [lo, hi] = S.span[i]; if (name === T.ang.trunk) { const mx5 = X0 + w5 / 2; tri(X0 + 15, -1); digits(x, n0(Math.max(0, -lo)) + '°', X0 + 26, Y + 62, 30, 700, C.bone); digits(x, n0(Math.max(0, hi)) + '°', X0 + w5 - 26, Y + 62, 30, 700, C.bone, 'right'); tri(X0 + w5 - 15, 1); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(mx5 - 1, Y + 42, 2, 18); } else if (a0 < 0) qs.forEach((q, j) => { const xx = X0 + 9 + j * (w5 - 12) / 2, tw = txt(x, [T.S, T.P][j][0], xx, Y + 62, 27, 500, C.soft); digits(x, n0(S.tilt[j]) + '°', xx + tw + 3, Y + 63, 31, 700, C.bone); }); else digits(x, Number.isFinite(lo) ? `${n0(lo)}–${n0(hi)}°` : '–', X0 + 10, Y + 63, 34, 700, C.bone); }
        else if (qs.length > 1) qs.forEach((q, j) => { const tag = qs[0] === 'sho' ? [T.S, T.P][j] : [T.L, T.R][j], xx = X0 + 9 + j * (w5 - 12) / 2, tw = txt(x, tag.length > 1 ? tag[0] : tag, xx, Y + 62, 27, 500, C.soft); digits(x, say(q), xx + tw + 3, Y + 63, 31, 700, C.bone); });
        else { const v = angAt(A, qs[0], kq), dw = digits(x, say(qs[0]), X0 + 10, Y + 63, 35, 700, C.bone); if (Number.isFinite(v) && Math.abs(v) >= 1) { tri(X0 + 10 + dw + 24, v > 0 ? 1 : -1); } }
        x.save(); rr(x, X0 + 8, Y + 71, w5 - 16, 25, 3); x.clip(); const span = end > 0 ? S.n - S.k0 : 2 * A.F, YY = v => Y + 94 - 21 * clamp((v - a0) / (a1 - a0)); if (a0 < 0) { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X0 + 8, YY(0) - 1, w5 - 16, 2); }
        qs.slice().reverse().forEach(q => { const j = qs.indexOf(q); x.beginPath(); let on = false; for (let m = Math.max(S.k0, Math.floor(kq) - span); m <= kq; m++) { const v = A.ang[q][m]; if (!Number.isFinite(v)) { on = false; continue; } const xx = X0 + 8 + (w5 - 22) * (1 - (kq - m) / span); on ? x.lineTo(xx, YY(v)) : x.moveTo(xx, YY(v)); on = true; } x.strokeStyle = j ? 'rgba(245,242,235,.42)' : C.mace; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke(); }); x.restore(); }); }
    // 한 줄 코칭
    const tip = tipAt(S, k, r, end), tc = tip.s == null ? null : TONE[tip.s], by = y + 708; x.fillStyle = tc || 'rgba(255,255,255,.1)'; rr(x, Lx, by, CW, 50, 6); x.fill();
    if (tc && end <= 0 && k - S.k0 > 9) { let d = 0; for (let i = 1; i <= 8; i++) if (tipAt(S, k - i, repAt(S, k - i), 0).t !== tip.t) { d = i; break; } if (d) { x.fillStyle = `rgba(255,255,255,${0.75 * (1 - d / 9)})`; x.fill(); } } txt(x, tip.t, Lx + 18, by + 36, 36, 600, tc ? '#0b0b0b' : C.bone, 'left', CW - 36); x.restore();
  };
  // 큰 점수 · 스윙 번호 · 한 줄이 가리키는 스윙: 점수를 잃고 끝난 스윙은 0.9초 더 보여 주고, 다음 스윙이 점수를 잃으면 바로 넘어간다
  const faceAt = (S, k, r) => { const q = r.gap ? null : S.reps[S.reps.indexOf(r) - 1]; return q && q.score < 100 && k - q.b < 0.9 * S.A.F && !liveLost(r, k) ? q : r; };
  // 아직 판정 전이면 지금까지의 값, 판정이 났으면 굳은 값
  const live = (S, r, q, k) => {
    const c = r.c[q], A = S.A, cm = A.sc * 100, ki = clamp(Math.floor(k), 0, A.n - 1); if (k >= c.k) return c.s == null ? null : valueOf(q, c);
    const sp = X => { let a = 9, b = -9; for (let i = r.a; i <= ki; i++) { a = Math.min(a, X[i][0]); b = Math.max(b, X[i][0]); } return Math.max(0, b - a) * cm; }, m = S.G.med;
    if (q === 'elbow') { const v = (A.one ? [13 + Math.max(0, A.who[ki])] : [13, 14]).filter(e => armA(A, e, k) > 0.4).map(e => (A.P[ki][e - 2][1] - A.P[ki][e][1]) * cm); return v.length ? valueOf(q, { v: Math.min(...v) }) : null; }
    if (q === 'hands') { const v = (A.grip[ki][1] - A.ear[ki][1]) * cm; return v >= 40 ? T.waist : v >= 15 ? T.chest : valueOf(q, { v }); }
    if (q === 'head' || q === 'hips') return n0(sp(q === 'head' ? A.head : A.hip)) + ' cm';
    if (q === 'width') return n0(sp(A.ball) / m.wide * 100) + '%'; if (q === 'speed') return n0(Math.max(0, ...S.G.sp.slice(r.a, ki + 1)) / m.speed * 100) + '%';
    if (q === 'tempo' && c.from < r.a) return '…';
    return d_(k >= c.from ? n2((Math.floor(k) - c.from + (q === 'pause' ? 1 : 0)) / A.F) : n2(0)) + ' s';   // 박자 · 흐름: 지금까지 흐른 시간
  };
  const worst = r => CHECKS.filter(q => r.c[q].s != null && r.c[q].s < 2).sort((a, b) => r.c[a].s - r.c[b].s)[0];
  const tipAt = (S, k, r, end) => {
    if (end > 0) { const f = S.G.fix[0]; return f ? { t: T.fix[f.q], s: 1 } : { t: T.setclean, s: 2 }; } if (r.gap) return { t: r.missed ? T.missed : T.rest, s: null };
    const lost = o => CHECKS.filter(q => seen(o, q, k) && o.c[q].s < 2), say = (o, L, q) => { const n = S.reps.indexOf(o) + 1, c = o.c; return L.includes('width') && L.includes('speed') ? { t: T.tip.both(n, c, S.G.med), s: Math.min(c.width.s, c.speed.s) } : { t: T.tip[q](n, c[q], S.G.med), s: c[q].s }; };
    const L = lost(r); if (L.length) return say(r, L, L.sort((a, b) => r.c[b].k - r.c[a].k)[0]);   // 방금 잃은 것
    const f = faceAt(S, k, r); if (f !== r) return say(f, lost(f), worst(f)); const last = S.reps.filter(o => o.b - 1 <= k).pop(); return last && last.score === 100 ? { t: T.clean(S.reps.indexOf(last) + 1, last.c), s: 2 } : { t: T.cue, s: null };
  };

  // ── 한 장 ─────────────────────────────────────────────
  const where = t => { t = clamp(t, 0, dur - 1e-6); const si = sets.findIndex(S => t < S.t2), S = sets[si], end = t >= S.t1 ? ease((t - S.t1) / 0.25) || 0.001 : 0, k = end > 0 ? S.n - 1 : Math.min(S.n - 1, Math.round((S.k0 + (t - S.t0) * S.A.F) * 1e6) / 1e6); return { S, si, k, end }; };
  const draw = (x, t, still = 0) => { const { S, si, k, end } = where(t), r = repAt(S, k); held = still > 0; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; scene(x, S, k, r, end, still); if (hasPanel) panel(x, S, si, k, r, end); };
  // 이 순간의 숫자(멈췄을 때 보이는 칸)
  const moment = t => { const { S, k, end } = where(t), ki = clamp(Math.round(k), 0, S.n - 1), A = S.A, r = repAt(S, k), v = S.felt[ki]; return { ok: Number.isFinite(v), end, v, kg: kg ? v * kg : null, say: Number.isFinite(v) ? feltT(v) : null, line: Number.isFinite(v) ? feltLine(v) : '', phase: S.ph[ki], h: Math.round(S.hgt[ki]), speed: S.G.sp[ki], swing: S.reps.indexOf(r) + 1 }; };
  const timeOf = (S, k) => S.t0 + (clamp(k, S.k0, S.n - 1) - S.k0) / S.A.F;
  return { W, H, YV, VH, dur, sets, total, draw, where, moment, timeOf, feltSay, feltT, T };
}
