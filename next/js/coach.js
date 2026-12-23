// coach.js — 코치 화면을 그린다. 위: 숫자판(점수 · 단계 · 체감 무게 · 속도 · 높이 그래프 · 회마다 8가지 점검 · 관절 각도), 아래: 올린 영상 위에 관절선 · 각도 · 번호표 · 방망이 길 · 체감 무게 · 코치 그림자.
// 모든 그림이 시각 t의 함수라 보는 화면과 저장한 영상이 똑같다. 못 잰 값은 그리지 않고, 앞뒤가 잘린 스윙은 채점하지 않는다.
import { gradeSet, CHECKS, phaseAt, handAt, toFix } from './grade.js?v=10';
import { placeBadges } from './badges.js?v=10';
import { shadowOf, HID } from './shadow.js?v=10';
import { FILM } from './words.js?v=10';
import { drawOrbit, drawFloor, lens } from './orbit.js?v=10';
import { feel, haftOf } from './solid.js?v=10';

export const FPS = 30, PANEL = 776;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a, b, u) => a + (b - a) * u, ease = u => { u = clamp(u); return u * u * (3 - 2 * u); };
const C = { bone: '#F5F2EB', soft: 'rgba(245,242,235,.66)', dim: 'rgba(245,242,235,.38)', mace: '#63CDF6', good: '#8FE26C', warn: '#FFB43C', bad: '#FF5B6B', ink: '#0C1016' };
const TONE = [C.bad, C.warn, C.good], n0 = v => String(Math.round(v)), n1 = v => v.toFixed(1), n2 = v => v.toFixed(2);
const BONE = [[11, 12, 'head'], [11, 23, 'head'], [12, 24, 'head'], [23, 24, 'hips'], [23, 25, 'hips'], [25, 27, 'hips'], [24, 26, 'hips'], [26, 28, 'hips'], [11, 13, 'arm'], [13, 15, 'arm'], [12, 14, 'arm'], [14, 16, 'arm']];
const BLANK = Object.fromEntries(CHECKS.map(q => [q, { v: NaN, d: 0, r: 0, s: null, k: 1e9, k1: 1e9, from: 1e9 }]));
const SHADE = [[0, 1], [0, 6], [1, 7], [6, 7], [0, 2], [2, 4], [1, 3], [3, 5]];   // 그림자에 긋는 뼈(shadow.js의 자리 번호)

