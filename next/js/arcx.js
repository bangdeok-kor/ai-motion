// arcx.js — 한얼이 만든 ArcX 원본 영상(demo/arcx.mp4)으로 중심화 %를 보인다. 그림 · 글자 · 움직임은 원본 그대로이고, 원본의 20~99%를 0~99%로 늘려 가운데 숫자와 고리만 0에서 시작하게 맞췄다.
// 첫 화면: 0에서 99까지 되풀이한다. 결과 화면: 내 중심화 %까지 차오르고 거기서 멈춘다. 옆의 큰 숫자는 영상의 시각에서 계산해 같이 오른다.
import { h } from './dom.js?v=14';
import { TOP, ROUGH_TOP, liftOf } from './center.js?v=14';

const AT = [[0, 0], [5, 0.378], [10, 0.669], [15, 0.959], [20, 1.29], [25, 1.628], [30, 1.946], [35, 2.354], [40, 2.713], [45, 2.979], [50, 3.35], [55, 3.774], [60, 4.261], [65, 4.791], [70, 5.305], [75, 5.973], [80, 6.674], [85, 7.134], [90, 7.723], [95, 9.577], [99, 11.2]];   // [%, 영상의 초]
const between = (x, i, j) => { if (x <= AT[0][i]) return AT[0][j]; for (let n = 1; n < AT.length; n++) if (x <= AT[n][i]) { const a = AT[n - 1], b = AT[n]; return a[j] + (b[j] - a[j]) * (x - a[i]) / (b[i] - a[i]); } return AT[AT.length - 1][j]; };
export const pctAt = t => between(t, 1, 0), timeOf = p => between(p, 0, 1);
// 원본의 색을 따라간다: 모래색으로 시작해 70%쯤부터 얼음 파랑으로 바뀐다
const tint = p => { const u = Math.min(1, Math.max(0, (p - 66) / 26)), c = [[214, 184, 138], [104, 190, 240]]; return `rgb(${[0, 1, 2].map(i => Math.round(c[0][i] + (c[1][i] - c[0][i]) * u)).join()})`; };
const clip = () => document.querySelector('#arcx video').src;   // 영상은 하나뿐이다: 첫 화면의 것을 같이 쓴다

// box = 영상(video) · 그림(img, 첫 화면만) · 큰 숫자(b)가 든 자리. to = 멈출 %(없으면 끝까지 갔다가 처음부터) · calm = 움직임을 줄여 달라는 기기 · quick = 틀지 않고 바로 그 자리
export function arcx(box, { to = null, calm = false, quick = false } = {}) {
  const v = box.querySelector('video'), n = box.querySelector('b'), stop = to == null ? 0 : timeOf(Math.min(TOP, to)); let on = true, seen = false, done = false, tick = 0, got = null, late = 0, url = '';
  const say = p => { n.textContent = String(Math.round(p)); n.parentElement.style.color = tint(p); };
  // 끝까지 간 화면: 움직임을 줄인 기기 · 영상이 돌지 않는 기기도 여기서 멈춰 있다. 첫 화면은 다 찬 그림(demo/arcx.webp)을 보인다
  const still = s => box.classList.toggle('still', s && to == null), rest = () => { done = true; cancelAnimationFrame(tick); tick = 0; v.pause(); say(to == null ? TOP : to); if (to != null && v.readyState && Math.abs(v.currentTime - stop) > 0.01) v.currentTime = stop; };
  const run = () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(() => { if (!on || v.paused) return; if (to != null && v.currentTime >= stop - 0.02) return rest(); say(pctAt(v.currentTime)); run(); }); };
  // 결과 화면에서는 멈출 자리로 정확히 옮겨야 하니 다 받아서 튼다
  const load = () => (got = got || (async () => { if (to == null) return; try { url = URL.createObjectURL(await (await fetch(clip())).blob()); } catch (e) { url = ''; } v.src = url || clip(); })());
  const ready = () => (v.readyState ? null : new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; v.load(); }));
  async function go() {
    if (!on || !seen || document.hidden || (done && to != null)) return;
    if (to == null && !late && !calm) late = setTimeout(() => { if (on && v.paused) { still(true); say(TOP); } }, 1600);   // 통신이 느리면 그림부터
    try { await load(); if (!on) return; if (calm || quick) { still(true); if (to != null) await ready(); return rest(); } v.muted = true; await v.play(); still(false); run(); } catch (e) { if (e && e.name === 'AbortError') return; still(true); rest(); if (to != null && !v.readyState) Promise.resolve(ready()).then(() => { if (on && done) v.currentTime = stop; }).catch(() => {}); }   // 절전 모드 등으로 못 틀면 숫자부터 적고, 영상이 열리는 대로 그 자리로 옮긴다
  }
  const away = () => { cancelAnimationFrame(tick); tick = 0; v.pause(); }, vis = () => (document.hidden ? away() : go());
  v.loop = to == null; v.muted = true; v.playsInline = true; say(quick ? to : 0); document.addEventListener('visibilitychange', vis); box.addEventListener('click', () => { if (v.paused && !calm) { if (to != null && done) { done = quick = false; v.currentTime = 0; say(0); } go(); } });   // 누르면 처음부터 다시 차오른다
  const io = window.IntersectionObserver ? new IntersectionObserver(L => { seen = L[L.length - 1].isIntersecting; seen ? go() : away(); }, { threshold: to == null ? 0.05 : 0.45 }) : null; if (io) io.observe(box); else { seen = true; go(); }
  return { off() { on = false; clearTimeout(late); away(); document.removeEventListener('visibilitychange', vis); if (io) io.disconnect(); if (url) URL.revokeObjectURL(url); }, get done() { return done || quick; } };   // 다 찼거나, 다 찬 채로 여는 중이면 참
}

