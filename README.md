# AI 모션 · 중심화 30초 (AI Motion)

방망이(메이스벨 · 클럽벨 · 페르시안밀 · 인디언클럽)를 돌리는 모습을 30초 찍으면, 한 회 한 회가 같은 길 · 같은 박자로 이어지는지 재서 **중심화 %** 로 보여 주는 웹앱입니다.

- 영상은 기기 밖으로 나가지 않습니다. 영상을 받아 가는 서버가 없고, 페이지가 다른 곳으로 연결하지 못하게 막아 두었습니다(Content-Security-Policy). 기록도 그 기기(localStorage)에만 남습니다.
- 숫자는 카메라 한 대의 영상에서 관절 자리를 찾아 어림한 값입니다. 건강이나 몸 상태를 판단하지 않습니다.

## 쓰는 법

1. 주소를 휴대폰 브라우저(사파리 · 크롬)로 엽니다. 인스타그램 · 카카오톡 안에서 열렸다면 위에 뜨는 「브라우저로 열기」를 누르세요.
2. 「지금 찍기」 → 도구 · 무게 · 찍는 방향을 고릅니다. 무게는 기록에만 남고 점수에는 들어가지 않습니다.
3. 휴대폰을 세워 두고 온몸 · 발 · 밝기 · 거리 표시가 켜지는지 봅니다. 「10초 뒤 시작」을 누르고 자리로 가면 소리로 세어 주고, 30초를 찍습니다.
4. 결과: 중심화 % · 축 · 궤적 · 리듬 막대 · 「다음엔 이것 하나」. 「한 회씩 보기」에서 가장 같은 길과 가장 벌어진 길을 겹쳐 볼 수 있습니다.
5. 「저장」에서 기록 카드(이미지) · 분석 영상 · 숫자 표(CSV)를 받습니다. 「지난 기록」은 같은 도구 · 같은 방향끼리 이어서 보여 줍니다.
6. 「북소리에 맞춰 도전」: 지난 기록의 내 박자에서 시작해 한 단마다 5%씩 빨라지는 북소리(1~4단)에 맞춰 찍습니다.

이미 찍어 둔 영상은 「영상 고르기」로 불러와 구간(10~45초)을 정하면 됩니다.

### 잘 나오게 찍는 법

- 머리 위 도구 자리부터 발끝까지 화면에 다 들어오게, 휴대폰은 움직이지 않게 세워 두고, 밝은 곳에서, 한 사람만
- 뒤에서 찍으면 도구가 몸에 덜 가려집니다. 「찍는 방향」을 「뒤에서」로 고르세요.
- 같은 동작을 쉬지 않고 이어 갑니다. 8회(한 회가 2.5초 넘는 느린 동작은 6회)부터 %가 나오고, 그보다 적으면 「연습 기록」으로 남습니다.

## 중심화 %는 이렇게 나옵니다

| 무엇 | 어떻게 재나 | 비중 |
|---|---|---|
| **궤적** | 회차마다 팔이 지나간 길을 32점으로 다시 뽑아, 가운데 길(회차들의 가운데 값)에서 벗어난 거리를 길의 크기로 나눔 | 0.45 |
| **리듬** | 회차 시작 시각이 고른 간격에서 벗어난 정도(60%) + 한 회 안에서 빨라지고 느려지는 흐름이 매번 같은가(40%) | 0.35 |
| **축** | 골반 가운데 · 어깨 가운데가 지나간 길이 회차마다 같은가(몸통 길이 = 1). 무거운 도구는 몸이 같이 흔들리는 것이 바른 동작이라, 흔들림의 크기가 아니라 「매번 같은가」를 봄 | 0.20 |

