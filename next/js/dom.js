// dom.js — 요소를 짧게 만드는 도구(코치 화면과 모든 도구 화면이 같이 쓴다).
// 요소 만들기: h('p', 'cls' 또는 { 속성 }, ...속)
// 「8 kg」의 8과 kg가 두 줄로 갈라지지 않게 사이를 붙인다
export const glue = s => s.replace(/(\d) (?=(?:kg|cm|m\/s|s)(?![\w]))/g, '$1\u00a0');
export const h = (tag, a, ...kids) => { const e = document.createElement(tag); if (typeof a === 'string') e.className = a; else if (a) for (const [k, x] of Object.entries(a)) { if (k === 'click') e.addEventListener('click', x); else if (k === 'cls') e.className = x; else if (k === 'text') e.textContent = x; else if (k === 'disabled') e.disabled = x; else e.setAttribute(k, x); } e.append(...kids.flat().filter(x => x != null && x !== '').map(x => typeof x === 'string' ? glue(x) : x)); return e; };
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, a, ...kids) => { const e = document.createElementNS(NS, tag); for (const [k, x] of Object.entries(a)) k === 'click' ? e.addEventListener('click', x) : e.setAttribute(k, x); e.append(...kids.flat().filter(x => x != null && x !== '')); return e; };
