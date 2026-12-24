// tools.js — 고를 수 있는 종목. 힘의집 운동앱의 세 갈래로 묶는다: core 고대중심운동 · swing 고대진자운동 · rhythm 고대리듬운동. 카바데는 운동앱의 도구 표에서 진자 도구와 함께 있어 진자에 둔다.
//   kg   먼저 보여 줄 무게(이 밖의 무게는 단추로 맞춘다). 빈 목록이면 무게를 묻지 않는다
//   felt 체감 무게를 내는 길(load.js): ball 도구 끝을 따라간다 · arm 매달린 팔의 연장선 · hand 손의 가속 · calc 영상에서는 재지 못해 계산값만
//   len  도구 길이의 처음 값(cm) · cg 손에서 무게중심까지의 거리 ÷ 도구 길이 · drop 손을 가만히 두고 맨 위에서 떨어뜨렸을 때 맨 아래에서 걸리는 배수(도구 모양으로 계산한 값)
//   view 가장 잘 보이는 쪽
export const GROUPS = [['core', ['kjerk', 'kpress', 'sang', 'stone']], ['swing', ['mace', 'ksnatch', 'meel', 'iclub', 'cbell', 'kabade']], ['rhythm', ['shena']], ['etc', ['free']]];
export const TOOLS = {
  kjerk: { kg: [12, 16, 20, 24, 32], felt: 'hand', view: 'front' }, kpress: { kg: [8, 12, 16, 20, 24], felt: 'hand', view: 'front', test: 1 }, sang: { kg: [10, 15, 20, 25, 30], view: 'side', test: 1 }, stone: { kg: [20, 30, 40, 50, 60], felt: 'hand', view: 'side', test: 1 },
  mace: { kg: [4, 6, 8, 10, 12], felt: 'ball', len: 120, cg: 0.75, drop: 4.7, view: 'back' }, ksnatch: { kg: [12, 16, 20, 24, 28], felt: 'arm', len: 28, cg: 0.6, view: 'front' }, meel: { kg: [2, 4, 6, 8, 10], felt: 'calc', len: 70, cg: 0.54, drop: 4.4, view: 'back' },
  iclub: { kg: [0.5, 1, 1.5, 2, 3], felt: 'arm', len: 50, cg: 0.55, drop: 4, view: 'back' }, cbell: { kg: [4, 6, 8, 10, 12], felt: 'arm', len: 60, cg: 0.53, drop: 4, view: 'front' }, kabade: { kg: [10, 15, 20, 25, 30], view: 'front', test: 1 },
  shena: { kg: [], view: 'side', test: 1 }, free: { kg: [], view: 'back' },
};
export const EXS = GROUPS.flatMap(g => g[1]);
export const bestView = ex => (TOOLS[ex] && TOOLS[ex].view === 'front' ? 'front' : 'back');   // 종목을 고르면 먼저 눌러 둘 방향. 옆에서 찍는 종목은 앱이 영상에서 알아챈다
export const lenOf = (ex, tl) => (TOOLS[ex] && TOOLS[ex].len ? (tl && tl[ex]) || TOOLS[ex].len : 0);