- 세 값을 0~1로 바꿔 가중 기하평균을 내고 5 단위로 끊습니다. 하나라도 못 재면 %를 내지 않습니다.
- **1회** = 같은 자리로 돌아오기까지 한 바퀴. 좌우를 번갈아 하면 좌우 한 번씩이 1회입니다(같은 쪽끼리 견주기 위해서).
- 팔의 길은 손목을 따라가고, 뒤에서 찍어 손목이 몸에 가려지면 팔꿈치를 따라갑니다. 어느 점으로 쟀는지 결과에 적습니다. **도구 자체(방망이 머리)는 재지 못합니다.**
- 회차 경계는 되풀이가 가장 또렷한 점에서 잡습니다. 원을 그리는 동작은 돈 각도를 쌓아서, 오가는 동작은 2~3회 안쪽의 높낮이를 기준으로 셉니다. 간격이 두 배쯤 벌어진 곳은 놓친 회차로 보고 자리를 채우되, 그 회차는 점수에 넣지 않습니다.
- 지난 기록과는 같은 도구 · 방향 · 잰 관절 · 기준끼리만 견주고, 10점 안쪽 차이는 「비슷함」으로 적습니다.

### 기준은 임시입니다 (`himuzip-2026.12a`)

- 「100%가 되는 값 · 0%가 되는 값」(`js/center.js`의 `REF`)은 방덕이 뒤에서 찍은 영상 다섯 개(메이스벨 · 페르시안밀 · 인디언클럽, 2026-12)에 맞춰 잡은 값입니다. 그 영상들은 지금 70~90% 사이로 나옵니다. 처음 하는 사람의 영상이나 기준 시연 영상이 모이면 다시 맞추고 기준 이름을 바꿉니다.
- 자세 모델이 바뀌면 값이 달라지므로 기준도 다시 맞춥니다. 기록에는 기준 이름과 엔진 판을 함께 남깁니다.

### 같은 영상이면 같은 결과

- 분석할 때마다 자세 추정기를 새로 만들고, 영상을 틀어 놓고 따라가지 않고 1/15초 자리마다 그 장면으로 옮겨서 찾습니다(`js/extract.js`).
- 2026-12-19 맥 크롬에서 시험 영상 여섯 개를 두 번씩 돌려 관절 기록이 글자 하나까지 같은 것을 확인했습니다. 아이폰 · 안드로이드에서는 아직 확인하지 않았습니다.
- 장면 옮기기가 너무 느린 기기에서는 틀면서 찾는 방식으로 바꾸고, 결과에 그 사실을 적습니다. 이때는 같은 영상도 값이 조금 달라질 수 있습니다.

### 못 재는 것

- 카메라 한 대 · 화면 안(좌우 · 위아래)만 봅니다. 앞뒤 방향의 움직임은 빠집니다.
- 도구의 속도 · 힘, 관절이나 허리에 걸리는 힘, 근육이 내는 힘은 재지 않습니다.
- 손목만 돌리는 작은 동작(인디언클럽 손목 서클 등)은 팔이 거의 움직이지 않아 아직 잴 수 없습니다.
- 「명상적 역량」은 재지 않습니다. 화면에도 넣지 않았습니다.

## 북소리

- 곡은 앱이 그 자리에서 합성합니다(녹음 파일 · 외부 음원 없음, `js/music.js`). 타악기만: 낮은 「둠」, 손바닥 「탁」, 한 회의 첫 자리에 작은 종 「팅」.
- 「둠」 두 번이 한 회입니다. 1단은 지난 기록의 내 박자 그대로, 2 · 3 · 4단은 5% · 10% · 15% 빠르게.
- 북소리에 맞춰 찍으면 리듬은 북을 기준으로 봅니다. 사람마다 박을 느끼는 자리와 스피커의 늦음이 달라, 늘 같은 만큼 어긋난 것은 빼고 같은 간격으로 오는지를 봅니다.
- 중심화 70% 이상이고 내 박자가 북소리에서 4% 넘게 벗어나지 않으면 다음 단이 열립니다(그 기기에만 저장).

## 어떻게 만들었나

- 관절 찾기: Google MediaPipe Pose Landmarker(full 모델, 못 읽으면 lite). 라이브러리와 모델을 `mp/`에 함께 넣어 바깥 서버에서 받지 않습니다.
- 빌드 과정 없이 정적 파일만 있습니다. 내 컴퓨터에서 돌려 보려면 이 폴더에서 `python3 -m http.server 8000`을 실행하고 http://localhost:8000 을 엽니다.
- 다른 사이트로 옮기기: 모든 경로가 상대 경로라 폴더째 하위 주소(예: `/ai-motion/`)에 올리면 그대로 돕니다. 서버가 `.wasm`을 `application/wasm`으로 보내야 합니다. 페이지의 보안 정책이 바깥 연결을 막으니, 기록을 사이트로 보내려면 정책과 코드를 함께 고쳐야 합니다.

