// grade.js — 한 세트의 스윙을 회마다 8가지로 점검해 100점으로 매긴다. 화면과 상관없는 순수 계산(swing.js의 결과를 받는다).
// 점수 규칙은 하나뿐이다: 점검 하나가 12.5점. 기준 안 = 12.5, 조금 벗어남 = 6.25, 벗어남 = 0. 못 잰 점검은 점수에서 뺀다.
const med = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? (a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : NaN; };
const hy = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), span = a => Math.max(...a) - Math.min(...a);

// 기준값(cm · 초 · 비율). 앞은 초록 한계, 뒤는 주황 한계. 힘의집 코치의 스윙 열네 번에서 잡은 첫 값이라 언제든 고칠 수 있다.
// 화면의 글(words.js)에 나오는 숫자도 여기서 가져간다. 값을 고치면 기준 이름(app.js의 STD8)도 새로 짓는다
export const LIMIT = {
  elbow: [5, -3],      // 가장 낮은 순간, 팔꿈치가 어깨보다 몇 cm 위인가(이상)
  hands: [3, -4],      // 가장 낮은 순간, 손이 귀보다 몇 cm 아래인가(이상, 음수는 위)
  head: [-0.85, -0.6], // 머리와 방망이 끝이 반대로 움직인 정도(상관, 이하)
  hips: [15, 22],      // 골반이 좌우로 움직인 폭 cm(이하)
  width: [0.9, 0.8],   // 방망이 끝이 오간 폭이 이 세트에서 가장 넓은 스윙의 몇 배인가(이상)
  tempo: [0.07, 0.14], // 한 번에 걸린 시간이 이 세트의 가운데 값과 다른 비율(이하)
  pause: [0.35, 0.5],  // 앞에서 방망이 끝이 1 m/s보다 느린 시간 초(이하). 멈춘 것이 아니라 느려진 것이다. 화면에서도, 앞뒤까지 되살린 길에서도 느릴 때만 센다
  speed: [0.9, 0.8],   // 가장 빠른 순간이 이 세트 최고의 몇 배인가(이상)
};
export const CHECKS = ['elbow', 'hands', 'head', 'hips', 'width', 'tempo', 'pause', 'speed'], EACH = 12.5;
// 가장 낮은 순간 손의 자리: 0 목 · 1 귀 · 2 귀 위
export const handAt = v => (v >= LIMIT.hands[0] ? 0 : v >= LIMIT.hands[1] ? 1 : 2);
const up = (v, [g, a]) => (v >= g ? 2 : v >= a ? 1 : 0), down = (v, [g, a]) => (v <= g ? 2 : v <= a ? 1 : 0);