// ---------- 결과 화면의 중심화 칸 ----------
const WORDS = {
  ko: {
    name: '중심화', rough: '중심화 어림', part: { axis: '축', path: '길', rhythm: '박자' }, sub: { axis: '몸 가운데가 제자리를 지키나', path: '매번 같은 길을 지나나', rhythm: '같은 박자로 이어지나' },
    low: { axis: '축이 가장 덜 찼습니다', path: '길이 가장 덜 찼습니다', rhythm: '박자가 가장 덜 찼습니다' }, even: '축, 길, 박자가 고르게 찼습니다', what: '중심화는 매번 같은 축, 같은 길, 같은 박자로 움직인 정도입니다.',
    guess: (n, need) => `${n}회로 어림한 값이라 ${ROUGH_TOP}%까지만 찹니다. 쉬지 않고 ${need}회를 이어서 찍으면 어림이 아닌 값이 나옵니다.`, hid: `몸이 가려지거나 화면을 벗어난 장면이 있어 어림한 값이고, ${ROUGH_TOP}%까지만 찹니다. 온몸이 내내 보이게 찍으면 어림이 아닌 값이 나옵니다.`, full: n => `${n}회를 서로 견준 값입니다.`, own: '위의 점수는 코치의 기준과 견준 것이고, 중심화는 내 스윙끼리 견준 것입니다.', base: '기준은 힘의집 코치의 영상에서 잡은 첫 값이라 바뀔 수 있습니다.', pro: '100%의 기준은 표준 선수의 경기를 같은 계산으로 잰 값입니다.',
  },
  en: {
    name: 'Centering', rough: 'Centering, rough', part: { axis: 'Axis', path: 'Path', rhythm: 'Beat' }, sub: { axis: 'Does the middle of the body stay put?', path: 'Does every rep take the same path?', rhythm: 'Does the beat stay even?' },
    low: { axis: 'The axis is the least filled', path: 'The path is the least filled', rhythm: 'The beat is the least filled' }, even: 'Axis, path and beat are evenly filled', what: 'Centering is how closely every rep keeps the same axis, the same path and the same beat.',
    guess: (n, need) => `A rough value from ${n} reps, so it fills only up to ${ROUGH_TOP}%. Film ${need} in a row, without a pause, for the full value.`, hid: `A rough value, because the body was hidden or out of frame at times. It fills only up to ${ROUGH_TOP}%. Keep the whole body in view for the full value.`, full: n => `${n} reps compared with each other.`, own: 'The score above compares you with a coach’s marks. Centering compares your swings with each other.', base: 'The scale starts from videos of a Himuzip coach and may change.', pro: 'The top of the scale is the athletes’ own competition, measured the same way.',
  },
  es: {
    name: 'Centrado', rough: 'Centrado aprox.', part: { axis: 'Eje', path: 'Camino', rhythm: 'Ritmo' }, sub: { axis: '¿El centro del cuerpo sigue en su sitio?', path: '¿Cada rep pasa por el mismo camino?', rhythm: '¿El ritmo es parejo?' },
    low: { axis: 'El eje es lo menos lleno', path: 'El camino es lo menos lleno', rhythm: 'El ritmo es lo menos lleno' }, even: 'Eje, camino y ritmo, llenos por igual', what: 'El centrado es cuánto repites el mismo eje, el mismo camino y el mismo ritmo en cada rep.',
    guess: (n, need) => `Valor aproximado con ${n} reps, por eso llega solo al ${ROUGH_TOP}%. Graba ${need} seguidas, sin pausa, para el valor completo.`, hid: `Valor aproximado, porque el cuerpo quedó tapado o fuera de cuadro en algunos momentos. Llega solo al ${ROUGH_TOP}%. Graba con todo el cuerpo a la vista para el valor completo.`, full: n => `${n} reps comparadas entre sí.`, own: 'La nota de arriba te compara con las marcas de un coach. El centrado compara tus giros entre sí.', base: 'La escala parte de videos de un coach de Himuzip y puede cambiar.', pro: 'El tope de la escala es la competición de los propios atletas, medida igual.',
  },
};
// q = { pct, guess, n, run, comp } · need = 어림이 아닌 값이 나오는 회 수 · own = 코치의 기준으로 매긴 점수가 따로 있는 화면
// 가장 덜 찬 것의 이름. 채워도 크게 오르지 않으면 없다
export const lowName = (lang, q) => { const up = q && liftOf(q); return up ? (WORDS[lang] || WORDS.en).part[up.low] : ''; };
// kit = 훈련 카드(learn.js) · swing = 도구를 흔드는 종목(길의 훈련이 던지는 길이다) · pro = 표준 선수가 있는 종목이면 그 이름(kjerk · ksnatch)
const HOW = { axis: 'spear', path: 'plate', rhythm: 'drum' }, HOW_PRO = { axis: 'dip', path: 'stack', rhythm: 'drum' };
export function arcCard(lang, q, { need = 8, own = false, kit = null, swing = true, pro = '' } = {}) {
  const T = WORDS[lang] || WORDS.en, K = ['axis', 'path', 'rhythm'], p = k => Math.min(TOP, Math.round(100 * q.comp[k].s)), low = K.reduce((a, k) => (q.comp[k].s < q.comp[a].s ? k : a));
  const box = h('div', { cls: 'arcx', role: 'img', 'aria-label': `${q.guess ? T.rough : T.name} ${q.pct}%` }, h('video', { muted: '', playsinline: '', tabindex: '-1', 'aria-hidden': 'true' }), h('p', 'arcx-n', h('small', '', q.guess ? T.rough : T.name), h('span', '', h('b', '', '0'), h('i', '', '%'))), h('p', 'arcx-by', h('b', '', 'ArcX'), 'Created by 한얼'));
  const bar = k => { const i = h('i', '', h('b', '')); i.firstChild.style.width = `${Math.max(1.5, p(k))}%`; return h('div', 'rng', h('span', '', T.part[k]), i, h('span', 'n', `${p(k)}%`), h('small', '', T.sub[k])); };
  return [box, h('h2', '', p(low) >= 85 ? T.even : T.low[low]), h('p', '', T.what), h('div', 'rngs', ...K.map(bar)), ...(() => { const up = kit && liftOf(q); return up ? [h('p', 'can', kit.T.lift(T.part[up.low], q.pct, up.to, !!pro)), pro ? (up.low === 'axis' && pro !== 'kjerk' ? '' : kit.drill(HOW_PRO[up.low], false)) : up.low === 'path' && !swing ? '' : kit.drill(HOW[up.low], false)] : []; })(), h('p', 's', [!q.guess ? T.full(q.n) : q.run >= need ? T.hid : T.guess(q.n, need), own ? T.own : '', pro ? T.pro : T.base].filter(Boolean).join(' '))];
}