| 파일 | 하는 일 |
|---|---|
| `index.html` · `style.css` | 화면 |
| `js/app.js` | 흐름: 고르기 → 찍기(또는 영상 고르기) → 읽기 → 결과 → 저장 · 기록 · 북소리 |
| `js/extract.js` | 영상에서 관절 찾기(같은 영상이면 같은 결과) |
| `js/metrics.js` | 다듬기: 빈 장 메우기 · 왼쪽/오른쪽 바로잡기(뒤에서 찍었을 때) · 몸통 길이 |
| `js/center.js` | 회차 세기 · 축 · 궤적 · 리듬 · 중심화 % · 「다음엔 이것 하나」 · CSV |
| `js/draw.js` | 그림: 「호」 · 뼈대와 팔의 길 · 분석 영상 · 기록 카드 · 한 회씩 보기 · 지난 기록 |
| `js/music.js` | 북소리 합성(Web Audio) |
| `js/i18n.js` | 한국어 · English · Español |
| `demo/demo.json` | 예시 결과(방덕의 실제 영상을 같은 계산으로 잰 값, 영상은 없음) |
| `mp/` · `fonts/` | MediaPipe 라이브러리 · 모델, 숫자용 글꼴(Barlow Condensed) |

## 만든 곳

[@persianmeel](https://www.instagram.com/persianmeel/) · 힘의집 [@himuzip](https://www.instagram.com/himuzip/) · 결과 화면의 「호」는 한얼이 만든 PACE Arc 디자인을 따랐습니다(PACE Arc · Created by 한얼).

## 라이선스

이 저장소의 코드는 Apache License 2.0을 따릅니다(`LICENSE`). 함께 넣은 MediaPipe 라이브러리와 모델은 Apache License 2.0, 글꼴 Barlow Condensed는 SIL Open Font License 1.1입니다(`NOTICE`, `fonts/OFL.txt`).

---

## English

Film 30 seconds of club, mace or meel swings and the app shows a **centering %**: how alike your reps are in path, rhythm and body-center movement. Everything runs on your own device; the video is never uploaded (no server, and the page's Content-Security-Policy blocks outside connections). History stays in the browser's local storage.

- **Path (0.45):** each rep's arm path is resampled to 32 points and compared with the median path of all reps.
- **Rhythm (0.35):** how evenly rep starts are spaced (60%) and how alike the speed profile inside each rep is (40%).
- **Axis (0.20):** whether the hip and shoulder centers follow the same path every rep (sameness, not size: heavy tools are meant to move the body).
- The three are combined as a weighted geometric mean and rounded to 5. A % needs 8 reps (6 when one rep takes over 2.5 s); fewer is saved as a practice record.
- One rep = one full cycle back to the same place; when you alternate sides, left plus right is one rep.
- The arm path follows the wrist, or the elbow when the wrist is hidden (filmed from behind). **The tool itself is not tracked.**
- The reference values are provisional (`himuzip-2026.12a`), fitted to five clips of Bangdeok filmed from behind; those clips currently score 70–90%.
- Same video, same result: a fresh pose estimator per run and frame-by-frame seeking at 1/15 s. Verified on Chrome for Mac (six clips, two runs each, identical joint data); not yet verified on phones.
- Not measured: front–back movement, tool speed or force, joint or back loads. This is not a health, injury or posture assessment.

**Drum mode:** the app synthesizes a drum-only track from your own tempo (stage 1) and speeds it up by 5% per stage. Two low beats are one rep.

**Run locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

**License:** Apache License 2.0 (`LICENSE`). MediaPipe library and models: Apache License 2.0; Barlow Condensed: SIL OFL 1.1 (`NOTICE`, `fonts/OFL.txt`).
