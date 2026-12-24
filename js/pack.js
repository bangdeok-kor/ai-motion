// pack.js — 결과를 파일로: 숫자 표(CSV)와 예시 데이터(demo/mace.json)를 싸고 푸는 일.
import { solid } from './solid.js?v=11';
const f = (v, d) => (Number.isFinite(v) ? v.toFixed(d).replace(/^-(0(?:\.0+)?)$/, '$1') : ''), PH = ['front', 'drop', 'bottom', 'throw'];

// 장마다 한 줄. 못 잰 칸은 비운다. sets = makeCoach(…).sets
export function coachCSV(sets, kg = 0) {
  const head = ['set', 'swing', 'swing_score', 'time_s', 'phase', 'felt_weight_x', ...(kg ? ['felt_weight_kg'] : []), 'mace_x_cm', 'mace_height_from_shoulder_cm', 'mace_speed_m_s', 'elbow_left_deg', 'elbow_right_deg', 'arm_raise_left_deg', 'arm_raise_right_deg', 'torso_lean_deg', 'shoulder_line_deg', 'hip_line_deg', 'knee_left_deg', 'knee_right_deg', 'head_x_cm', 'hip_x_cm'], out = [head.join(',')];
  sets.forEach((S, i) => {
    const A = S.A, cm = A.sc * 100;
    for (let k = S.k0; k < S.n; k++) {
      const n = S.reps.findIndex(r => k >= r.a && k < r.b), r = S.reps[n];
      out.push([i + 1, r ? n + 1 : '', r ? r.score : '', f((S.src || 0) + k / A.F, 3), PH[S.ph[k]], f(S.felt[k], 2), ...(kg ? [f(S.felt[k] * kg, 1)] : []), f((A.ball[k][0] - S.cx) * cm, 1), f(S.hgt[k], 1), f(S.G.sp[k], 2),
        ...['elL', 'elR', 'shL', 'shR', 'trunk', 'sho', 'hip', 'knL', 'knR'].map(q => f(A.ang[q][k], 0)), f((A.head[k][0] - S.cx) * cm, 1), f((A.hip[k][0] - S.cx) * cm, 1)].join(','));
    }
  });
  return out.join('\n');
}

// 모든 도구 화면의 숫자 표: 장마다 한 줄. 자리는 어깨 가운데에서 잰 cm(S = makeFree(…).sets[0])
export function freeCSV(S) {
  const M = S.M, cm = M.cm, t0 = S.src || 0, name = { ball: 'tool', grip: 'grip', 15: 'hand_left', 16: 'hand_right', 13: 'elbow_left', 14: 'elbow_right' }, out = [['rep', 'time_s', ...M.trails.flatMap(t => [`${name[t.j]}_x_cm`, `${name[t.j]}_height_from_shoulder_cm`, `${name[t.j]}_speed_m_s`]), 'elbow_left_deg', 'elbow_right_deg', 'arm_raise_left_deg', 'arm_raise_right_deg', 'torso_lean_deg', 'shoulder_line_deg', 'hip_line_deg', 'hip_left_deg', 'hip_right_deg', 'knee_left_deg', 'knee_right_deg', 'head_x_cm', 'hip_x_cm'].join(',')];
  for (let k = S.k0; k < S.n; k++) { const n = S.reps.findIndex(r => k >= r.a && k < r.b), x = p => f((p[0] - M.sho[k][0]) * cm, 1); out.push([n < 0 ? '' : n + 1, f(t0 + k / M.F, 3), ...M.trails.flatMap(t => (t.on[k] > 0.3 ? [x(t.X[k]), f(t.h[k], 1), f(t.v[k], 2)] : ['', '', ''])), ...['elL', 'elR', 'shL', 'shR', 'trunk', 'sho', 'hip', 'hiL', 'hiR', 'knL', 'knR'].map(q => f(M.ang[q][k], 0)), x(M.head[k]), x(M.hip[k])].join(',')); }
  return out.join('\n');
}

// 예시: 화면에 쓰는 값만 소수 넷째 자리까지. 못 잰 값은 null
const PTS = ['grip', 'ball', 'vel', 'pull', 'head', 'ear', 'sho', 'hip', 'ank'], ONE = ['load', 'who', 'ratio'], JN = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], r4 = v => (Number.isFinite(v) ? Math.round(v * 1e4) / 1e4 : null), r3 = v => Math.round(v * 1e3) / 1e3;
export function packSet(o) {
  const A = o.A, a = { back: A.back, F: A.F, n: A.n, sc: r4(A.sc * 100) / 100, R: A.R, T: A.T, one: A.one, alt: A.alt, r: A.r };
  a.sc = A.sc; for (const q of PTS) a[q] = A[q].flatMap(p => [r4(p[0]), r4(p[1])]);
  for (const q of ONE) a[q] = Array.from(A[q], r4);
  if (o.q) a.q = { ...o.q, zg: o.q.zg.map(r3), d: o.q.d.map(r3), hz: o.q.hz.map(r3), fa: o.q.fa.map(r3), z: o.q.z.map(v => v.map(r3)) };   // 앞뒤 자리(solid.js의 depths)
  a.P = JN.map(j => A.P.flatMap(p => [r4(p[j][0]), r4(p[j][1])])); a.arm = Object.fromEntries(Object.entries(A.arm).map(([j, v]) => [j, v.map(x => Math.round(x * 100) / 100)])); a.ang = Object.fromEntries(Object.entries(A.ang).map(([q, v]) => [q, v.map(x => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null))])); a.hearts = A.hearts;
  return { id: o.id, src: o.src || 0, dark: false, A: a };
}
export function unpackSet(o) {
  const a = o.A, A = { ...a }, two = v => Array.from({ length: a.n }, (_, k) => [v[2 * k], v[2 * k + 1]]);
  for (const q of PTS) A[q] = two(a[q]); A.P = Array.from({ length: a.n }, (_, k) => Object.fromEntries(JN.map((j, i) => [j, [a.P[i][2 * k], a.P[i][2 * k + 1]]])));
  A.ang = Object.fromEntries(Object.entries(a.ang).map(([q, v]) => [q, v.map(x => (x == null ? NaN : x))]));
  return { ...o, A, Q: a.q ? solid(A, a.q) : null };
}