// video: { w, h } 원본 크기 · sets0: [{ id, A, dark }] · getImg(세트, 장) → 그릴 수 있는 그림(영상 요소) 또는 null
// foot = 아래에서 가려지는 높이(인스타는 아래 360px을 캡션이 덮는다. 방망이의 가장 낮은 점까지 그 위에 담는다)
// ui = 손으로 만지는 화면(방망이를 잡으라는 표시를 그린다) · fin = 그 스윙이 끝난 뒤의 판정으로 그린다(저장하는 사진) · kg = 방망이 무게(모르면 0, 그러면 「몇 배」로 말한다) · cm = 키 · W/top/mx = 폭 · 숫자판 시작 · 좌우 여백 · tall = 전체 높이(0이면 vh[0]~vh[1] 안에서 영상에 맞춘다)
export function makeCoach(video, sets0, getImg, { lang = 'en', W = 912, top = 14, tall = 0, vh = [780, 1080], hold = 1.8, mx = 26, kg = 0, cm: HT = 170, panel: hasPanel = true, open = false, ui = false, fin = false, foot = 0 } = {}) {
  const T = FILM[lang] || FILM.en, KO = lang === 'ko', ES = lang === 'es', YV = hasPanel ? top + PANEL : top, U = video.h, d_ = s => (ES ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s);
  const sets = sets0.map(o => { const G = gradeSet(o.A, o.Q), reps = G.reps.filter(r => r.full && r.k < o.A.n - 4); return reps.length ? { ...o, G, reps, k0: Math.max(0, reps[0].a), n: Math.min(o.A.n, reps[reps.length - 1].b + 1) } : null; }).filter(Boolean);
  if (!sets.length) return { empty: true };
  // 채점한 스윙 사이에 빈 곳(쉬는 구간 · 끝까지 안 보인 스윙)이 있으면 앞 스윙의 점수나 색을 끌고 가지 않게 따로 자리를 둔다. missed = 그 안에 채점하지 못한 스윙이 있다
  for (const S of sets) { S.all = []; let z = S.k0; for (const r of S.reps) { if (r.a > z) { const a = z, b = r.a; S.all.push({ a, b, k: 1e9, full: false, gap: true, missed: S.G.reps.filter(o => !o.full && o.k >= a && o.k < b).length, hi: -1, score: null, ghost: null, light: null, land: 1e9, c: BLANK }); } S.all.push(r); z = r.b; } }
  const total = sets.reduce((a, S) => a + S.reps.length, 0);

  // ── 화면에 담을 자리: 방망이가 지나는 폭과 머리~무릎은 꼭, 발은 되면 담는다 ──
  for (const S of sets) {
    const A = S.A, tor = A.sho.slice(S.k0, S.n).reduce((s, p, i) => s + Math.hypot(p[0] - A.hip[S.k0 + i][0], p[1] - A.hip[S.k0 + i][1]), 0) / (S.n - S.k0), r = A.R + 0.12 * tor;
    let x0 = 9, x1 = -9, y0 = 9, yk = -9, yf = -9, yb = -9;
    for (let k = S.k0; k < S.n; k++) { const b = A.ball[k], P = A.P[k]; x0 = Math.min(x0, b[0] - r, P[11][0], P[13][0]); x1 = Math.max(x1, b[0] + r, P[12][0], P[14][0]); y0 = Math.min(y0, b[1] - r, A.head[k][1] - 0.42 * tor); yk = Math.max(yk, b[1] + r, (P[25][1] + P[26][1]) / 2 + 0.2 * tor); yf = Math.max(yf, A.ank[k][1] + 0.3 * tor); yb = Math.max(yb, b[1] + 0.6 * A.R); }
    S.need = { x0: x0 * U, x1: x1 * U, y0: y0 * U, yk: yk * U, yf: yf * U, yb: yb * U };
  }
  const VH = tall ? tall - YV : Math.round(clamp(Math.max(...sets.map(({ need: q }) => (Math.min(q.yf, U) - Math.max(0, q.y0)) * Math.max(W / video.w, W / (q.x1 - q.x0)))), vh[0], vh[1])), H = YV + VH, VB = H - foot;   // VB = 가려지지 않는 아래 끝
  for (const S of sets) {
    const q = S.need, wide = W / (q.x1 - q.x0), cover = Math.max(W / video.w, VH / video.h), full = Math.min(wide, VH / (q.yf - q.y0)), least = Math.min(wide, VH / (q.yk - q.y0));
    const hv = VH - foot, s = foot ? Math.min(wide, hv / (q.yb - q.y0)) : full >= cover ? full : Math.min(least, cover), w = W / s, h = VH / s;
    S.s = s; S.y = YV; S.ox = w <= video.w ? clamp((q.x0 + q.x1) / 2 - w / 2, 0, video.w - w) : (video.w - w) / 2;
    S.oy = foot ? clamp(q.y0, 0, Math.max(0, video.h - hv / s)) : h <= video.h ? clamp(h >= q.yf - q.y0 ? (q.y0 + q.yf) / 2 - h / 2 : q.y0, 0, video.h - h) : (video.h - h) / 2;
    S.bands = w > video.w + 1 || S.oy + h > video.h + 1;
  }
  let cur = sets[0]; const pr = p => [(p[0] * U - cur.ox) * cur.s, cur.y + (p[1] * U - cur.oy) * cur.s];

  for (const S of sets) {
    const A = S.A, cm = A.sc * 100; S.cx = A.ank.slice(S.k0, S.n).reduce((a, p) => a + p[0], 0) / (S.n - S.k0);
    S.hgt = A.ball.map((p, k) => (A.sho[k][1] - p[1]) * cm); S.ph = Array.from({ length: A.n }, (_, k) => phaseAt(A, k));
    Object.assign(S, feel(A, S.Q, S.reps));   // felt = 장마다의 체감 무게(배) · guess = 어림에 기댄 몫
    const pc = (qs, u) => { const v = qs.flatMap(q => A.ang[q].slice(S.k0, S.n)).filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.round(u * (v.length - 1))] : NaN; };
    S.span = [['elL', 'elR'], ['shL', 'shR'], ['trunk'], ['sho', 'hip'], ['knL', 'knR']].map(q => [pc(q, 0.02), pc(q, 0.98)]); S.tilt = ['sho', 'hip'].map(q => Math.max(-pc([q], 0.02), pc([q], 0.98)));
    S.reps.forEach(r => {   // 코치 그림자: 같은 쪽으로 돈 방덕 코치의 스윙을 이 사람의 키 · 발 자리에 맞춘다
      const m = (X, d) => { let z = 0; for (let k = r.a; k < r.b; k++) z += X[Math.min(k, A.n - 1)][d]; return z / (r.b - r.a); };
      const g = A.back ? shadowOf(A.one, A.alt, r.dir) : null; r.ghost = g && { ...g, x: m(A.ank, 0), y: m(A.hip, 1), z: HT / 100 / A.sc / 1000 };
      let hi = -1; for (let k = r.a; k < Math.min(r.b, A.n); k++) if (Number.isFinite(S.felt[k])) { if (S.guess[k] < 0.5 && (hi < 0 || S.felt[k] > S.felt[hi])) hi = k; } r.hi = hi;   // 가장 무거운 순간은 화면에서 바로 계산한 장에서만 고른다
      const w6 = Math.max(3, Math.round(0.2 * A.F)); r.light = null; for (let k = r.a; k + w6 <= Math.min(r.b, A.n); k++) { let s = 0; for (let i = 0; i < w6; i++) s += S.felt[k + i]; s /= w6; if (Number.isFinite(s) && (!r.light || s < r.light.v)) r.light = { v: s, k: k + (w6 >> 1) }; }   // 가장 가벼운 때는 한 장이 아니라 0.2초의 평균으로
      r.land = Math.max(...CHECKS.filter(q => r.c[q].s != null).map(q => r.c[q].k));   // 여덟 칸이 다 찬 장. 점수는 그때 나온다
    });
  }
  // ── 시간표: 여는 장면 → 세트마다 스윙과 평균 카드 ──
  // 여는 장면: 방망이가 떨어지는 마지막 0.5초를 원래 속도로 보고 가장 무거운 순간에 멈춘다. 영상이 걷히고 몸이 서서, 멈춘 그대로 옆모습까지 보인다. 그다음 원래 속도로 휘둘러 다음 스윙의 가장 무거운 순간에서 영상과 다시 겹친다
  const OP = open ? (() => {
    let o = null; for (const S of sets) S.reps.forEach((r, i) => { if (r.hi < 0) return; const q = S.reps[i + 1], pair = r.turn && q && q.turn && q.hi >= 0 && q.a === r.b, c = S.felt[r.hi] + (pair ? 20 : r.turn ? 10 : 0); if (!o || c > o.c) o = { c, S, r, k1: r.hi, k2: pair ? q.hi : r.hi, turn: r.turn }; });
    if (!o) return null; const len = o.turn ? 7.6 : 2.6; return { ...o, drop: 0.5, len, hit: len - 1.65, go: Math.max(2.9, len - 1.65 - (o.k2 - o.k1) / o.S.A.F) };   // go = 멈췄던 몸이 다시 휘두르기 시작하는 때 · hit = 그 스윙의 가장 무거운 순간에 닿아 멈추는 때
  })() : null, t00 = OP ? OP.len : 0;
  let dur = t00; for (const S of sets) { S.t0 = dur; S.t1 = dur + (S.n - S.k0) / S.A.F; S.t2 = S.t1 + hold; dur = S.t2; }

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
  const small = document.createElement('canvas'); small.width = 48; small.height = 27; const sx = small.getContext('2d'), mid = document.createElement('canvas'); mid.width = 192; mid.height = 118; const mdx = mid.getContext('2d'), tiny = document.createElement('canvas'); tiny.width = 4; tiny.height = 3; const tnx = tiny.getContext('2d');
  // 무게로 말하기: 무게를 알면 kg, 모르면 배수
  const feltT = v => (kg ? [n0(v * kg), 'kg'] : [d_(n1(v)), T.unitX]), feltLine = v => (kg ? T.ofKg(n1(v), kg) : T.ofMace), feltSay = v => { const [a, b] = feltT(v); return b === 'kg' ? (KO ? a + 'kg' : a + ' kg') : a + b; };
  const loadT = S => (S.A.one ? T.load : T.load2), nowT = S => (S.A.one ? T.feltNow : T.feltNow2);   // 두 손이면 두 손에 걸리는 무게를 합친 값이다
  let held = false; const still2 = k => (held ? Math.round(k) : 2 * Math.floor(k / 2 + 1e-6));   // 빠르게 바뀌는 숫자는 두 장에 한 번 고쳐 읽히게 한다. 멈추면 그 장의 값 그대로

  const valueOf = (q, c) => (q === 'hands' ? [T.neck, T.ears, T.high][handAt(c.v)] : q === 'tempo' || q === 'pause' ? d_(n2(c.v)) + ' s' : q === 'width' || q === 'speed' ? n0((1 + c.d) * 100) + '%' : (q === 'elbow' ? (c.v < -0.5 ? '−' : '+') : '') + n0(Math.abs(c.v)) + ' cm');
  // 지금 이 스윙에서 이미 판정이 난 점검. 멈춘 화면(rest)과 저장한 사진(fin)은 그 스윙이 끝난 뒤의 판정으로 그린다: 멈추고 보는 사람은 이 스윙이 궁금하다
  let rest = false; const over = (r, k) => (r && r.full ? Math.max(k, r.b - 1) : k), J = (r, k) => (fin || rest ? over(r, k) : k), seen = (r, q, k) => r.c[q].s != null && J(r, k) >= r.c[q].k;
  // 그 시각까지 이미 잃은 것(멈춰도 그대로): 방금 끝난 스윙의 말을 읽으려고 멈춘 사람에게서 그 말을 치우지 않는다
  const liveLost = (r, k) => CHECKS.reduce((a, q) => a + (r.c[q].s != null && k >= r.c[q].k ? 2 - r.c[q].s : q === 'hips' && r.c.hips.s === 0 && k >= r.c.hips.k1 ? 1 : 0), 0);
  const landed = (r, k) => r.full && r.score != null && k >= r.a && J(r, k) >= r.land;   // 점수는 여덟 칸이 다 찬 뒤에 한 번에 나온다
  const tone = (r, qs, k) => { if (!r || !r.full) return C.bone; let v = 3; for (const q of qs) if (seen(r, q, k)) v = Math.min(v, r.c[q].s); else if (q === 'hips' && J(r, k) >= r.c.hips.k1) v = Math.min(v, 1); return v > 2 ? C.bone : TONE[v]; };   // 선 색: 판정이 난 부위만 바뀐다
  const repAt = (S, k) => S.all.find(r => k >= r.a && k < r.b) || [...S.all].reverse().find(r => r.b <= k) || S.all[0];

  // ── 영상 쪽 ─────────────────────────────────────────────
  const armA = (A, j, k) => (A.arm[j] ? clamp((at(A.arm[j], k) - 0.38) * 3.3) : j > 26 ? 0.55 : 1);
  // 적힌 팔꿈치 각도와 화면에 보이는 각도가 벌어진 정도(0~1). 팔이 카메라 쪽으로 접혀 앞뒤 어림이 많이 든 값이다
  const elbow2 = (A, q, i) => { const [s, e, w] = (q === 'elL' ? [11, 13, 15] : [12, 14, 16]).map(j => A.P[i][j]), d = Math.abs(Math.atan2(s[1] - e[1], s[0] - e[0]) - Math.atan2(w[1] - e[1], w[0] - e[0])) * 180 / Math.PI; return clamp((Math.abs((d > 180 ? 360 - d : d) - A.ang[q][i]) - 13) / 8); };
  // 앞뒤 sec초를 가까운 쪽에 무게를 두고 고른다. 값이 없는 곳은 앞의 값
  const smooth = (v, w) => { let was = v.find(Number.isFinite) || 0; return v.map((_, i) => { let s = 0, n = 0; for (let j = Math.max(0, i - w); j <= Math.min(v.length - 1, i + w); j++) if (Number.isFinite(v[j])) { const f = 1 - Math.abs(j - i) / (w + 1); s += v[j] * f; n += f; } return n ? (was = s / n) : was; }); };
  for (const S of sets) S.vague = Object.fromEntries(['elL', 'elR'].map(q => { const v = Array.from({ length: S.A.n }, (_, i) => (Number.isFinite(S.A.ang[q][i]) ? elbow2(S.A, q, i) : NaN)); return [q, [smooth(v, Math.round(0.4 * S.A.F)), smooth(v, Math.round(0.12 * S.A.F))]]; }));
  const vagueAt = (S, q, k) => (q === 'knL' || q === 'knR' ? 1 : S.vague[q] ? at(S.vague[q][held ? 1 : 0], k) : 0);   // 달리는 동안은 천천히 흐려지고 밝아지게, 멈추면 그 순간의 값으로
  const angAt = (A, q, k) => { const i = clamp(Math.round(k), 0, A.n - 1); return A.ang[q][i]; };
  const body = (x, S, k, r, mark) => {
    const A = S.A, p = {}, col = { head: tone(r, ['head'], k), hips: tone(r, ['hips'], k), arm: tone(r, ['elbow', 'hands'], k) };
    if (mark && { elbow: 1, hands: 1, head: 1, hips: 1 }[mark]) col[{ elbow: 'arm', hands: 'arm', head: 'head', hips: 'hips' }[mark]] = C.warn;
    for (const j of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) p[j] = pr(joint(A, k, j));
    const L = BONE.map(([i, j, g]) => [p[i], p[j], col[g], Math.min(armA(A, i, k), armA(A, j, k))]).concat([[[(p[11][0] + p[12][0]) / 2, (p[11][1] + p[12][1]) / 2], pr(at(A.head, k)), col.head, 1]]).filter(o => o[3] > 0.03);
    x.save(); x.lineCap = 'round'; x.lineJoin = 'round'; for (const pass of [0, 1]) for (const [a, b, c, al] of L) { x.globalAlpha = al * (pass ? 1 : 0.5); x.strokeStyle = pass ? c : '#000'; x.lineWidth = pass ? 6.5 : 12.5; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
    if (!getImg(S, 0)) {   // 영상이 없는 예시: 머리 동그라미와 손에서 자루까지를 이어 준다
      const h = pr(at(A.head, k)), g = pr(at(haftOf(A), k)), one = A.who ? A.who[clamp(Math.round(k), 0, S.n - 1)] : -1; x.globalAlpha = 1; x.strokeStyle = '#fff'; x.lineWidth = 6.5; for (const w of [15, 16]) if (!(one === 0 && w === 16) && !(one === 1 && w === 15)) { x.beginPath(); x.moveTo(...p[w]); x.lineTo(...g); x.stroke(); } x.beginPath(); x.arc(...h, 0.105 * U * S.s / A.sc, 0, 7); x.fillStyle = '#18202C'; x.fill(); x.stroke();
    }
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

  // 멈춘 순간의 무게판: 방망이에서 가장 먼 구석에 둔다. 몸통 · 각도 글자 · 번호표 · 팔은 가리지 않는다. 손까지 선을 잇는다
  const plate = (x, S, k, f, bp, gr, still, J) => {
    const A = S.A, e = ease(still), [a, b] = feltT(f), g = at(S.guess, k), pu = at(A.pull, k), tot = Math.round(f * kg), more = v => (Number.isInteger(v) ? String(v) : d_(n1(v)));
    const why = f >= 1.5 && g < 0.5 && pu[1] / (Math.hypot(...pu) || 1) > 0.87, part = why ? [`${T.own} ${kg ? d_(String(kg)) : '1'}`, `${T.moving} ${kg ? more(tot - kg) + ' kg' : d_(n1(Math.round(f * 10) / 10 - 1)) + (KO ? '배' : '×')}`] : null, line = g > 0.5 ? T.unsure : kg ? feltLine(f) : `${T.hold} ${T.x('1')}`;   // why = 무게가 거의 똑바로 아래로 당겨서, 방망이 무게와 움직임을 그냥 더해도 되는 순간
    x.save(); x.font = `700 112px ${BC}`; const wn = x.measureText('0').width * 1.02 * a.replace(/\D/g, '').length + (/[.,]/.test(a) ? 28 : 0); font(x, b, b === '×' ? 84 : 50, 700); const wb = x.measureText(b).width, ab = a === '0' || a === d_('0.0') ? T.near : T.about; font(x, ab, 34, 600); const wa = x.measureText(ab).width; font(x, loadT(S), 29, 600); const w1 = x.measureText(loadT(S)).width; font(x, part ? part.join(' + ') : line, 31, 600); const w = Math.max(wa + wn + wb + 26, w1, x.measureText(part ? part.join(' + ') : line).width + (part ? 14 : 0)) + 40, h = part ? 214 : 196;
    const y0 = YV + 64, y1 = Math.max(y0, S.rule - h - 70), R = A.R * U * S.s + 7, hd = pr(at(A.head, k)), sp = S.spot[clamp(Math.floor(k), S.k0, S.n - 1) - S.k0] || {}, box = [];
    const add = (c, bw, bh, wt) => { if (c) box.push([c[0] - bw / 2, c[1] - bh / 2, c[0] + bw / 2, c[1] + bh / 2, wt]); };
    add(sp.L, 92, 54, 6); add(sp.R, 92, 54, 6); for (const i of [1, 2, 3, 4]) add(sp[i], 54, 54, 6); for (const j of [13, 14, 15, 16]) add(J[j], 44, 44, 5); add(bp, 2.6 * R, 2.6 * R, 30); add(hd, 110, 140, 30); { const q = [11, 12, 23, 24].map(j => J[j]), xs = q.map(o => o[0]), ys = q.map(o => o[1]); box.push([Math.min(...xs) - 16, Math.min(...ys), Math.max(...xs) + 16, Math.max(...ys) + 50, 40]); } for (const q of out.keep) box.push([...q, 60]);
    let best = null; for (const [d, X0] of [[1, W - mx - w], [-1, mx], ...out.keep.filter(q => q[0] < W / 4).map(q => [-1, q[2] + 8])]) for (let y = y0; y <= y1 + 0.5; y += Math.max(1, Math.min(20, y1 - y0 || 1))) { let c = -26 * Math.hypot(X0 + w / 2 - bp[0], y + h / 2 - bp[1]); for (const [a0, b0, a1, b1, wt] of box) c += wt * Math.max(0, Math.min(a1, X0 + w + 6) - Math.max(a0, X0 - 6)) * Math.max(0, Math.min(b1, y + h + 6) - Math.max(b0, y - 6)); if (!best || c < best.c) best = { c, d, y, X: X0 }; }
    const to = best.d, X = best.X, Y = best.y + (1 - e) * 14, cx0 = to > 0 ? X : X + w, ly = clamp(gr[1], Y + 24, Y + h - 24); x.globalAlpha = e;
    for (const [lw, c] of [[7, 'rgba(8,12,18,.6)'], [2.5, '#fff']]) { x.strokeStyle = c; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(cx0 - to, ly); x.lineTo(...gr); x.stroke(); } x.beginPath(); x.arc(...gr, 9, 0, 7); x.fillStyle = '#fff'; x.fill();
    x.fillStyle = 'rgba(8,12,18,.95)'; rr(x, X, Y, w, h, 10); x.fill(); x.fillStyle = '#fff'; x.fillRect(to > 0 ? X : X + w - 4, Y + 14, 4, h - 28);
    const p = X + 22; txt(x, loadT(S), p, Y + 40, 29, 600, C.soft); x.globalAlpha = e * (1 - 0.42 * g); txt(x, ab, p, Y + 138, 34, 600, C.bone); const dw = digits(x, a, p + wa + 10, Y + 138, 112, 700, '#fff'); txt(x, b, p + wa + 10 + dw + (b === '×' ? 2 : 8), Y + 138, b === '×' ? 84 : 50, 700, '#fff'); x.globalAlpha = e; if (!part) txt(x, line, p, Y + 178, 31, 600, C.soft);
    else { const bw = w - 44, a1 = (bw - 5) / f; x.fillStyle = '#fff'; rr(x, p, Y + 156, a1, 13, 3); x.fill(); x.fillStyle = C.mace; rr(x, p + a1 + 5, Y + 156, bw - 5 - a1, 13, 3); x.fill(); let q = p + txt(x, part[0], p, Y + 200, 31, 600, '#fff'); q += txt(x, ' + ', q, Y + 200, 31, 600, C.soft); txt(x, part[1], q, Y + 200, 31, 600, C.mace); }   // 까닭: 방망이 제 무게 + 휘둘러서 더해진 무게
    x.restore();
  };

  // 잡고 돌리는 동안의 무게: 손가락에 가리지 않게 방망이 끝 위(위가 좁으면 몸 쪽 옆)에 띄운다
  const bubble = (x, S, k, f, bp, R) => {
    const [a, b] = feltT(f), g = at(S.guess, k), ab = T.about; x.save(); x.font = `700 118px ${BC}`; const wn = x.measureText('0').width * 1.02 * a.replace(/\D/g, '').length + (/[.,]/.test(a) ? 30 : 0); font(x, b, b === '×' ? 84 : 52, 700); const wb = x.measureText(b).width; font(x, ab, 34, 600); const wa = x.measureText(ab).width, w = wa + wn + wb + 62, h = 128;
    const up = bp[1] - R - h - 118 > YV + 12, side = bp[0] > W / 2 ? -1 : 1, X = clamp(up ? bp[0] - w / 2 : bp[0] + side * (R + 90) - (side < 0 ? w : 0), mx, W - mx - w), Y = up ? bp[1] - R - h - 118 : clamp(bp[1] - h / 2, YV + 60, VB - h - 20);
    x.fillStyle = 'rgba(8,12,18,.86)'; rr(x, X, Y, w, h, 14); x.fill(); x.globalAlpha = 1 - 0.42 * g; txt(x, ab, X + 20, Y + 104, 34, 600, C.bone); const dw = digits(x, a, X + 30 + wa, Y + 104, 118, 700, '#fff'); txt(x, b, X + 30 + wa + dw + (b === '×' ? 2 : 8), Y + 104, b === '×' ? 84 : 52, 700, '#fff'); x.restore();
  };

  const elbowOf = (S, k) => { const A = S.A, i = clamp(Math.round(k), 0, A.n - 1); return !A.one ? (A.P[i][13][0] < A.P[i][14][0] ? 13 : 14) : 13 + Math.max(0, A.who[i]); };
  // 번호표 넷과 팔꿈치 각도 글자 둘의 자리를 세트마다 한꺼번에 정한다. 안 보이는 팔에는 글자를 두지 않는다
  const seenArm = (S, e, k) => S.A.arm[e][clamp(Math.round(k), 0, S.A.n - 1)] > 0.5 && Number.isFinite(S.A.ang[e === 13 ? 'elL' : 'elR'][clamp(Math.round(k), 0, S.A.n - 1)]);
  const trunkAt = (A, k) => { const h = pr(at(A.hip, k)), s = pr(at(A.sho, k)), side = s[0] >= h[0] ? -1 : 1; return [lerp(h[0], s[0], 0.5) + side * 36, lerp(h[1], s[1], 0.5)]; };
  for (const S of sets) {
    cur = S; const A = S.A, F = []; S.side = [];
    for (let k = S.k0; k < S.n; k++) {
      const r = repAt(S, k), P = j => pr(A.P[k][j]), on = j => armA(A, j, k) > 0.3; let q1 = -9; for (let i = r.a; i <= k; i++) q1 = Math.max(q1, A.hip[i][0]); if (q1 < -8) q1 = A.hip[k][0]; const neck = [0, 1].map(d => (P(11)[d] + P(12)[d]) / 2), e = elbowOf(S, k);
      F.push({ grip: pr(haftOf(A)[k]), ball: pr(A.ball[k]), R: A.R * U * S.s + 7, el: P(e), elOn: armA(A, e, k) > 0.3, elL: seenArm(S, 13, k) ? P(13) : null, elR: seenArm(S, 14, k) ? P(14) : null, trunk: trunkAt(A, k), head: pr(A.head[k]), neck, hipEnd: [pr([q1, 0])[0], pr(A.hip[k])[1] + 34], joints: [11, 12, 13, 14, 15, 16, 23, 24].filter(on).map(j => [j, ...P(j)]), lines: BONE.filter(([a, b]) => b < 25 && on(a) && on(b)).map(([a, b]) => [P(a), P(b)]).concat([[neck, pr(A.head[k])]]) });
    }
    S.rule = foot ? Math.max(VB - 30, ...A.hip.slice(S.k0, S.n).map(p => pr(p)[1] + 128)) : H - 30;   // 폭을 재는 자의 높이
    S.spot = placeBadges(F, { left: mx - 26, right: W - mx + 26, top: YV, foot: S.rule - 90 });
  }

  // 여는 장면에는 숫자판이 아직 없으니 영상을 더 크게 깐다. 떨어지는 0.5초 동안의 방망이와 머리~무릎이 다 들어오는 만큼만. V는 S와 같되 자리만 다르다
  if (OP) {
    const { S, k1 } = OP, A = S.A, y = top + 384, hv = VB - y, hh = H - y, q = [9, -9, 9, -9], put = (p, m) => { q[0] = Math.min(q[0], p[0] - m); q[1] = Math.max(q[1], p[0] + m); q[2] = Math.min(q[2], p[1] - m); q[3] = Math.max(q[3], p[1] + m); };
    for (let k = Math.max(S.k0, Math.round(k1 - OP.drop * A.F)); k <= k1; k++) { put(A.ball[k], 1.5 * A.R); put(A.head[k], 0.09); for (const j of [11, 12, 13, 14, 25, 26]) put(A.P[k][j], 0.03); }
    const fit = Math.min(W / (q[1] - q[0]), hv / (q[3] - q[2])) / U, s = Math.max(W / video.w, foot ? fit : clamp(fit, hh / video.h, 1.2 * hh / video.h)), w = W / s, room = Math.max(0, video.h - hv / s);
    OP.V = Object.assign(Object.create(S), { s, y, ox: w <= video.w ? clamp((q[0] + q[1]) / 2 * U - w / 2, 0, video.w - w) : (video.w - w) / 2, oy: clamp((q[3] - q[2]) * U * s <= hv ? (q[2] + q[3]) / 2 * U - hv / s / 2 : q[3] * U - hv / s, 0, room) }); OP.V.bands = w > video.w + 1 || OP.V.oy + hh / s > video.h + 1;
  }

  // 영상이 끝나는 아래(캡션이 덮는 곳)는 몸을 돌리는 장면과 같은 먹색으로 녹인다. end = 영상의 아래 끝
  const endOf = S => S.y + (video.h - S.oy) * S.s, sink = (x, S) => { const e = endOf(S); if (!foot || e >= H - 2) return; const g = x.createLinearGradient(0, e - 96, 0, e + 4); g.addColorStop(0, 'rgba(13,17,24,0)'); g.addColorStop(0.7, 'rgba(13,17,24,.84)'); g.addColorStop(1, 'rgba(13,17,24,1)'); x.fillStyle = g; x.fillRect(0, e - 96, W, H - e + 96); };
  // 영상 한 장을 제자리에 깐다(잘라 둔 채로 돌아온다: 부른 쪽이 save · restore를 맡는다). 영상을 싣지 않는 예시에서는 짙은 바탕과 바닥 고리만 깔린다: 그 위에 관절선과 방망이가 그려진다
  const ground = (x, S, im, k) => {
    const Y = S.y, h = H - Y; x.beginPath(); x.rect(0, Y, W, h); x.clip(); x.imageSmoothingQuality = 'high'; x.fillStyle = C.ink; x.fillRect(0, Y, W, h);
    if (im) {
      if (S.bands) { sx.drawImage(im, 0, 0, 48, 27); x.save(); x.globalAlpha = 0.5; x.drawImage(small, 0, Y - 40, W, h + 80); x.restore(); } x.drawImage(im, -S.ox * S.s, Y - S.oy * S.s, video.w * S.s, video.h * S.s);
    } else { const g = x.createRadialGradient(W / 2, Y + 0.5 * h, 40, W / 2, Y + 0.5 * h, 0.8 * h); g.addColorStop(0, '#1C2532'); g.addColorStop(1, '#0D1118'); x.fillStyle = g; x.fillRect(0, Y, W, h); if (S.Q) drawFloor(x, S.Q, { rect: [0, Y, W, h], view: overlay(S), cam: { dist: S.Q.D }, a: 0.8, ball: at(S.Q.ball, k), R: S.A.R * S.A.sc }); }
    if (im && S.dark) { x.save(); x.globalCompositeOperation = 'soft-light'; x.globalAlpha = 0.7; x.fillStyle = '#fff'; x.fillRect(0, Y, W, h); x.restore(); }   // 역광: 몸이 까맣게 묻힌 영상만 그늘을 올린다
    if (im) sink(x, S);
  };
  const scene = (x, S, k, r, end, still) => {
    const grab = still > 1; still = Math.min(1, still); cur = S; const A = S.A, cm = A.sc * 100, ki = clamp(Math.round(k), 0, S.n - 1), im = getImg(S, ki);
    x.save(); ground(x, S, im, k);
    const g = x.createLinearGradient(0, YV, 0, YV + 90); g.addColorStop(0, 'rgba(8,10,14,.45)'); g.addColorStop(1, 'rgba(8,10,14,0)'); x.fillStyle = g; x.fillRect(0, YV, W, 90); if (still > 0 && end <= 0) { x.fillStyle = `rgba(8,10,14,${0.3 * ease(still)})`; x.fillRect(0, YV, W, VH); } if (end > 0) { x.fillStyle = `rgba(8,10,14,${0.42 * end})`; x.fillRect(0, YV, W, VH); }
    const cx = pr([S.cx, 0])[0], bp = pr(at(A.ball, k)); x.save(); x.strokeStyle = 'rgba(255,255,255,.62)'; x.lineWidth = 4; x.lineCap = 'round'; x.setLineDash([0.1, 13]); x.beginPath(); x.moveTo(cx, YV + 8); x.lineTo(cx, foot && im ? Math.min(YV + VH - 6, endOf(S) - 40) : YV + VH - 6); x.stroke(); x.restore();
    { font(x, T.centre, 29, 600); const wc = x.measureText(T.centre).width; font(x, T.ghost, 29, 600); const left = S.reps.some(o => o.ghost) && cx + 14 + wc + 22 > W - mx - x.measureText(T.ghost).width, a = left ? cx - 14 - wc : cx + 14, dc = Math.hypot(Math.max(0, a - bp[0], bp[0] - a - wc), YV + 32 - bp[1]); x.save(); x.globalAlpha = clamp((dc - 66) / 40); edge(x, T.centre, a, YV + 42, 29, 'left'); x.restore(); }   // 방망이 끝이 지나갈 때 글자가 비킨다. 그림자 설명과 겹치면 선의 왼쪽에 쓴다

    // 지난 스윙들의 길: 겹칠수록 한 줄로 보인다
    x.save(); x.lineJoin = x.lineCap = 'round'; for (const o of end > 0 ? [...S.reps].sort((a, b) => b.c.width.s - a.c.width.s) : S.reps) { const e = Math.min(o.b, S.n) - 1, short = end > 0 && o.c.width.s < 2; if (end <= 0 && (e >= k || o === r)) continue; x.globalAlpha = end > 0 ? lerp(0.2, 0.95, end) : 0.2; x.strokeStyle = short ? TONE[o.c.width.s] : '#fff'; x.lineWidth = end > 0 ? (short ? 6 : 4) : 3; x.beginPath(); for (let i = Math.max(0, o.a); i <= Math.min(e, S.n - 1); i++) { const p = pr(A.ball[i]); i === o.a ? x.moveTo(...p) : x.lineTo(...p); } x.stroke(); } x.restore();
    if (end <= 0) ghost(x, S, k, r, 0.5 * clamp((k - r.a) / 6));
    // 속도나 박자를 잃으면 그때부터 스윙이 끝날 때까지 방망이가 그 색이다. 앞에서 느려진 구간은 점을 주황으로 남긴다
    const slow = end <= 0 && r.full ? ['speed', 'tempo'].filter(q => seen(r, q, k) && r.c[q].s < 2) : [], hot = slow.length ? TONE[Math.min(...slow.map(q => r.c[q].s))] : C.mace, stopTo = end <= 0 && r.full && seen(r, 'pause', k) && r.c.pause.s < 2 ? r.c.pause.k : -1;
    // 이번 스윙의 길: 1/30초마다 점 하나. 점 사이가 넓을수록 빠르고, 점이 클수록 손에 걸리는 무게가 크다
    if (end <= 0) { x.save(); for (let i = stopTo > 0 ? Math.min(r.a, r.c.pause.from) : r.gap ? Math.max(r.a, Math.floor(k) - 40) : r.a; i <= Math.floor(k); i++) { const p = pr(A.ball[i]), age = k - i, f = S.felt[i], q = Number.isFinite(f) ? 2.4 + 2.5 * clamp(f, 0, 4.6) : 4.4; x.globalAlpha = i < stopTo ? 1 : clamp(1 - age / 80, 0.4, 1); x.beginPath(); x.arc(...p, q + 2, 0, 7); x.fillStyle = 'rgba(0,0,0,.5)'; x.fill(); x.beginPath(); x.arc(...p, q, 0, 7); x.fillStyle = i < stopTo ? TONE[r.c.pause.s] : age < 9 ? hot : '#fff'; x.fill(); } x.restore(); }
    const next = end > 0 ? tell(S).q : null; if (next === 'pause') { x.save(); x.lineJoin = x.lineCap = 'round'; x.strokeStyle = C.warn; x.lineWidth = 8; x.globalAlpha = end; for (const o of S.reps) if (o.c.pause.s < 2) { x.beginPath(); for (let i = o.c.pause.from; i <= Math.min(o.c.pause.k, S.n - 1); i++) { const q = pr(A.ball[i]); i === o.c.pause.from ? x.moveTo(...q) : x.lineTo(...q); } x.stroke(); } x.restore(); }
    const p = body(x, S, k, end > 0 ? null : r, next); if (im) sink(x, S); const gr = pr(at(haftOf(A), k)), R = A.R * U * S.s + 7, f = end > 0 ? NaN : at(S.felt, k);
    if (end <= 0) {   // 관절 각도: 팔꿈치 둘과 몸통 기울기
      for (const [e, s, w, q] of [[13, 11, 15, 'elL'], [14, 12, 16, 'elR']]) { const v = angAt(A, q, still2(k)), al = clamp((at(A.arm[e], k) - 0.5) * 5) * (1 - vagueAt(S, q, k)); if (!Number.isFinite(v) || al < 0.05) continue; wedge(x, p[e], p[s], p[w], 34, al); }
      const h = pr(at(A.hip, k)), s = pr(at(A.sho, k)), l = Math.hypot(s[0] - h[0], s[1] - h[1]); x.save(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 3; x.setLineDash([10, 9]); x.beginPath(); x.moveTo(...h); x.lineTo(...s); x.stroke(); x.restore(); wedge(x, h, [h[0], h[1] - l], s, 0.56 * l);
    }
    { const d = Math.hypot(bp[0] - gr[0], bp[1] - gr[1]) || 1, e = [bp[0] - (bp[0] - gr[0]) / d * R, bp[1] - (bp[1] - gr[1]) / d * R], ld = clamp(Number.isFinite(f) ? f : 0, 0, 4.5); x.save(); x.lineCap = 'round';
      if (Number.isFinite(f)) { const hr = R * (0.72 + 0.42 * clamp(f, 0, 5)); x.beginPath(); x.arc(...bp, hr, 0, 7); x.fillStyle = 'rgba(255,255,255,.2)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 2.5; x.stroke(); }   // 무거워질수록 커지는 원
      for (const [w, c] of [[9.5, 'rgba(0,0,0,.45)'], [4, hot]]) { x.strokeStyle = c; x.lineWidth = w + 1.5 * ld; x.beginPath(); if (d > R) { x.moveTo(...gr); x.lineTo(...e); } x.stroke(); x.lineWidth = w; x.beginPath(); x.arc(...bp, R, 0, 7); x.stroke(); }
      if (Number.isFinite(f)) { x.beginPath(); x.arc(...bp, R - 3, 0, 7); x.fillStyle = 'rgba(8,12,18,.42)'; x.fill(); const [a, b] = feltT(at(S.felt, still2(k))), z = Math.max(R, 46), one = b === '×', w = a.length > 2 ? 0.86 : 1.04; x.globalAlpha *= 1 - 0.42 * at(S.guess, k); digits(x, a, bp[0] - (one ? z * 0.14 : 0), bp[1] + z * (one ? 0.33 : 0.2), z * (one ? 0.92 : w), 700, '#fff', 'center', 6); font(x, b, z * (one ? 0.8 : 0.5), 700); x.textAlign = 'center'; x.lineWidth = 5; x.strokeStyle = 'rgba(8,12,18,.85)'; const u = one ? [bp[0] + z * 0.56, bp[1] + z * 0.33] : [bp[0], bp[1] + z * 0.68]; x.strokeText(b, ...u); x.fillStyle = '#fff'; x.fillText(b, ...u); }
      x.restore(); }
    if (end <= 0) {
      // 자 셋: 방망이 끝 · 머리 · 골반이 지금까지 오간 폭
      let b0 = 9, b1 = -9, h0 = 9, h1 = -9, q0 = 9, q1 = -9; for (let i = r.a; i <= Math.max(r.a, Math.min(Math.floor(k), A.n - 1)); i++) { b0 = Math.min(b0, A.ball[i][0]); b1 = Math.max(b1, A.ball[i][0]); h0 = Math.min(h0, A.head[i][0]); h1 = Math.max(h1, A.head[i][0]); q0 = Math.min(q0, A.hip[i][0]); q1 = Math.max(q1, A.hip[i][0]); }
      const el = elbowOf(S, k), i0 = clamp(Math.floor(k), S.k0, S.n - 1) - S.k0, i1 = Math.min(S.spot.length - 1, i0 + 1), u = clamp(k - S.k0 - i0);
      const chev = ui && still > 0.5 ? (() => { const i = clamp(Math.round(k), S.k0 + 1, S.n - 2), a = pr(A.ball[i - 1]), b = pr(A.ball[i + 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = l > 3 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [1, 0], d0 = R * (0.72 + 0.42 * clamp(Number.isFinite(f) ? f : 1, 0, 5)) + 20; return [-1, 1].map(s => ({ s, u, q: [bp[0] + s * u[0] * d0, bp[1] + s * u[1] * d0] })); })() : [];
      const far = (p, X0, Y0, w) => Math.hypot(Math.max(0, Math.abs(p[0] - X0) - w / 2), Math.max(0, Math.abs(p[1] - Y0) - 22)), clear = (X0, Y0, w) => Math.min(clamp((far(bp, X0, Y0, w) - R) / 26), ...chev.map(o => clamp((far(o.q, X0, Y0, w) - 18) / 8)));
      // 두 자의 숫자가 보이는 정도. 멈춘 화면에서는 숫자가 가려진 자를 통째로 뺀다: 숫자 없는 눈금과 점은 뜻 없이 남는다
      const mw = (pr([b0, 0])[0] + pr([b1, 0])[0]) / 2, mh = (pr([h0, 0])[0] + pr([h1, 0])[0]) / 2, aw = clear(mw, S.rule, 98) * (seen(r, 'width', k) ? 1 : 1 - still), ah = clear(mh, S.rule - 54, 84), kw = (b1 - b0) * cm > 25 ? lerp(1, aw, still) : 1 - still, kh = (h1 - h0) * cm > 25 ? lerp(1, ah, still) : 1 - still;
      if (!r.gap) {
      x.save(); x.beginPath(); x.rect(0, YV, W, VH); if (Number.isFinite(f)) { x.moveTo(bp[0] + R + 3, bp[1]); x.arc(...bp, R + 3, 0, 2 * Math.PI); } x.clip('evenodd');   // 눈금선은 방망이 끝의 무게 숫자를 지나가지 않는다
      const yb = S.rule, X = v => pr([v, 0])[0], wcm = (b1 - b0) * cm, tw = tone(r, ['width'], k), cw = tw === C.good || tw === C.bone ? C.mace : tw; x.globalAlpha = kw; bar(x, X(b0), X(b1), yb, cw);
      // 좁았던 스윙은 가장 넓은 스윙까지 모자란 만큼을 점선으로 잇는다
      if (cw !== C.mace) { const o = S.reps.reduce((a, q) => (q.c.width.v > a.c.width.v ? q : a)), xs = A.ball.slice(o.a, o.b).map(v => v[0]), w0 = X(Math.min(...xs)), w1 = X(Math.max(...xs)); x.save(); x.strokeStyle = cw; x.lineWidth = 4; x.setLineDash([9, 9]); for (const [u, v] of [[w0, X(b0)], [X(b1), w1]]) if (v - u > 12) { x.beginPath(); x.moveTo(u, yb); x.lineTo(v, yb); x.stroke(); } x.restore(); const L = X(b0) - w0 >= w1 - X(b1); edge(x, '−' + n0(S.G.med.wide - r.c.width.v) + ' cm', clamp(L ? (w0 + X(b0)) / 2 : (X(b1) + w1) / 2, 60, W - 60), yb - 18, 36, 'center', cw, 700); }
      const hp = pr(at(A.hip, k)), yh = yb - 54, ch = tone(r, ['head'], k), cp = tone(r, ['hips'], k), ca = tone(r, ['elbow'], k), cb = tone(r, ['hands'], k); x.globalAlpha = kh; bar(x, X(h0), X(h1), yh, ch); x.globalAlpha = 1; bar(x, X(q0), X(q1), hp[1] + 34, cp);
      for (const [v, y, c, al] of [[clamp(at(A.ball, k)[0], b0, b1), yb, cw, kw], [clamp(at(A.head, k)[0], h0, h1), yh, ch, kh]]) { x.globalAlpha = al; x.beginPath(); x.arc(X(v), y, 10, 0, 7); x.fillStyle = '#0b0b0b'; x.fill(); x.beginPath(); x.arc(X(v), y, 7.5, 0, 7); x.fillStyle = c; x.fill(); }
      x.restore();
      if (wcm > 25) { const w = 98, m = (X(b0) + X(b1)) / 2; x.save(); x.globalAlpha = aw; x.fillStyle = 'rgba(8,10,14,.82)'; rr(x, m - w / 2, yb - 23, w, 46, 10); x.fill(); digits(x, n0(wcm) + ' cm', m, yb + 12, 34, 600, C.bone, 'center'); x.restore(); }
      { const v = (h1 - h0) * cm; if (v > 25) { const m = (X(h0) + X(h1)) / 2; x.save(); x.globalAlpha = ah; x.fillStyle = 'rgba(8,10,14,.82)'; rr(x, m - 42, yh - 19, 84, 38, 9); x.fill(); digits(x, n0(v) + ' cm', m, yh + 10, 28, 600, ch, 'center'); x.restore(); } x.save(); x.globalAlpha = Math.min(kh, clear(X(h1) + 26, yh, 30)); x.beginPath(); x.arc(X(h1) + 26, yh, 15, 0, 7); x.fillStyle = ch; x.fill(); txt(x, '3', X(h1) + 26, yh + 8, 23, 700, '#0b0b0b', 'center'); x.restore(); }
      // 번호표: 세트마다 미리 정한 자리(badges.js)
      const sp = q => [0, 1].map(d => lerp(S.spot[i0][q][d], S.spot[i1][q][d], u)), put = (i, from, col) => { if (!S.spot[i0][i] || !S.spot[i1][i]) return; const q = sp(i); badge(x, i, from, [q[0] - from[0], q[1] - from[1]], col); };
      put(3, sp('crown'), ch); put(4, [X(q1), hp[1] + 34], cp); if (armA(A, el, k) > 0.4) put(1, p[el], ca); put(2, gr, cb);
      }
      // 각도 숫자는 맨 위에
      for (const [e, q, w] of [[13, 'elL', 'L'], [14, 'elR', 'R']]) { const v = angAt(A, q, still2(k)), al = clamp((at(A.arm[e], k) - 0.5) * 5), a = S.spot[i0][w], b = S.spot[i1][w] || a; if (!a || !Number.isFinite(v) || al < 0.05) continue; x.save(); x.globalAlpha = al * (1 - 0.42 * vagueAt(S, q, k)); digits(x, n0(v) + '°', lerp(a[0], b[0], u) + 4, lerp(a[1], b[1], u) + 13, 38, 700, '#fff', 'center', 7); x.restore(); }
      { const v = angAt(A, 'trunk', still2(k)), p = trunkAt(A, k); if (Number.isFinite(v)) { const s = n0(Math.abs(v)) + '°', w = 34 + 18 * s.length; x.fillStyle = 'rgba(8,10,14,.82)'; rr(x, p[0] - w / 2, p[1] - 23, w, 46, 10); x.fill(); digits(x, s, p[0] + 3, p[1] + 13, 38, 700, '#fff', 'center'); } }
      if (stopTo > 0) { const m = pr(A.ball[stopTo]), d = pr(A.ball[r.a])[0] > m[0] ? 1 : -1; const hi = m[1] < YV + 110; edge(x, d_(n2(r.c.pause.v)) + ' s', m[0] + 16 * d, m[1] + (hi ? 46 : -14), 34, d > 0 ? 'left' : 'right'); }
      if (r.ghost) { font(x, T.ghost, 29, 600); const dc = Math.hypot(Math.max(0, W - mx - x.measureText(T.ghost).width - bp[0]), YV + 32 - bp[1]); x.save(); x.globalAlpha = clamp((dc - 66) / 40); edge(x, T.ghost, W - mx, YV + 42, 29, 'right'); x.restore(); }
      // 잡으라는 표시: 방망이 끝에서 길을 따라 앞뒤로 갈매기 하나씩
      if (chev.length) { x.save(); x.lineCap = x.lineJoin = 'round'; for (const [w, col] of [[13, 'rgba(8,12,18,.7)'], [6, '#fff']]) for (const { s, u, q } of chev) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(q[0] - u[1] * 17, q[1] + u[0] * 17); x.lineTo(q[0] + s * u[0] * 15, q[1] + s * u[1] * 15); x.lineTo(q[0] + u[1] * 17, q[1] - u[0] * 17); x.stroke(); } x.restore(); }
      if (still > 0 && Number.isFinite(f)) grab ? bubble(x, S, k, f, bp, R) : plate(x, S, k, f, bp, gr, still, p);
    }
    x.restore();
  };

  // ── 데이터 판 ───────────────────────────────────────────
  // 판 뒤의 흐린 영상. flat = 큰 숫자 하나만 있는 여는 장면: 몸의 모양이 얼룩처럼 남지 않게 빛깔만 남긴다
  const haze = (x, im, flat = false) => { if (im) { sx.imageSmoothingQuality = 'high'; sx.drawImage(im, 0, 0, 48, 27); mdx.imageSmoothingQuality = 'high'; if (flat) { tnx.imageSmoothingQuality = 'high'; tnx.drawImage(small, 6, 1, 36, 20, 0, 0, 4, 3); mdx.drawImage(tiny, 0, 0, 192, 118); } else mdx.drawImage(small, 6, 1, 36, 20, 0, 0, 192, 118); x.imageSmoothingQuality = 'high'; x.drawImage(mid, 0, 0, W, YV); } else { x.fillStyle = C.ink; x.fillRect(0, 0, W, YV); } x.fillStyle = 'rgba(11,14,21,.84)'; x.fillRect(0, 0, W, YV); };
  const panel = (x, S, si, k, r, end) => {
    const A = S.A, G = S.G, ki = clamp(Math.floor(k), 0, S.n - 1), im = getImg(S, clamp(Math.round(k), 0, S.n - 1)), Lx = mx, Rr = W - mx, CW = Rr - Lx, Lw = Math.round(CW * 0.42), Rx = Lx + Lw + 28, shown = S.reps; x.save();
    haze(x, im); x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, YV - 2, W, 2);
    const y = top; if (top > 100) { const wm = txt(x, 'AI MOTION', Lx, top - 34, 34, 700, 'rgba(245,242,235,.5)'); txt(x, T.est, Lx + wm + 18, top - 34, 28, 500, 'rgba(245,242,235,.5)'); txt(x, '@persianmeel', Rr, top - 34, 30, 500, 'rgba(245,242,235,.4)', 'right'); }
    // 제목 · 점수
    if (KO) { x.font = `800 62px ${PT}`; x.fillStyle = C.bone; x.textAlign = 'left'; x.fillText(T.title, Lx - 3, y + 92); } else txt(x, T.title, Lx - 2, y + 92, 70, 700, C.bone, 'left', Lw - 8);
    txt(x, [T.view, ...(A.one && S.reps.some((o, i) => i && A.who[o.k] !== A.who[S.reps[i - 1].k]) ? [T.swap] : [T.hand[A.one ? 1 : 0], T.way[A.alt ? 1 : 0]])].join(', '), Lx, y + 134, 30, 500, C.soft, 'left', Lw);
    const f = end > 0 ? r : faceAt(S, k, r), off = end <= 0 && !!f.gap, idx = off ? Math.max(0, shown.filter(o => o.b <= k).length - 1) : shown.indexOf(f);
    // 점수는 스윙이 끝날 때 나온다. 다음 스윙을 하는 동안에는 방금 끝난 점수가 흐리게 남는다. 멈추면 그 스윙의 점수
    const set9 = fin || rest, last = end > 0 || off ? null : set9 ? (f.score != null ? f : null) : shown.filter(o => landed(o, k)).pop(), age9 = last ? (k - last.land) / A.F : 0, pop = last && !set9 ? clamp(1 - age9 / 0.35) : 0, big = end > 0 ? String(G.avg) : last ? String(last.score) : '–';
    txt(x, '/100', Rr, y + 112, 36, 500, C.soft, 'right'); if (last) txt(x, T.nth(shown.indexOf(last) + 1), Rr, y + 72, 28, 600, C.soft, 'right', 84);
    x.save(); x.globalAlpha *= end > 0 || (set9 && last) ? 1 : last ? lerp(1, 0.6, ease((age9 - 0.9) / 0.4)) : 0.5; digits(x, big, Rr - 72 - (last ? 16 : 0), y + 112, big === '–' ? 52 : 148 * (1 + 0.1 * pop * pop), 700, pop > 0 && last.score < 100 ? C.warn : C.bone, 'right'); x.restore();
    if (!off) { const bw = 232, g8 = 4, w8 = (bw - 7 * g8) / 8; CHECKS.forEach((q, i) => { const s8 = end > 0 ? (G.fix.some(o => o.q === q) ? 1 : 2) : seen(f, q, k) ? f.c[q].s : -1; x.fillStyle = s8 >= 0 ? TONE[s8] : 'rgba(255,255,255,.17)'; rr(x, Rr - bw + i * (w8 + g8), y + 124, w8, 9, 2.5); x.fill(); }); }
    if (sets.length > 1) txt(x, T.set(si + 1, sets.length), Rx, y + 74, 30, 500, C.soft); txt(x, end > 0 ? T.avg : off ? T.cut : T.of(idx + 1, shown.length), Rx, y + 112, 34, 600, C.bone, 'left', 220);
    if (end <= 0 && !off) txt(x, T.done(CHECKS.filter(q => seen(f, q, k)).length), Rx, y + 150, 28, 500, C.soft);
    // 단계
    const ph = end > 0 ? -1 : S.ph[ki], cw = (Lw - 3 * 8) / 4; T.phase.forEach((v, i) => { const on = i === ph, X = Lx + i * (cw + 8); x.fillStyle = on ? C.mace : 'rgba(255,255,255,.1)'; rr(x, X, y + 160, cw, 50, 6); x.fill(); txt(x, v, X + cw / 2, y + 195, 30, 600, on ? '#08131A' : C.soft, 'center', cw - 10); });
    // 체감 무게(왼쪽 큰 숫자)와 속도
    const heavy = S.reps.filter(o => o.hi >= 0).reduce((a, o) => Math.max(a, S.felt[o.hi]), 0), fv = end > 0 ? heavy || NaN : at(S.felt, still2(k)), [fa, fb] = Number.isFinite(fv) ? feltT(fv) : ['–', ''], v = end > 0 ? G.med.speed : Math.max(0, at(G.sp, k)), vel = at(A.vel, k), Sx = Lx + (KO ? 206 : 212);
    txt(x, T.felt, Lx, y + 246, 30, 600, C.bone, 'left', 196); { const g9 = end > 0 || !Number.isFinite(fv) ? 0 : at(S.guess, k), wa = Number.isFinite(fv) ? txt(x, T.about, Lx, y + 334, 32, 600, C.soft) + 7 : 0; x.save(); x.globalAlpha *= 1 - 0.42 * g9; x.font = `700 108px ${BC}`; const n0 = [...fa].reduce((a, c) => a + (/\d/.test(c) ? x.measureText('0').width * 1.02 : x.measureText(c).width), 0); font(x, fb || 'kg', fb === '×' ? 72 : 34, 600); const s0 = Math.min(1, ((KO ? 198 : 186) - wa) / (n0 + 6 + x.measureText(fb).width)), dw = digits(x, fa, Lx - 2 + wa, y + 334, Math.round(108 * s0), 700, C.bone); txt(x, fb, Lx + wa + dw + (fb === '×' ? 2 : 6), y + 334, Math.round((fb === '×' ? 72 : 34) * s0), 600, C.soft); x.restore(); } if (Number.isFinite(fv)) txt(x, end > 0 ? T.top : feltLine(fv), Lx, y + 364, 27, 500, C.soft, 'left', 196);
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
    const cwid = [48, 48, 48, 48, 40, 37][Math.min(N, shown.length)], gx0 = Rr - Math.min(N, shown.length) * cwid, rowH = 41, ry = y + 214; cols.forEach((o, i) => { const X = gx0 + i * cwid + cwid / 2, isCur = end <= 0 && o === f, done = end > 0 || (landed(o, k) && o.a <= f.a); txt(x, String(f0 + i + 1), X, y + 164, 26, 500, C.soft, 'center'); const v = done ? String(o.score) : '·'; txt(x, v, X, y + 196, v.length > 2 ? (cwid < 40 ? 24 : 26) : cwid < 40 ? 28 : 30, 700, isCur ? C.mace : done ? C.bone : C.dim, 'center'); if (isCur) { x.strokeStyle = C.mace; x.lineWidth = 2.5; rr(x, X - cwid / 2 + 1, y + 142, cwid - 2, 64 + rowH * 8 + 6, 6); x.stroke(); } });
    CHECKS.forEach((q, i) => {
      const base = ry + i * rowH + 29, cf = end <= 0 ? f : null, now = cf && cf.c[q].k <= J(cf, k) ? cf.c[q].s ?? -1 : -1, next = end > 0 && tell(S).q === q, col = now >= 0 ? TONE[now] : C.soft;
      if (i < 4) { x.beginPath(); x.arc(Rx + 14, base - 10, 14, 0, 7); x.fillStyle = cf ? tone(f, [q], k) : next ? C.warn : 'rgba(245,242,235,.82)'; x.fill(); txt(x, String(i + 1), Rx + 14, base - 1, 25, 700, '#0b0b0b', 'center'); } else { x.beginPath(); x.arc(Rx + 14, base - 10, 5, 0, 7); x.fillStyle = now >= 0 ? TONE[now] : next ? C.warn : C.dim; x.fill(); }
      txt(x, T.check[q], Rx + 38, base, 31, 600, C.bone, 'left', 158);
      const val = end > 0 || off ? null : live(S, f, q, k); if (val) txt(x, val, gx0 - 10, base, 30, 600, col, 'right', gx0 - 10 - (Rx + 38 + 118));
      cols.forEach((o, j) => { const X = gx0 + j * cwid + cwid / 2, sN = end > 0 || (J(o, k) >= o.c[q].k && o.a <= f.a) ? o.c[q].s ?? -1 : -1; x.fillStyle = sN >= 0 ? TONE[sN] : 'rgba(255,255,255,.12)'; if (sN >= 0) { const age = set9 ? 99 : k - o.c[q].k, z = end > 0 || age > 9 ? 0 : 1 - age / 9, a = 12 * (1 + 0.5 * z * z), b = 12 * (1 + 1.7 * z); if (z > 0) { x.save(); x.globalAlpha = 0.4 * z; rr(x, X - b, base - 10 - b, 2 * b, 2 * b, 5 + 5 * z); x.fill(); x.restore(); } rr(x, X - a, base - 10 - a, 2 * a, 2 * a, 5); x.fill(); } else { rr(x, X - 11, base - 21, 22, 22, 5); x.strokeStyle = 'rgba(255,255,255,.2)'; x.lineWidth = 2; x.stroke(); } });
    });
    { const Y = y + 574, g = !off && f.hi >= 0 && (set9 || k >= f.hi) ? f : null; x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(Rx, Y - 32, Rr - Rx, 2); txt(x, end > 0 ? T.topSet : T.topSwing, Rx, Y, 29, 500, C.soft, 'left', Rr - Rx - 128); txt(x, end > 0 ? `${T.about} ${feltSay(heavy)}` : g ? `${T.about} ${feltSay(S.felt[g.hi])}` : '…', Rr, Y, 30, 700, C.bone, 'right'); }
    // 관절 각도: 다섯 칸. 지금 값과 지난 2초의 움직임
    { const Y = y + 594, hh = 102, gap = 8, wide = [1.08, 1.08, 0.8, 0.96, 1.08], unit = (CW - 4 * gap) / 5, cells = [[T.ang.elbow, ['elL', 'elR'], 40, 180], [T.ang.raise, ['shL', 'shR'], 0, 180], [T.ang.trunk, ['trunk'], -30, 30], [T.ang.lines, ['sho', 'hip'], -30, 30], [T.ang.knee, ['knL', 'knR'], 110, 180]], kq = end > 0 ? S.n - 1 : still2(k);
      let X9 = Lx; cells.forEach(([name, qs, a0, a1], i) => { const w5 = unit * wide[i], X0 = X9; X9 += w5 + gap; x.save(); if (end <= 0 && !qs.some(q => Number.isFinite(angAt(A, q, kq)))) x.globalAlpha *= 0.4;   // 안 보이는 관절의 칸은 흐리게 둔다
        x.fillStyle = 'rgba(255,255,255,.075)'; rr(x, X0, Y, w5, hh, 6); x.fill(); txt(x, name, X0 + 10, Y + 27, 26, 500, C.soft, 'left', w5 - 20);
        const say = q => { const v = angAt(A, q, kq); return Number.isFinite(v) ? n0(Math.abs(v)) + '°' : '–'; }, tri = (X, s) => { x.beginPath(); x.moveTo(X + 9 * s, Y + 51); x.lineTo(X - 7 * s, Y + 42); x.lineTo(X - 7 * s, Y + 60); x.closePath(); x.fillStyle = C.mace; x.fill(); }, half = j => X0 + 10 + j * (w5 - 10) / 2, key = (j, xx) => { x.fillStyle = j ? 'rgba(245,242,235,.5)' : C.mace; rr(x, xx, Y + 42, 5, 21, 2); x.fill(); return 12; };   // key = 아래 선의 색 = 그 관절
        if (end > 0) { const [lo, hi] = S.span[i]; x.save(); if (i === 4) x.globalAlpha *= 0.58; if (qs.length === 1) { const mx5 = X0 + w5 / 2; tri(X0 + 15, -1); digits(x, n0(Math.max(0, -lo)) + '°', X0 + 26, Y + 62, 30, 700, C.bone); digits(x, n0(Math.max(0, hi)) + '°', X0 + w5 - 26, Y + 62, 30, 700, C.bone, 'right'); tri(X0 + w5 - 15, 1); x.fillStyle = 'rgba(255,255,255,.25)'; x.fillRect(mx5 - 1, Y + 42, 2, 18); } else if (a0 < 0) qs.forEach((q, j) => digits(x, n0(S.tilt[j]) + '°', half(j) + key(j, half(j)), Y + 63, 31, 700, C.bone)); else digits(x, Number.isFinite(lo) ? `${n0(lo)}–${n0(hi)}°` : '–', X0 + 10, Y + 63, 34, 700, C.bone); x.restore(); }
        else if (qs.length > 1) qs.forEach((q, j) => { const xx = half(j), tw = a0 < 0 ? key(j, xx) : txt(x, [T.L, T.R][j], xx, Y + 62, T.L.length > 1 ? 20 : 27, 600, j ? C.soft : C.mace) + 3; x.save(); x.globalAlpha *= 1 - 0.42 * vagueAt(S, q, kq); digits(x, say(q), xx + tw, Y + 63, 31, 700, C.bone); x.restore(); });
        else { const v = angAt(A, qs[0], kq), dw = digits(x, say(qs[0]), X0 + 10, Y + 63, 35, 700, C.bone); if (Number.isFinite(v) && Math.abs(v) >= 1) { tri(X0 + 10 + dw + 24, v > 0 ? 1 : -1); } }
        x.save(); rr(x, X0 + 8, Y + 71, w5 - 16, 25, 3); x.clip(); const span = end > 0 ? S.n - S.k0 : 2 * A.F, YY = v => Y + 94 - 21 * clamp((v - a0) / (a1 - a0)); if (a0 < 0) { x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X0 + 8, YY(0) - 1, w5 - 16, 2); }
        qs.slice().reverse().forEach(q => { const j = qs.indexOf(q); x.beginPath(); let on = false; for (let m = Math.max(S.k0, Math.floor(kq) - span); m <= kq; m++) { const v = A.ang[q][m]; if (!Number.isFinite(v)) { on = false; continue; } const xx = X0 + 8 + (w5 - 22) * (1 - (kq - m) / span); on ? x.lineTo(xx, YY(v)) : x.moveTo(xx, YY(v)); on = true; } x.strokeStyle = j ? 'rgba(245,242,235,.42)' : C.mace; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke(); }); x.restore(); x.restore(); }); }
    // 한 줄 코칭
    const tip = tipAt(S, k, r, end), tc = tip.s == null ? null : TONE[tip.s], by = y + 708; let fl = 0; if (tc && end <= 0 && k - S.k0 > 9) for (let i = 1; i <= 8; i++) if (tipAt(S, k - i, repAt(S, k - i), 0).t !== tip.t) { fl = 1 - i / 9; break; }   // 글이 바뀐 순간 잠깐 밝아진다
    x.fillStyle = `rgba(255,255,255,${0.09 + 0.22 * fl})`; rr(x, Lx, by, CW, 50, 6); x.fill(); if (tc) { x.save(); rr(x, Lx, by, CW, 50, 6); x.clip(); x.fillStyle = tc; x.fillRect(Lx, by, 5, 50); x.restore(); x.beginPath(); x.arc(Lx + 27, by + 25, 8, 0, 7); x.fillStyle = tc; x.fill(); }
    txt(x, tip.t, Lx + (tc ? 48 : 18), by + 36, 36, 600, C.bone, 'left', CW - (tc ? 62 : 36)); x.restore();
  };
  // 큰 점수 · 스윙 번호 · 한 줄이 가리키는 스윙: 점수를 잃고 끝난 스윙은 0.9초 더 보여 주고, 다음 스윙이 점수를 잃으면 바로 넘어간다
  const faceAt = (S, k, r) => { const q = r.gap ? null : S.reps[S.reps.indexOf(r) - 1]; return q && q.score < 100 && k - q.b < 0.9 * S.A.F && !liveLost(r, k) ? q : r; };
  // 판정이 났으면 굳은 값. 아직이면 팔꿈치와 손은 지금 높이, 나머지(머리 · 골반 · 폭 · 박자 · 느려진 시간 · 속도)는 「…」: 도는 중간의 값은 성적처럼 읽힌다
  const live = (S, r, q, k) => {
    k = J(r, k);
    const c = r.c[q], A = S.A, cm = A.sc * 100, ki = clamp(Math.floor(k), 0, A.n - 1); if (k >= c.k) return c.s == null ? null : valueOf(q, c);
    if (q === 'elbow') { const v = (A.one ? [13 + Math.max(0, A.who[ki])] : [13, 14]).filter(e => armA(A, e, k) > 0.4).map(e => (A.P[ki][e - 2][1] - A.P[ki][e][1]) * cm); return v.length ? valueOf(q, { v: Math.min(...v) }) : null; }
    if (q === 'hands') { const v = (A.grip[ki][1] - A.ear[ki][1]) * cm; return v >= 40 ? T.waist : v >= 15 ? T.chest : valueOf(q, { v }); }
    return '…';
  };
  const worst = r => CHECKS.filter(q => r.c[q].s != null && r.c[q].s < 2).sort((a, b) => r.c[a].s - r.c[b].s)[0];
  // 세트가 끝날 때 하는 말. 고르는 규칙은 결과 카드와 같다(되풀이된 것만 「다음엔」, 한 번 스친 것은 그렇게 적는다)
  const tell = S => (S.tell ||= (t => ({ q: t.pick[0]?.q ?? t.once[0] ?? null, again: t.pick.length > 0, once: t.once.slice(0, 3) }))(toFix([S])));
  const tipAt = (S, k, r, end) => {
    if (end > 0) { const f = tell(S); return f.again ? { t: T.fix[f.q], s: 1 } : f.q ? { t: T.once(f.once.map(q => T.check[q]).join(', ')), s: 1 } : { t: T.setclean, s: 2 }; } if (r.gap) return { t: r.missed ? T.missed : T.rest, s: null };
    const lost = o => CHECKS.filter(q => seen(o, q, k) && o.c[q].s < 2), say = (o, L, q) => { const n = S.reps.indexOf(o) + 1, c = o.c; return L.includes('width') && L.includes('speed') ? { t: T.tip.both(n, c, S.G.med), s: Math.min(c.width.s, c.speed.s) } : { t: T.tip[q](n, c[q], S.G.med), s: c[q].s }; };
    const f = faceAt(S, k, r); if (f !== r) return say(f, lost(f), worst(f)); const L = lost(r); if (L.length) return say(r, L, L.sort((a, b) => r.c[b].k - r.c[a].k)[0]);   // 방금 잃은 것
    const last = S.reps.filter(o => landed(o, k)).pop(); return last && last.score === 100 ? { t: T.clean(S.reps.indexOf(last) + 1, last.c), s: 2 } : { t: T.cue, s: null };
  };

  // ── 입체로 세운 몸 ─────────────────────────────────────
  // 영상과 딱 겹치는 눈금 ↔ 자리(box) 가운데에 크게 세운 눈금
  const overlay = S => ({ u0: pr([S.Q.cx, 0.5])[0], v0: pr([0, 0.5])[1], px: U * S.s / S.A.sc }), far = 5.6;
  // 몸과 방망이가 자리에 꽉 차는 눈금. path = 볼 장면들 [[장, 돌린 각, 숙인 각]]. 비우면 돌려 볼 수 있는 스윙 전부를 모든 쪽에서 본다
  const stage = (S, [X, Y, w, h], path = null, key = 'st') => {
    if (!S[key]) {
      const Q = S.Q, L = path || S.reps.filter(r => r.turn).flatMap(r => { const o = []; for (let k = r.a; k < Math.min(r.b, S.n); k += 2) for (let i = 0; i < 12; i++) o.push([k, i * Math.PI / 6, 0.2]); return o; }), R = S.A.R * S.A.sc * 1.3, q = [9, -9, 9, -9];
      for (const [k, yaw, pitch] of L) { const f = lens(Q, { u0: 0, v0: 0, px: 1 }, { yaw, pitch, dist: far }), hd = at(Q.head, k); for (const [p, m] of [[at(Q.ball, k), R], [[hd[0], hd[1] - 0.12, hd[2]], 0.05], [[0, Q.floor, 0], 0.3]]) { const o = f(p); q[0] = Math.min(q[0], o[0] - m); q[1] = Math.max(q[1], o[0] + m); q[2] = Math.min(q[2], o[1] - m); q[3] = Math.max(q[3], o[1] + (m === 0.3 ? 0.12 : m)); } }
      S[key] = q;
    }
    const q = S[key], px = 0.94 * Math.min((w - 36) / (q[1] - q[0]), (h - 48) / (q[3] - q[2])); return { u0: X + w / 2 - px * (q[0] + q[1]) / 2, v0: Y + h / 2 - px * (q[2] + q[3]) / 2, px };
  };
  // 30px 이름표와 팔 · 방망이 사이의 거리(px). 겹치면 0
  const gapTo = (x, str, X0, Y0, s, lines) => { font(x, str, 30, 600); const w = x.measureText(str).width, l = s > 0 ? X0 : X0 - w; let m = 1e9; for (const [A, B] of lines) for (let q = 0; q <= 12; q++) { const px = lerp(A[0], B[0], q / 12), py = lerp(A[1], B[1], q / 12); m = Math.min(m, Math.hypot(Math.max(l - px, 0, px - l - w), Math.max(Y0 - 26 - py, 0, py - Y0 - 8))); } return m; };
  // rect = 그리는 자리 · at0 = 관절선을 놓을 눈금(stage) · veil = 영상을 덮는 어둠(비우면 u만큼) · marks = 어깨 높이와 1 · 2번을 얹는 정도 · hush = 덜 확실한 무게는 적지 않는다(여는 장면)
  const figureAt = (x, S, k, r, { u = 1, c = 1, yaw = 0, pitch = 0, veil = u, marks = 0, hush = false }, rect, at0) => {
    cur = S; const Q = S.Q, a = overlay(S), b = at0, view = { u0: lerp(a.u0, b.u0, c), v0: lerp(a.v0, b.v0, c), px: lerp(a.px, b.px, c) };
    if (veil > 0) { x.fillStyle = `rgba(13,17,24,${veil})`; x.fillRect(...rect); }
    const o = drawOrbit(x, Q, k, { rect, view, cam: { yaw, pitch, dist: lerp(Q.D, far, c) }, u, from: r.a, to: Math.min(r.b, S.n - 1), felt: S.felt, guess: S.guess, all: S.reps.filter(q => q !== r && q.turn).map(q => [q.a, Math.min(q.b, S.n) - 1]), R: S.A.R * S.A.sc, floor: getImg(S, 0) ? 0 : 0.7, solo: !getImg(S, 0) });
    if (marks > 0.01) {   // 옆에서 봐야 보이는 것: 어깨 높이의 선, 1 팔꿈치, 2 손
      const el = elbowOf(S, k), sh = o.pr([(o.P[11][0] + o.P[12][0]) / 2, (o.P[11][1] + o.P[12][1]) / 2, (o.P[11][2] + o.P[12][2]) / 2]), E = o.pr(o.P[el]), l = 0.62 * sh[3], ca = tone(r, ['elbow'], k), cb = tone(r, ['hands'], k), dir = E[0] >= sh[0] ? 1 : -1; x.save(); x.globalAlpha = marks;
      for (const [w, col] of [[6, 'rgba(8,12,18,.6)'], [2.5, 'rgba(245,242,235,.8)']]) { x.strokeStyle = col; x.lineWidth = w; x.setLineDash(w > 3 ? [] : [10, 9]); x.beginPath(); x.moveTo(sh[0] - l, sh[1]); x.lineTo(sh[0] + l, sh[1]); x.stroke(); } x.setLineDash([]); edge(x, T.sideS, dir > 0 ? sh[0] - l : sh[0] + l, sh[1] - 12, 28, dir > 0 ? 'left' : 'right');
      for (const [i, p, s, col, name] of [[1, E, dir, ca, T.check.elbow], [2, o.grip, -dir, cb, T.check.hands]]) { const d = [s * 56, -48], X0 = p[0] + d[0] + s * 32, Y0 = p[1] + d[1] + 10; badge(x, i, p, d, col); x.globalAlpha = marks * clamp((gapTo(x, name, X0, Y0, s, [[E, o.grip], [o.grip, o.ball]]) - 6) / 24); edge(x, name, X0, Y0, 30, s > 0 ? 'left' : 'right'); x.globalAlpha = marks; } x.restore();
    }
    const f = at(S.felt, k); if (Number.isFinite(f)) {   // 방망이 끝의 무게: 영상 위와 같은 모양
      const R = Math.max(o.r, 30), [bx, by] = o.ball, hr = R * (0.72 + 0.42 * clamp(f, 0, 5)); x.save(); x.beginPath(); x.arc(bx, by, hr, 0, 7); x.fillStyle = 'rgba(255,255,255,.12)'; x.fill(); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2.5; x.stroke();
      const [n, un] = feltT(at(S.felt, still2(k))), z = Math.max(R, 46), one = un === '×', g = at(S.guess, k); x.globalAlpha *= hush && c > 0.02 ? 1 - ease((g - 0.2) / 0.35) : 1 - 0.42 * g; digits(x, n, bx - (one ? z * 0.14 : 0), by + z * (one ? 0.33 : 0.2), z * (one ? 0.92 : n.length > 2 ? 0.86 : 1.04), 700, '#fff', 'center', 6); edge(x, un, one ? bx + z * 0.56 : bx, by + z * (one ? 0.33 : 0.68), Math.round(z * (one ? 0.8 : 0.5)), 'center', '#fff', 700); x.restore(); }
    return o;
  };
  // 큰 숫자 머리: 큰 값(배수) · 윗줄 · 흐림 · 크기(1 = 250px)
  const headline = (x, v, over, soft = 1, z = 1) => {
    const [a, b] = Number.isFinite(v) ? feltT(v) : ['–', ''], Y = top + lerp(232, 296, clamp((z - 0.6) / 0.4)); if (over) txt(x, over, mx, top + 74, 42, 600, C.bone, 'left', W - 2 * mx);
    x.save(); x.globalAlpha *= soft; const w = b ? txt(x, T.about, mx, Y, Math.round(62 * Math.min(1, z + 0.1)), 600, C.soft) + 18 * z : 0, dw = digits(x, a, mx + w - 6, Y, 250 * z, 700, C.bone); txt(x, b, mx + w + dw + (b === '×' ? 0 : 10), Y, Math.round((b === '×' ? 170 : 92) * z), 700, C.bone); x.restore(); return Y;
  };
  // 그 아랫줄: 지금 손에 걸리는 무게. 숫자가 흐릴 때는 왜 흐린지 말한다. 두 글은 겹치지 않게, 흐려진 순간에 갈아 끼운다
  const underline = (x, S, g, Y, al) => { x.save(); x.globalAlpha = al * (0.35 + 0.65 * ease(Math.abs(g - 0.5) / 0.08)); txt(x, g > 0.5 ? T.unsure : nowT(S), mx, Y, 34, 500, C.soft, 'left', W * 0.56); x.restore(); };
  // 여는 장면. 시각은 모두 초: 0~0.5 떨어진다 · 0.5 멈추고 북 · 1.9 관절선이 나타난다 · 2.35 영상이 걷힌다 · 2.6 카메라가 돈다 · OP.go 휘두르기 시작 · 끝 1.65초 전 멈추고 영상이 돌아온다
  const spin = t => { const L = t00, z = clamp((t - 2.6) / (L - 4.35)); return { u: ease((t - 1.9) / 0.45) * (1 - ease((t - (L - 1.2)) / 0.45)), veil: ease((t - 2.35) / 0.5) * (1 - ease((t - (L - 1.65)) / 0.45)), c: ease((t - 2.5) / 1.1) * (1 - ease((t - (L - 2.8)) / 1.15)), yaw: -2 * Math.PI * ease(z), pitch: 0.34 * Math.sin(Math.PI * z) }; };
  const opening = (x, t) => {
    const { S, V, r, k1, turn, drop: D } = OP, L = t00, early = !turn || t < L / 2, G = early ? V : S, { k } = where(t), rk = early && t < 2.6 ? r : repAt(S, k), im = getImg(S, clamp(Math.round(k), 0, S.n - 1)); cur = G;
    const { u, veil, c, yaw, pitch } = turn ? spin(t) : { u: 0, veil: 0, c: 0, yaw: 0, pitch: 0 }, down = t < D, hit = clamp(1 - (t - D) / 0.3), f0 = S.felt[k1];
    if (veil < 0.999) haze(x, im, true); else { x.fillStyle = C.ink; x.fillRect(0, 0, W, H); }
    x.save(); if (veil < 0.999) ground(x, G, im, k); x.restore();
    if (veil < 0.999 && early) { const g = x.createLinearGradient(0, G.y, 0, G.y + 150); g.addColorStop(0, 'rgba(11,14,21,.86)'); g.addColorStop(1, 'rgba(11,14,21,0)'); x.fillStyle = g; x.fillRect(0, G.y, W, 150); }
    const rect = [0, top + 384, W, H - top - 384], fit = [0, top + 384, W, VB - top - 384], place = turn && stage(S, fit, Array.from({ length: 40 }, (_, i) => { const q = 3.2 + i * (L - 5.6) / 39, o = spin(q); return [where(q).k, o.yaw, o.pitch]; }), 'op');
    x.save(); x.beginPath(); x.rect(0, veil > 0 ? 0 : G.y, W, H); x.clip(); x.fillStyle = `rgba(13,17,24,${lerp(early ? 0.2 * ease((t - D) / 0.35) : 0, 1, veil)})`; x.fillRect(0, 0, W, H);
    if (turn) figureAt(x, G, k, rk, { u, c, yaw, pitch, veil: 0, hush: true }, rect, place), im && veil < 0.999 && (x.save(), x.globalAlpha = 1 - veil, sink(x, G), x.restore());
    else { const q = ease((t - 1.1) / 0.8), f = at(S.felt, k); x.lineJoin = x.lineCap = 'round'; for (const o of S.reps) { const e = Math.min(o.b, S.n) - 1; x.globalAlpha = o === r ? 1 : 0.75 * q; x.strokeStyle = o === r ? C.mace : '#fff'; x.lineWidth = o === r ? 8 : 3.5; x.beginPath(); for (let i = o.a; i <= (o === r ? k : e); i++) { const v = pr(S.A.ball[i]); i === o.a ? x.moveTo(...v) : x.lineTo(...v); } x.stroke(); } x.globalAlpha = 1; body(x, G, k, null, null); const g = pr(at(haftOf(S.A), k)), b = pr(at(S.A.ball, k)), R = S.A.R * U * G.s + 7; for (const [w, cl] of [[10, 'rgba(0,0,0,.45)'], [5, C.mace]]) { x.strokeStyle = cl; x.lineWidth = w; x.beginPath(); x.moveTo(...g); x.lineTo(...b); x.stroke(); x.beginPath(); x.arc(...b, R * (0.8 + 0.2 * (Number.isFinite(f) ? f : 1)), 0, 7); x.stroke(); } }
    if (!down && hit > 0) { const b = pr(S.A.ball[k1]), R = S.A.R * U * G.s; x.globalAlpha = 0.85 * hit; x.strokeStyle = '#fff'; x.lineWidth = 3 + 7 * hit; x.beginPath(); x.arc(...b, R * (1.4 + 2.6 * ease(1 - hit)), 0, 7); x.stroke(); }   // 가장 무거운 순간: 한 번 번진다
    x.restore();
    // 큰 숫자: 떨어지는 동안 그 장의 무게가 그대로 올라가 가장 무거운 순간에 멈춘다. 관절선이 도는 동안에는 작아져 자리를 비운다
    const gone = 1 - ease((t - (L - 0.8)) / 0.3), lit = turn ? ease((t - 2.45) / 0.35) * (1 - ease((t - (L - 1.3)) / 0.3)) : 0, first = turn ? 1 - ease((t - 2) / 0.35) : 1, z = turn ? 1 - 0.4 * ease((t - 2.3) / 0.6) : 1, now = at(S.felt, still2(k)), g0 = down || (turn && t > 2.4) ? at(S.guess, k) : 0, sure = turn && t > 2.4 ? 1 - ease((g0 - 0.2) / 0.35) : 1 - 0.42 * g0;
    x.save(); x.globalAlpha = gone; const Y = headline(x, now, '', sure, z * (down ? 1 : 1 + 0.07 * hit * hit)); if (first > 0.01) { x.globalAlpha = gone * first; txt(x, (down ? T.drop : T.open)(kg ? d_(String(kg)) : ''), mx, top + 74, 42, 600, C.bone, 'left', W - 2 * mx); if (down) txt(x, nowT(S), mx, top + 350, 34, 500, C.soft); else { x.globalAlpha *= ease((t - D) / 0.16); txt(x, feltLine(f0), mx, top + 358, 52, 600, C.bone, 'left', W - 2 * mx); } }
    if (lit > 0.01) { x.globalAlpha = gone * lit; txt(x, T.built, mx, top + 74, 42, 600, C.bone, 'left', W - 2 * mx); underline(x, S, 0, Y + 52, gone * lit * sure); txt(x, T.guess, W - mx, top + 350, 28, 500, C.soft, 'right', W * 0.42); dial(x, W - mx - 74, top + 222, 66, yaw, pitch, gone * lit); } x.restore();
    const p = ease((t - (L - 0.5)) / 0.4); if (p > 0 && hasPanel) { const { S: F, k: f1 } = out.then || { S: sets[0], k: sets[0].k0 }, m = board(F, sets.indexOf(F), f1, repAt(F, f1), 0); x.save(); x.globalAlpha = p; x.drawImage(m, 0, 0); x.restore(); }
  };
  // 어디에서 보고 있나: 가운데가 몸(코가 앞), 점이 보는 사람
  const dial = (x, X, Y, R, yaw, pitch, al) => {
    if (al <= 0.01) return; x.save(); x.globalAlpha = al; x.strokeStyle = 'rgba(245,242,235,.35)'; x.lineWidth = 3; x.beginPath(); x.arc(X, Y, R, 0, 7); x.stroke(); x.fillStyle = 'rgba(245,242,235,.85)'; x.beginPath(); x.ellipse(X, Y, 22, 12, 0, 0, 7); x.fill(); x.beginPath(); x.arc(X, Y - 3, 10, 0, 7); x.fill(); x.beginPath(); x.moveTo(X, Y - 22); x.lineTo(X - 7, Y - 10); x.lineTo(X + 7, Y - 10); x.closePath(); x.fill();
    const q = R * Math.cos(clamp(pitch, 0, 1.4)), px = X + Math.sin(yaw) * q, py = Y + Math.cos(yaw) * q, v = Math.cos(yaw), side = pitch > 0.95 ? 3 : v > 0.7 ? 0 : v < -0.7 ? 2 : 1; x.strokeStyle = 'rgba(99,205,246,.5)'; x.lineWidth = 3; x.beginPath(); x.moveTo(px, py); x.lineTo(lerp(px, X, 0.45), lerp(py, Y, 0.45)); x.stroke(); x.beginPath(); x.arc(px, py, 12, 0, 7); x.fillStyle = C.mace; x.fill(); txt(x, T.from[side], X, Y - R - 18, 30, 600, C.bone, 'center'); x.restore();
  };

  // ── 한 장 ─────────────────────────────────────────────
  // 1e-7 · 1e-9 = 반올림으로 아주 조금 모자란 시각도 제 세트의 처음으로 본다
  const where = t => {
    if (OP && t < t00 - 1e-9) return { S: OP.S, si: sets.indexOf(OP.S), k: t < OP.drop ? Math.max(OP.S.k0, OP.k1 - (OP.drop - Math.max(0, t)) * OP.S.A.F) : OP.k2 > OP.k1 ? lerp(OP.k1, OP.k2, clamp((t - OP.go) / (t00 - 1.65 - OP.go))) : OP.k1, end: 0, open: true };
    t = clamp(t, t00, dur - 1e-6); const si = sets.findIndex(S => t < S.t2 - 1e-7), S = sets[si], end = t >= S.t1 ? ease((t - S.t1) / 0.25) || 0.001 : 0, k = end > 0 ? S.n - 1 : Math.min(S.n - 1, Math.round((S.k0 + (t - S.t0) * S.A.F) * 1e6) / 1e6); return { S, si, k, end };
  };
  const clean = x => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
  const draw = (x, t, still = 0) => { const { S, si, k, end, open } = where(t), r = repAt(S, k); held = still > 0 || (open && t < 2.4); rest = still > 0; clean(x); if (open) return opening(x, t); scene(x, S, k, r, end, still); if (hasPanel) panel(x, S, si, k, r, end); };
  // 돌려 보기: 숫자판이 큰 숫자로 바뀌고 그 아래 전부가 관절선의 자리가 된다. 장마다 바탕부터 다시 칠한다(칠하지 않으면 앞 장의 글자가 옅게 남아 두 화면이 겹쳐 보인다). o = { u 영상이 걷힌 정도, c 가운데로 옮겨 온 정도, yaw, pitch, dip 이음매 }
  const drawTurn = (x, t, o) => {
    const { S, si, k } = where(t), r = repAt(S, k), rect = [0, top + 372, W, H - top - 372], fit = [0, top + 372, W, rect[3] - (ui ? 104 : foot)]; held = rest = !!o.held; clean(x); cur = S; x.fillStyle = C.ink; x.fillRect(0, 0, W, H); if (o.u < 0.999) { x.save(); ground(x, S, getImg(S, clamp(Math.round(k), 0, S.n - 1)), k); x.restore(); }
    x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); x.fillStyle = `rgba(13,17,24,${o.u})`; x.fillRect(0, 0, W, H); figureAt(x, S, k, r, { ...o, marks: r.full ? ease((o.c - 0.8) / 0.2) * ease((Math.abs(Math.sin(o.yaw)) - 0.55) / 0.3) * ease((0.9 - o.pitch) / 0.3) : 0 }, rect, stage(S, fit)); if (o.dip > 0) { x.fillStyle = `rgba(13,17,24,${o.dip})`; x.fillRect(...rect); } x.restore();
    if (o.u < 0.625 && hasPanel) { const m = board(S, si, k, r, 0); x.save(); x.globalAlpha = 1 - ease(o.u * 1.6); x.drawImage(m, 0, 0); x.restore(); }
    const al = ease((o.u - 0.45) / 0.5); if (al <= 0) return; const v = Math.max(0, at(S.G.sp, k)), kk = still2(k), g = at(S.guess, k); x.save(); x.globalAlpha = al; headline(x, at(S.felt, kk), S.reps.length > 1 || sets.length > 1 ? `${sets.length > 1 ? T.set(si + 1, sets.length) + ', ' : ''}${T.of(S.reps.indexOf(r) + 1, S.reps.length)}` : T.felt, 1 - 0.42 * g); underline(x, S, g, top + 350, al);
    const X = W * 0.56; txt(x, T.now, X, top + 196, 30, 500, C.soft, 'left', 190); const dw = digits(x, d_(n1(v)), X, top + 268, 76, 700, C.bone); txt(x, 'm/s', X + dw + 8, top + 268, 34, 500, C.soft); txt(x, T.move[S.ph[clamp(Math.floor(k), 0, S.n - 1)]], X, top + 312, 32, 600, C.mace, 'left', 190); dial(x, W - mx - 74, top + 222, 66, o.yaw, o.pitch, al); x.globalAlpha = al; txt(x, T.guess, W - mx, top + 350, 28, 500, C.soft, 'right', W * 0.42); x.restore();
  };
  // 그 시각의 스윙을 돌려 볼 수 있으면 그대로, 아니면 다음으로 돌려 볼 수 있는 스윙의 처음(없으면 -1)
  const turnable = sets.flatMap(S => S.reps.filter(r => r.turn).map(r => ({ S, a: S.t0 + (Math.max(r.a, S.k0) - S.k0) / S.A.F, b: S.t0 + (Math.min(r.b, S.n - 1) - S.k0) / S.A.F })));
  const turnTime = t => { if (!turnable.length) return -1; if (turnable.some(o => t >= o.a - 1e-6 && t < o.b)) return t; return (turnable.find(o => o.a > t - 1e-6) || turnable[0]).a; };
  const turnHeavy = t => { const q = turnTime(t); if (q < 0) return q; const { S, k } = where(q), r = repAt(S, k); return r.hi >= 0 ? timeOf(S, r.hi) : q; };
  const turnSpan = t => { let i = turnable.findIndex(o => t >= o.a - 1e-6 && t < o.b); if (i < 0) i = 0; let j = i; const S = turnable[i].S; while (i > 0 && turnable[i - 1].S === S && turnable[i].a - turnable[i - 1].b < 0.02) i--; while (j + 1 < turnable.length && turnable[j + 1].S === S && turnable[j + 1].a - turnable[j].b < 0.02) j++; return [turnable[i].a, turnable[j].b - 0.5 / S.A.F]; };   // 끊기지 않고 돌아가는 스윙들의 처음과 끝
  // 이 순간의 숫자(멈췄을 때 보이는 칸)
  const moment = t => { const { S, k, end } = where(t), ki = clamp(Math.round(k), 0, S.n - 1), A = S.A, r = repAt(S, k), v = S.felt[ki]; return { ok: Number.isFinite(v), end, v, kg: kg ? v * kg : null, say: Number.isFinite(v) ? feltT(v) : null, line: Number.isFinite(v) ? feltLine(v) : '', phase: S.ph[ki], h: Math.round(S.hgt[ki]), speed: S.G.sp[ki], swing: S.reps.indexOf(r) + 1 }; };
  // 방망이를 잡고 돌리기. hook(t) = 지금 방망이 끝의 자리와 크기(캔버스 눈금) · pull(t, p) = 손가락을 p에 두었을 때의 시각. 길이 겹치는 곳에서 튀지 않게 지금 장 가까이에서만 찾는다
  const hook = t => { const { S, k, end, open: o } = where(t); if (o || end > 0) return null; cur = S; return [...pr(at(S.A.ball, k)), S.A.R * U * S.s + 7]; };
  const pullTo = (t, p) => { const { S, k, end } = where(t); if (end > 0) return t; cur = S; const R = S.A.R * U * S.s; let k0 = Math.round(k); for (let n = 0; n < 4; n++) { let best = null; for (let i = Math.max(S.k0, k0 - 12); i <= Math.min(S.n - 1, k0 + 12); i++) { const q = pr(S.A.ball[i]), w = Math.hypot(q[0] - p[0], q[1] - p[1]) ** 2 + (0.08 * R * (i - k0)) ** 2; if (!best || w < best.w) best = { w, i }; } if (best.i === k0) break; k0 = best.i; } return S.t0 + (k0 - S.k0) / S.A.F; };
  const timeOf = (S, k) => S.t0 + (clamp(k, S.k0, S.n - 1) - S.k0) / S.A.F;
  // 숫자판을 따로 그려 겹칠 때 쓰는 한 장(장마다 새로 만들지 않는다)
  let spare = null; const board = (...a) => { spare = spare || document.createElement('canvas'); spare.width = W; spare.height = YV; panel(spare.getContext('2d'), ...a); return spare; };
  const out = { W, H, YV, VH, dur, t0: t00, open: OP, sets, total, draw, drawTurn, turnTime, turnHeavy, turnSpan, canTurn: turnable.length > 0, hook, pullTo, where, moment, timeOf, feltSay, feltT, T, keep: [], then: null };   // keep = 영상 위에 얹힌 단추들의 자리(캔버스 눈금). 무게판이 비켜 간다
    // then = 여는 장면 뒤에 이어질 자리(짧은 영상). 없으면 첫 세트의 처음
  return out;
}
