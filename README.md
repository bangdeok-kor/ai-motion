# AI 동작 분석 · AI Motion Analysis

운동 영상을 고르면 휴대폰 안에서 AI가 관절을 찾아, **반복 횟수 · 한 번 걸린 시간 · 주로 움직인 관절 각도**를 얹은 분석 영상(1080×1920)과 기록 카드를 만들어 줍니다.

- 영상은 기기 밖으로 나가지 않습니다. 영상을 받아 가는 서버가 없고, 페이지가 다른 곳으로 연결하지 못하게 막아 두었습니다(Content-Security-Policy).
- 화면의 숫자는 영상 속 관절 위치로 잰 추정값입니다. 건강이나 자세를 평가하지 않습니다.

## 쓰는 법

1. 주소를 휴대폰 브라우저(사파리 · 크롬)로 엽니다. 인스타그램 · 카카오톡 안에서 열렸다면 위에 뜨는 「브라우저로 열기」를 누르세요.
2. 「운동 영상 고르기」로 영상을 고르고, 분석할 구간(2~30초)을 정합니다.
3. 「분석 시작」을 누르면 관절을 찾은 뒤, 영상을 원래 속도로 틀며 분석 화면을 녹화합니다. 컴퓨터에서 재 보니 구간 길이의 2배쯤 걸렸고, 휴대폰에서는 더 걸릴 수 있습니다. 그동안 화면을 켜 두세요.
4. 「영상 저장」 · 「기록 카드 저장」으로 사진 앱에 저장하거나 바로 공유합니다.

## 잘 나오게 찍는 법

- 머리부터 발끝까지 화면에 다 들어오게
- 휴대폰은 움직이지 않게 세워 두고
- 옆이나 앞에서, 밝은 곳에서
- 10~30초, 한 사람만

## 어떻게 만들었나

- 관절 찾기: Google MediaPipe Pose Landmarker(lite 모델). 라이브러리와 모델을 `mp/`에 함께 넣어, 바깥 서버에서 받지 않습니다.
- 반복 세기: 손 높이 · 손 좌우 · 한 손씩 · 몸 위아래 · 몸통 기울기 가운데 가장 규칙적으로 되풀이되는 움직임을 자기상관으로 찾고, 여러 신호가 같은 주기를 가리키면 그 주기를 믿습니다(`js/metrics.js`).
- 녹화: 브라우저의 MediaRecorder(mp4, 안 되는 브라우저는 webm). 소리는 넣지 않습니다.
- 빌드 과정 없이 정적 파일만 있습니다. 내 컴퓨터에서 돌려 보려면 이 폴더에서 `python3 -m http.server 8000`을 실행하고 http://localhost:8000 을 엽니다.

| 파일 | 하는 일 |
|---|---|
| `index.html` · `style.css` | 화면 |
| `js/app.js` | 흐름: 영상 고르기 → 구간 → 관절 찾기 → 녹화 → 저장 |
| `js/metrics.js` | 계산: 반복 · 템포 · 관절 각도(브라우저 · Node 둘 다에서 돌아감) |
| `js/draw.js` | 그림: 뼈대 · 손 궤적 · 각도 호 · 숫자판 · 기록 카드 |
| `js/i18n.js` | 한국어 · English · Español |
| `mp/` | MediaPipe 라이브러리 · wasm · 모델 |

## 만든 곳

[@persianmeel](https://www.instagram.com/persianmeel/) · 힘의집 [@himuzip](https://www.instagram.com/himuzip/)

## 라이선스

이 저장소의 코드는 Apache License 2.0을 따릅니다(`LICENSE`). 함께 넣은 MediaPipe 라이브러리와 모델도 Apache License 2.0입니다(`NOTICE`).

---

## English

Pick a workout video and the AI finds your joints on your own phone, then makes an analysis video (1080×1920) with **reps, time per rep and the angle of the joint that moved most**, plus a result card.

- Your video never leaves your device. No server receives it, and the page is blocked from connecting anywhere else (Content-Security-Policy).
- The numbers are estimates from joint positions in the video. They are not a health or posture assessment.

**How to use:** open the link in Safari or Chrome (if it opened inside Instagram or KakaoTalk, tap “Open in browser”), choose a video, set a 2–30 s section, tap “Start analysis”, then save the video and the card. On a computer it took about twice the section length; a phone may take longer.

**For the best result:** whole body in frame, phone standing still, side or front view in good light, 10–30 seconds, one person.

**Run locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

**License:** Apache License 2.0 (`LICENSE`). MediaPipe library and model: Apache License 2.0 (`NOTICE`).