// Q = solid.js가 되살린 입체(없어도 된다). 몸 앞에서 방망이는 카메라 쪽으로도 움직여, 화면에서만 보면 느려진 것처럼 보일 수 있다
export function gradeSet(A, Q = null, L = LIMIT) {
  const cm = A.sc * 100, F = A.F, sp = A.vel.map(v => Math.hypot(...v) * A.sc), hs = A.hearts, whole = hs.filter(h => h.whole && h.clean);
  const slowAt = (a, lo, sure) => { const lag = k => sp[k] < 1 && !(sure && Q.speed[k] >= 1), w = Math.round(0.4 * A.T); let c = -1; for (let d = 0; d <= w; d++) { for (const k of [a - d, a + d]) if (k >= lo && k < A.n && lag(k)) { c = k; break; } if (c >= 0) break; } if (c < 0) return { s: 0, end: a, from: a }; let i = c, j = c; while (i > lo && lag(i - 1)) i--; while (j < A.n - 1 && lag(j + 1)) j++; return { s: (j - i + 1) / F, from: i, end: j + 1, cut: i === 0 }; };
  const pre = hs.map((h, i) => (i && hs[i - 1].whole && hs[i - 1].clean && hs[i - 1].b === h.a ? hs[i - 1].k : null)), gap = hs.map((h, i) => (pre[i] == null ? NaN : (h.k - pre[i]) / F)), wid = med(whole.map(h => h.ball * 100)), wide = Math.max(...whole.map(h => h.ball * 100)), tem = med(gap), many = whole.length > 1, beat = gap.filter(Number.isFinite).length > 1, best = Math.max(...whole.map(h => Math.max(...sp.slice(h.a, h.b))));
  // 폭 · 박자 · 속도는 같은 세트 안에서 견준다. 견줄 스윙이 없으면(한 번뿐이거나, 이어진 간격이 하나뿐이면) 재지 않은 것으로 둔다
  const reps = hs.map((h, i) => {
    // 한 손이면 쥔 팔만 본다: 손목이 방망이 손잡이에 가까운 쪽
    const near = j => hy(A.P[h.k][j], A.grip[h.k]) * cm, arms = !A.one ? [[11, 13], [12, 14]] : (A.who ? A.who[h.k] === 0 : near(15) < near(16)) ? [[11, 13]] : [[12, 14]], ear = A.ear || A.head;
    const avg = f => { let s = 0, n = 0; for (let k = Math.max(0, h.k - 2); k <= Math.min(A.n - 1, h.k + 2); k++) { s += f(k); n++; } return s / n; };
    const vis = arms.filter(([, e]) => !A.arm?.[e] || A.arm[e][h.k] > 0.5), el = vis.length ? Math.min(...vis.map(([s, e]) => avg(k => (A.P[k][s][1] - A.P[k][e][1]) * cm))) : NaN, ha = avg(k => (A.grip[k][1] - ear[k][1]) * cm);
    let vk = h.a; for (let k = h.a; k < h.b; k++) if (sp[k] > sp[vk]) vk = k; const own = pre[i] == null, sure = !!Q && Q.good(h.a, Math.min(h.b, A.n)), st = slowAt(h.a, own ? h.a : 0, sure), g = own ? (h.b - h.a) / F : gap[i], w = h.ball * 100;
    // 폭과 머리는 스윙이 끝난 뒤가 아니라 반대쪽 끝에 닿은 순간(그 스윙 폭의 99%) 판정한다
    const far = X => { let a = 9, b = -9; const R = []; for (let k = h.a; k < h.b; k++) { a = Math.min(a, X[k][0]); b = Math.max(b, X[k][0]); R.push(b - a); } return h.a + R.findIndex(v => v >= 0.99 * R[R.length - 1]); }, wk = far(A.ball), dk = far(A.head);
    // 골반: 폭이 한계를 처음 넘는 장(넘지 않으면 끝)
    let x0 = 9, x1 = -9, hk = [h.b - 1, h.b - 1]; const over = [false, false]; for (let k = h.a; k < h.b; k++) { x0 = Math.min(x0, A.hip[k][0]); x1 = Math.max(x1, A.hip[k][0]); L.hips.forEach((q, j) => { if (!over[j] && (x1 - x0) * cm > q) { over[j] = true; hk[j] = k; } }); }
    const c = {
      elbow: { v: el, s: Number.isFinite(el) ? up(el, L.elbow) : null, k: h.k }, hands: { v: ha, s: up(ha, L.hands), k: h.k },
      head: { v: h.head * 100, r: h.r, s: down(h.r, L.head), k: dk }, hips: { v: h.hip * 100, s: down(h.hip * 100, L.hips), k: over[1] ? hk[1] : over[0] ? hk[0] : wk, k1: hk[0] },
      width: { v: w, d: w / wide - 1, s: many ? up(w / wide, L.width) : null, k: wk }, tempo: { v: g, d: g / tem - 1, s: beat ? down(Math.abs(g / tem - 1), L.tempo) : null, k: own ? h.b - 1 : h.k, from: own ? h.a : pre[i] },
      pause: { v: st.s, s: sure || st.s <= L.pause[0] ? down(st.s, L.pause) : null,   // 화면에서 빠르면 실제로는 더 빠르니 통과다. 느려 보이는데 앞뒤를 되살리지 못했으면 재지 않은 것으로 둔다
        k: Math.min(h.k, Math.max(h.a, st.end)), from: st.from }, speed: { v: sp[vk], d: sp[vk] / best - 1, s: many ? up(sp[vk] / best, L.speed) : null, k: vk },
    };
    const full = h.whole && h.clean; if (!full) for (const q of CHECKS) c[q].s = null;   // 앞뒤가 잘린 스윙은 채점하지 않는다
    const got = CHECKS.filter(q => c[q].s != null), score = got.length ? Math.round(got.reduce((s, q) => s + c[q].s, 0) / (2 * got.length) * 100) : null;
    return { i, h, a: h.a, k: h.k, b: h.b, dir: h.dir, full, c, score, load: h.load, loadOk: h.ok, pk: h.pk };
  });
  const ok = reps.filter(r => r.full), avg = ok.length ? Math.round(ok.reduce((s, r) => s + r.score, 0) / ok.length) : null;
  // 가장 많이 잃은 점검이 이 세트의 「다음에 고칠 것」, 하나도 잃지 않은 점검이 「잘된 것」
  const lost = CHECKS.map(q => ({ q, lost: ok.reduce((s, r) => s + (2 - (r.c[q].s ?? 2)), 0), n: ok.filter(r => (r.c[q].s ?? 2) < 2).length })).sort((a, b) => b.lost - a.lost);
  return { reps, ok, avg, sp, fix: lost.filter(o => o.lost > 0), strong: lost.filter(o => o.lost === 0).map(o => o.q), med: { width: wid, wide, tempo: tem, speed: best } };
}
// 고칠 것 고르기. sets = coach.js가 연 세트들({ reps, G })
// 두 번 넘게 벗어났거나 한 번이라도 0점인 점검만 꼽는다. 한 번 스친 것은 따로 한 줄로 알린다. 같은 점검은 한 번만, 많이 잃은 것부터 셋까지
// 속도를 잃은 스윙이 모두 폭도 잃었고 폭이 셋 안에 들면, 속도는 폭 칸에서 함께 말한다
export const isLow = (r, q) => r.c[q].s != null && r.c[q].s < 2;
export function toFix(sets) {
  const all = sets.flatMap(S => S.reps), hit = q => all.filter(r => isLow(r, q)), lost = sets.flatMap(S => S.G.fix.map(f => ({ ...f, S }))).sort((a, b) => b.lost - a.lost), one = lost.filter((f, i) => lost.findIndex(g => g.q === f.q) === i);
  const again = one.filter(({ q }) => hit(q).length > 1 || hit(q).some(r => r.c[q].s === 0)), wd = again.slice(0, 3).find(f => f.q === 'width');
  return { lost, once: one.filter(f => !again.includes(f)).map(f => f.q), pick: again.filter(f => !(f.q === 'speed' && wd && wd.S === f.S && f.S.reps.every(r => !isLow(r, 'speed') || isLow(r, 'width')))).slice(0, 3) };
}
// 그 점검에서 가장 크게 벗어난 스윙
export const worstOf = ({ q, S }) => { const far = r => (q === 'hips' || q === 'pause' ? -r.c[q].v : q === 'tempo' ? -Math.abs(r.c[q].d) : q === 'width' || q === 'speed' ? r.c[q].d : q === 'head' ? -r.c[q].r : r.c[q].v), L = S.reps.filter(r => isLow(r, q)), M = L.length ? L : S.reps.filter(r => r.c[q].s != null); return M.reduce((a, r) => (far(r) < far(a) ? r : a)); };
// 지금 이 장에서 방망이 끝이 어느 단계인가: 0 앞 · 1 떨어짐 · 2 등 뒤 · 3 던지기
export function phaseAt(A, k) {
  const y = A.ball[k][1], sh = A.sho[k][1], hp = A.hip[k][1], vy = A.vel[k][1] * A.sc, low = hp - 0.12 * (hp - sh);
  return y > low ? 2 : y < sh - 0.02 && Math.abs(vy) < 1.6 ? 0 : vy > 0 ? 1 : 3;
}
