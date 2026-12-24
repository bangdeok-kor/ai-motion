// embed.js — 다른 앱(힘의집 운동앱) 안에 끼워 넣을 때의 문. 주소에 #embed=1 이 있을 때만 켜지고, 없으면 아무 일도 하지 않는다.
// 값은 # 뒤에 적는다(? 뒤에 적어도 된다). 브라우저는 파일을 기억할 때 # 뒤를 보지 않으므로, 무게가 바뀌어도 앱을 다시 받지 않는다.
// 받는 것: lang(ko · en · es) · ex(tools.js의 이름: kjerk · kpress · sang · stone · mace · ksnatch · meel · iclub · cbell · kabade · shena · free) · view(back · front, 비우면 그 종목이 가장 잘 보이는 쪽) · kg(0.5~100) · cm(120~220). 틀린 값은 버린다.
// 주는 것: 결과가 나올 때마다 부른 창으로 숫자만 알린다. 같은 주소(origin)의 창에만 가고, 영상 · 그림은 보내지 않는다.
export const ASK = new URLSearchParams(typeof location === 'object' ? location.search.slice(1) + '&' + location.hash.slice(1) : '');
const q = ASK, num = (k, a, b) => { const x = q.get(k) == null ? NaN : +q.get(k); return x >= a && x <= b ? x : null; };
export const EMBED = q.get('embed') === '1';
// 창틀 없이 한 화면으로 열었을 때 돌아갈 곳(#back=/member/). 같은 주소 안의 길만 받는다
export const BACK = EMBED && window.parent === window && /^\/(?!\/)[\w\-./#]*$/.test(q.get('back') || '') ? q.get('back') : '';

// 부른 쪽이 넘긴 처음 값을 설정에 얹는다(저장은 하지 않는다. 사람이 고치면 그때 저장된다)
export function preset(set, tools, best) {
  if (!EMBED) return set;
  const own = tools.includes(q.get('ex')), ex = own ? q.get('ex') : set.ex, view = ['back', 'front'].includes(q.get('view')) ? q.get('view') : own ? best(ex) : set.view, kg = num('kg', 0.5, 100), cm = num('cm', 120, 220);
  return { ...set, ex, view, cm: cm == null ? set.cm : Math.round(cm), kg: kg == null ? set.kg : { ...set.kg, [ex]: Math.round(kg * 2) / 2 } };
}
// type: 'ready' 다 떴다 · 'result' 결과가 나왔다(무게를 고치면 같은 at으로 한 번 더 온다)
export function tell(type, result) {
  if (!EMBED || window.parent === window) return;
  try { window.parent.postMessage({ from: 'ai-motion', v: 1, type, ...(result ? { result } : {}) }, location.origin); } catch (e) { /* 부른 쪽이 없어도 앱은 그대로 돈다 */ }
}
