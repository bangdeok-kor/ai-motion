// freeview.js — 모든 도구 · 방향의 결과 화면 아래에 붙는 리포트. 다음에 이것 하나 → 값 넷 → 매번 같은가 → 관절이 움직인 폭 → 어떻게 쟀나.
// 정답과 견주지 않는다: 이 사람의 가운데 값에서 회마다 얼마나 벗어났는지만 보인다. 글은 freewords.js, 재는 것은 move.js가 맡는다.
import { h } from './dom.js?v=14';
import { EVEN } from './move.js?v=14';
import { valueOf, partsOf } from './freewords.js?v=14';
import { makeFree } from './free.js?v=14';
import { feltPart, jointPart, sources, ROM } from './learn.js?v=14';
import { lowName } from './arcx.js?v=14';

const TONE = ['r', 'a', 'g'], fin = Number.isFinite, med = a => { a = a.filter(fin).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; };

// to(k) = 그 장으로 가서 멈추기 · again(점검) = 이것만 다시 찍기 · sure() = 뒤에서 찍은 영상이 맞다. 돌려주는 것: { one: 영상 바로 아래 칸, parts: 리포트의 조각들 }
export function freePage({ C, D, o, lang, to, again, sure, kit }) {
  const T = C.T, P = T.P, S = C.sets[0], M = S.M, R = S.reps, G = S.good, f = M.fix, es = lang === 'es', num = s => (es ? String(s).replace(/(\d)\.(\d)/g, '$1,$2') : String(s)), cmOf = v => v * M.trails[0].size * M.cm;
  const val = (q, v) => valueOf(q, q === 'path' ? cmOf(v) : v, es), range = (q, a, b) => { const [x, u] = partsOf(q, q === 'path' ? cmOf(a) : a, es), [y] = partsOf(q, q === 'path' ? cmOf(b) : b, es); return x === y ? x + u : P.to(x, y) + u; };
  const goAgain = (label, q) => (o.demo ? '' : h('button', { type: 'button', cls: 'go', click: () => again(q) }, label)), see = k => h('button', { type: 'button', cls: 'see', click: () => to(k) }, P.see);

  // 다음에 이것 하나: 가장 벗어난 회의 가장 벗어난 순간을 영상 한 장으로 보인다
  let pic = ''; if (f && !M.blind && D.still) try { const cv = document.createElement('canvas'), F = makeFree(D.video, D.sets, () => D.still, { lang, kg: o.kg || 0, ex: o.ex, panel: false, top: 0, vh: [620, 760], fin: true, only: f.k }); cv.width = F.W; cv.height = F.H; F.draw(cv.getContext('2d'), F.timeOf(F.sets[0], f.k)); pic = h('button', { type: 'button', cls: 'fix-pic', 'aria-label': P.see, click: () => to(f.k) }, cv); } catch (e) { pic = ''; }
  const one = M.blind ? [h('p', 's', P.oneL), h('h2', 'a', P.blindH[M.blind]), h('p', '', P.blindP[M.blind]), h('div', 'two', goAgain(P.more, ''))] : f ? [h('p', 's', P.oneL), h('h2', TONE[f.worst.c[f.q].s], P.fix[f.q][0]), pic, h('p', '', num(P.fix[f.q][1](f, range(f.q, f.lo, f.hi))), ' ', P.worst(R.indexOf(f.worst) + 1)), h('p', '', P.fix[f.q][2]), h('div', 'two', goAgain(P.go, f.q), see(f.k))]
    : G.length > 2 ? [h('h2', 'g', M.allEven ? P.okH : P.mostH), h('p', '', M.allEven ? P.okP : P.mostP), h('div', 'two', goAgain(P.more, ''))] : [h('h2', 'x', P.fewH(M.need)), h('p', '', P.fewP), h('div', 'two', goAgain(P.more, ''))];

  const big = (a, u, t, pre) => h('div', '', h('b', 'n', pre ? h('em', '', pre) : '', num(a), u ? h('u', '', u) : ''), h('span', '', t)), felt = S.kgOn ? M.feltTop || Math.max(...M.felt.slice(S.k0, S.n).filter(fin)) : NaN, one1 = G.length ? G : R, mid = q => (fin(M.mids[q]) && q !== 'path' ? M.mids[q] : med(one1.map(r => r.v[q])));
  const sum = h('section', 'sum', h('h2', '', R.length > 1 ? P.head(R.length) : P.headNone), D.was && P.whyNot[D.was] ? h('p', 's', P.whyNot[D.was]) : '', D.was === 'front' ? h('button', { type: 'button', cls: 'see', click: () => sure() }, P.sure) : '', M.cen || M.blind ? '' : h('p', '', M.quiet ? P.quietP : R.length < 2 ? P.noneP : M.short ? P.needP(M.least) : P.nopctP), o.vs ? h('p', 's', o.vs) : '', o.drum ? h('p', 'drum', o.drum) : '',
    h('div', 'nums four', big(S.peak.toFixed(1), 'm/s', P.nSpeed(T.speed[S.mode])), one1.length ? big(mid('tempo').toFixed(2), P.sec, P.nTempo) : '', fin(felt) ? big(...C.feltT(felt), P.nLoad, T.about) : one1.length ? big(...partsOf('top', mid('top'), es).map(s => s.trim()), P.nTop) : '', one1.length ? big(...partsOf('width', mid('width'), es).map(s => s.trim()), P.nWidth) : ''));

  const parts = [sum], lo = { lang, snaps: D.snaps, to: (_, k) => to(k), low: lowName(lang, M.cen) }, w1 = feltPart(kit, C.sets, o, lo), w2 = jointPart(kit, C.sets, o, lo); if (w1) parts.push(w1); if (w2) parts.push(w2);
  if (S.even) parts.push(h('section', '', h('h2', '', P.evenH), h('p', '', P.evenP), h('div', 'checks', ...EVEN.map((q, i) => { const v = q === 'path' ? med(G.map(r => r.v.path)) : M.mids[q], g = h('div', 'qs', ...R.map((r, j) => { const c = r.c[q], ok = c.s != null; return h('button', { type: 'button', cls: ok ? TONE[c.s] : 'x', disabled: !ok, 'aria-label': P.sq(j + 1, T.check[q], ok ? `${val(q, c.v)}, ${P.tone[c.s]}` : P.none), click: () => to(r.at[q]) }); })); g.style.gridTemplateColumns = `repeat(${R.length},minmax(0,1fr))`; return h('div', 'chk-row', h('h3', '', i < 3 ? h('i', 'n', String(i + 1)) : '', T.check[q]), h('span', 'v n', h('small', '', q === 'path' ? P.off : P.mid), val(q, v)), g); }))));
  // 관절이 움직인 폭: 위의 셋으로 뜻을 말하고, 아홉 곳 모두는 접어 둔다
  const J1 = kit.T.joint;
  const J = ['elL', 'elR', 'shL', 'shR', 'trunk', 'hiL', 'hiR', 'knL', 'knR'].filter(q => fin(M.span[q][0])); if (J.length) (w2 || parts[parts.length - 1]).append(h('details', 'why', h('summary', '', J1.all), h('p', 's', J1.allP, M.view === 'side' ? '' : ` ${J1.hid}`), h('div', 'rngs', ...J.map(q => { const [a, b] = M.span[q], t = q === 'trunk'; return row(T.joint[q], a, b, t ? -45 : 0, t ? 45 : 180, `${Math.round(t ? Math.min(Math.abs(a), Math.abs(b)) * (a * b < 0 ? 0 : 1) : a)}–${Math.round(t ? Math.max(Math.abs(a), Math.abs(b)) : b)}°`, '', t ? [] : ROM[q.slice(0, 2)]); }))));
  const notes = [M.turned ? P.turned(T.view[M.view]) : '', D.part ? P.part(...D.part.map(Math.round)) : '', D.crowd ? P.crowd : '', M.dim ? P.dim : '', D.sets[0].cam && D.sets[0].cam.T ? P.shaky : '', D.fallback ? P.fallback : ''].filter(Boolean);
  parts.push(h('section', 'how', h('h2', '', P.howH), ...[...notes, ...P.how(o.cm, S.mode, o.ex === 'free')].map(s => h('p', 's', s)), h('details', 'why', h('summary', '', kit.T.srcH), ...sources(lang, o.ex).map(s => h('p', 's', s))))); return { one, parts };
  function row(name, a, b, lo, hi, say, sub, ends = []) { const x = v => 100 * Math.min(1, Math.max(0, (v - lo) / (hi - lo))), bar = h('i', '', h('b', '')); bar.firstChild.style.left = `${x(a)}%`; bar.firstChild.style.width = `${Math.max(1.5, x(b) - x(a))}%`; for (const e of ends) if (fin(e)) { const m = h('s', ''); m.style.left = `${x(e)}%`; bar.append(m); } return h('div', 'rng', h('span', '', name), bar, h('span', 'n', say), sub ? h('small', '', sub) : ''); }
}
