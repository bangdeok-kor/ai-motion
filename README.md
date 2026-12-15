# AI 동작 분석 · AI Motion Analysis

운동 영상을 고르면 휴대폰 안에서 AI가 관절을 찾아 세 가지를 만들어 줍니다.

- **분석 영상(1080×1920):** 반복 횟수 · 한 번 걸린 시간 · 주로 움직인 관절 각도 · 무게중심 · 땅을 누르는 힘을 얹은 영상
- **기록 카드 · 데이터 시트(사진):** 양쪽 관절 각도와 좌우 차이 · 손 속도 · 무게중심 흔들림 · 발 폭 · 땅을 누르는 힘 그래프 · 부위별 부하 · 회차별 표
- **숫자 표(CSV):** 1/15초마다 모든 값. 엑셀 · 구글 시트에서 열립니다.

- 영상은 기기 밖으로 나가지 않습니다. 영상을 받아 가는 서버가 없고, 페이지가 다른 곳으로 연결하지 못하게 막아 두었습니다(Content-Security-Policy).
- 화면의 숫자는 영상 속 관절 위치로 잰 추정값입니다. 건강이나 자세를 평가하지 않습니다.

## 쓰는 법

1. 주소를 휴대폰 브라우저(사파리 · 크롬)로 엽니다. 인스타그램 · 카카오톡 안에서 열렸다면 위에 뜨는 「브라우저로 열기」를 누르세요.
2. 「운동 영상 고르기」로 영상을 고르고, 분석할 구간(2~30초)을 정합니다.
   「더 자세히 (선택)」에 키 · 몸무게 · 든 도구 무게를 넣으면 cm · kg 값이 나옵니다. 넣은 값은 그 기기에만 남습니다.
3. 「분석 시작」을 누르면 관절을 찾은 뒤, 영상을 원래 속도로 틀며 분석 화면을 녹화합니다. 컴퓨터에서 재 보니 구간 길이의 2배쯤 걸렸고, 휴대폰에서는 더 걸릴 수 있습니다. 그동안 화면을 켜 두세요.
4. 「영상 저장」 · 「기록 카드 저장」 · 「데이터 시트 저장」 · 「숫자 표(CSV) 저장」으로 저장하거나 바로 공유합니다.
   몸 정보를 바꿨다면 「다시 만들기」를 누르면 새 값으로 다시 계산합니다.

## 잘 나오게 찍는 법

- 머리부터 발끝까지 화면에 다 들어오게
- 휴대폰은 움직이지 않게 세워 두고
- 방망이 운동은 뒤에서 찍으면 방망이와 손이 몸에 덜 가려져요. 밝은 곳에서
- 10~30초, 한 사람만

### 뒤에서 찍을 때

- 「찍은 방향」을 「뒤에서」로 고르세요. MediaPipe는 사람이 카메라를 보고 있다고 여겨, 뒷모습에서는 왼쪽 · 오른쪽 이름을 자주 바꿔 붙입니다. 2026-12-15 뒷모습 시험에서는 한 영상은 모든 장이, 다른 영상은 약 20%가 바뀌어 있었습니다.
- 「뒤에서」를 고르면, 골반 순서(안 보이면 어깨 순서)가 거꾸로 잡힌 장만 왼쪽 · 오른쪽 점을 서로 바꿉니다(`fixSides`, `js/metrics.js`). 두 시험 영상 모두 모든 장이 바르게 맞춰졌습니다. 옆모습처럼 두 점이 겹친 장은 앞 장의 판단을 따릅니다.
- 결과를 본 뒤 방향을 바꾸고 「다시 만들기」를 누르면, 관절을 다시 찾지 않고 그 자리에서 다시 잽니다.

### 진자 궤적

- 회차마다 두 손목이 그린 길을 옅게 겹쳐 쌓습니다(영상은 최근 8회, 기록 카드는 전부). 같은 길로 돌수록 한 줄로 모여 진해지고, 흔들리면 여러 갈래로 흩어집니다.
- 방망이 머리는 재지 않습니다. 손목 점만 씁니다. 앞에서 찍으면 손이 머리 뒤로 갈 때 점이 흔들려 선이 흩어질 수 있어요.

## 무엇을 재고, 얼마나 믿을 수 있나

| 묶음 | 항목 | 어떻게 |
|---|---|---|
| 영상에서 잰 값 | 어깨 · 팔꿈치 · 고관절 · 무릎 각도(양쪽), 좌우 차이, 몸통 기울기, 반복 · 템포 | 화면 속 관절 위치로 바로 계산 |
| 영상에서 잰 값 | 손 속도(m/s), 무게중심 좌우 · 위아래 흔들림, 머리 흔들림, 발 폭 | 키로 화면 크기를 맞춘 뒤 계산(아래 「크기 맞추기」) |
| 어림값 | 땅을 누르는 힘(몸무게의 몇 배 · kg) | 몸 마디마다 무게 × 가속도를 더함(힘판으로 잰 값이 아님) |
| 어림값 | 두 어깨 · 골반이 받는 힘, 몸통을 옆으로 꺾는 힘(골반 높이) | 팔, 고관절 위 몸 전체(골반 포함)를 받치고 움직이는 데 드는 알짜 힘 |

- **크기 맞추기:** 다리 길이(고관절 → 무릎 → 발목)가 키의 0.491배라는 표준 비율로 화면 1픽셀이 몇 cm인지 정합니다. 다리가 안 보이면 팔(0.332배)을 씁니다. 키를 넣지 않으면 170cm로 두고, 시트에 「가정」이라고 적습니다.
- **몸 마디 무게:** 머리 · 몸통 · 위팔 · 아래팔 · 손 · 넓적다리 · 종아리 · 발의 무게 비율과 무게중심 위치는 de Leva(1996)의 성인 남성 값입니다. 여성 · 어린이는 조금 다릅니다.
- **흔들림 다듬기:** 관절 위치를 앞뒤 0.07~0.12초 범위에서 2차 곡선으로 맞춰 속도 · 가속도를 구합니다. 그래서 빨리 바뀌는 힘일수록 작게 나옵니다. 30fps 영상에서 1초에 0.8번 오가는 움직임은 약 7%, 1.5번은 약 21%, 2.5번은 약 57% 작게 나옵니다. 착지나 순간 충격은 실제보다 훨씬 작게 나옵니다.
- **도구:** 케틀벨 · 덤벨 · 원판처럼 무게가 손 가까이 있으면 손과 함께 움직이는 무게로 넣습니다. 메이스 · 클럽 · 밀 · 방망이처럼 무게가 끝에 있으면 도구 끝을 따라가지 못하므로 **무게만** 더하고, 휘두르는 힘은 넣지 않습니다.

**못 재는 것**

- 카메라 한 대 · 화면 안(좌우 · 위아래)만 봅니다. 카메라 쪽 앞뒤 방향 힘은 빠집니다.
- 어깨 · 골반 값은 근육이 내는 힘이나 관절 안쪽 압박력이 아닙니다. 근육 힘이 더해지는 관절 압박은 이보다 큽니다. 허리(요추) 한 곳에 걸리는 힘도 따로 계산하지 않습니다.
- 건강 · 부상 위험 · 자세의 좋고 나쁨을 판단하지 않습니다.

**검산:** 값을 미리 아는 합성 움직임(가만히 서기 · 5cm 0.8Hz 위아래 · 팔 뻗기, 잡음 · 빠진 장면 · 15fps 포함)에서 몸무게 배수가 2% 안쪽으로 맞았습니다. 같은 영상을 따로 만든 오프라인 분석과 비교하면 몸 무게중심 위치가 1~2cm 안에서 같았습니다. 크기 맞추기는 같은 영상 속 메이스 공으로도 따로 재 봤습니다. 공 지름을 23.2cm로 보면 1픽셀이 2.42~2.59mm로, 키(182cm)로 맞춘 값 2.42mm와 비슷했습니다. 힘판으로 잰 값과는 아직 비교하지 않았습니다.

## 점검표 (종목을 고르면)

종목을 고르면 점수(100점)와 「다음엔 이렇게」 한두 줄이 담긴 코칭 카드가 나옵니다. 고르지 않으면 숫자만 나옵니다.

| 종목 | 점검하는 것 (배점) |
|---|---|
| 메이스벨 스윙 | 박자가 고른가 30 · 등 뒤에서 팔꿈치가 높이 들리는가 25 · 멈칫거리지 않는가 20 · 끝까지 속도 15 · 회차마다 손 속도 10 (던지기라 몸이 기우는 것은 감점하지 않음) |
| 페르시안밀 스윙 (기리) | 박자 25 · 곧게 서 있는가 20 · 궤적이 작은가 20 · 골반이 좌우로 도는가 10 · 체중이 좌우로 오가는가 10 · 좌우 손 속도 15 |
| 인디언클럽 스윙 (서클 1 · 2) | 완전한 원(손목 기준) 25 · 멈칫거리지 않는가 25 · 곧게 서 있는가 15 · 몸이 흔들리지 않는가 15 · 두 팔이 같이 가는가 20 |
| 클럽벨 스윙 (밀) | 팔꿈치가 90° 가까이 접히는가 30 · 박자 25 · 곧게 서 있는가 20 · 끝까지 속도 25 |
| 케틀벨 스내치 | 머리 위에서 팔이 다 펴지는가 30 · 박자 30 · 끝까지 속도 25 · 몸이 끌려다니지 않는가 15 |
| 케틀벨 저크 | 머리 위에서 팔이 다 펴지는가 35 · 박자 30 · 끝까지 속도 20 · 몸이 끌려다니지 않는가 15 |

- 기준 문장은 [힘의집 백과](https://himuzip.com/wiki/)의 글에서 가져왔습니다(예: 「일정한 템포를 유지한다」, 「방망이 궤적을 작게」, 「완전한 원을 자유롭게」, 「팔꿈치를 90도로 만들어 회전반경을 최대한 짧게」).
- 숫자 문턱(몇 %부터 감점인지)은 **시험 기준**입니다. 여러 사람의 영상으로 맞춘 값이 아니라서 앞으로 바뀝니다. 값은 `js/coach.js`에 있습니다.
- 몸의 관절만 봅니다. 방망이 자체(핸들 방향 · 그립)는 재지 못합니다.
- 못 잰 항목은 빼고 100점으로 맞춥니다. 배점의 절반을 못 재면 점수를 내지 않습니다.
- 점수는 동작이 기준에 가까운지만 말합니다. 건강이나 부상을 판단하지 않습니다.

## 리듬 게임 판정

반복이 세 번 넘게 잡히면 회차마다 판정이 뜹니다: **PERFECT · EXCELLENT · GREAT · GOOD · ALMOST · BAD**.

- 회차 점수(100점) = 그 회차가 **자기 박자**(고르게 나온 회차들의 가운데 값) · **자기 손 속도** · **자기 손 궤적**과 얼마나 같은가. 종목마다 비중이 다릅니다(메이스벨은 박자, 인디언클럽은 궤적을 더 크게).
- 판정: 95 이상 PERFECT · 88 EXCELLENT · 78 GREAT · 65 GOOD · 50 ALMOST · 그 아래 BAD. GOOD 이상이 이어지면 콤보가 올라갑니다. 박자보다 4% 넘게 빠르거나 느리면 FAST · SLOW가 붙습니다.
- 끝 화면: 등급(평균 93 이상 S · 85 A · 75 B · 60 C · 그 아래 D) · 점수 · 최대 콤보 · 판정별 개수.
- 1회차는 멈춰 있다 시작하는 한 번이라 판정하지 않습니다(READY).
- 음악이 없어서 「맞는 박자」는 그 사람 자신의 박자입니다. 문턱은 시험 값이라 앞으로 바뀝니다(`js/game.js`).

## 음악 스테이지 (STAGE 1~4)

첫 화면의 「음악에 맞춰 하기 · STAGE」에서 곡을 고르고, 휴대폰 카메라로 찍으면서 곡에 맞춰 합니다.

- 곡은 앱이 그 자리에서 합성합니다(녹음 파일 · 외부 음원 없음, `js/music.js`). 방망이 수련용 북 장단처럼 타악기만: 박마다 낮은 「둠」, 사이사이 손바닥 「탁」, 반복할 자리에 작은 종 「팅」.
- 느린 곡에서 한 박 = 스윙 한 번. 반복 한 번 = 두 박(인디언클럽 서클은 한 박).
- STAGE 1 WARM UP 45 BPM · 2 STEADY 50 · 3 DRIVE 55 · 4 STORM 60. 느릴수록 장단이 비고, 빠를수록 16분음표가 꽉 찹니다. 곡 길이는 약 27초.
- 판정: 반복마다 가장 가까운 「팅」 자리와의 어긋남(사람마다 다른 싱크 · 스피커 늦음은 자동으로 맞춤) + 손 속도 + 손 궤적. 「팅」 자리에 반복이 없으면 MISS.
- 평균 B(75점) 이상이면 STAGE CLEAR, 다음 스테이지가 열립니다(이 기기에만 저장).
- 결과 영상에 곡이 들어갑니다. 이미 찍은 영상도 「판정 박자」에서 스테이지를 골라 판정할 수 있습니다.
- 카메라 영상은 기기 밖으로 나가지 않습니다.

## 어떻게 만들었나

- 관절 찾기: Google MediaPipe Pose Landmarker(lite 모델). 라이브러리와 모델을 `mp/`에 함께 넣어, 바깥 서버에서 받지 않습니다.
- 반복 세기: 손 높이 · 손 좌우 · 한 손씩 · 몸 위아래 · 몸통 기울기 가운데 가장 규칙적으로 되풀이되는 움직임을 자기상관으로 찾고, 여러 신호가 같은 주기를 가리키면 그 주기를 믿습니다(`js/metrics.js`).
- 녹화: 브라우저의 MediaRecorder(mp4, 안 되는 브라우저는 webm). 소리는 넣지 않습니다.
- 빌드 과정 없이 정적 파일만 있습니다. 내 컴퓨터에서 돌려 보려면 이 폴더에서 `python3 -m http.server 8000`을 실행하고 http://localhost:8000 을 엽니다.
- 다른 사이트로 옮기기: 모든 경로가 상대 경로이고 라이브러리 · 모델도 `mp/`에 들어 있어, 폴더째 다른 사이트의 하위 주소(예: `/ai-motion/`)에 올리면 그대로 돕니다. 서버가 `.wasm`을 `application/wasm`으로, `.mjs`/`.js`를 JavaScript로 보내야 합니다. 페이지의 보안 정책(Content-Security-Policy)이 바깥 연결을 막으니, 분석 기록을 사이트로 보내려면 정책과 코드를 함께 고쳐야 합니다.

| 파일 | 하는 일 |
|---|---|
| `index.html` · `style.css` | 화면 |
| `js/app.js` | 흐름: 영상 고르기 → 구간 → 관절 찾기 → 녹화 → 저장 |
| `js/metrics.js` | 계산: 반복 · 템포 · 관절 각도(브라우저 · Node 둘 다에서 돌아감) |
| `js/physics.js` | 계산: 크기 맞추기 · 무게중심 · 땅을 누르는 힘 · 부위별 부하 · 회차별 표 · CSV |
| `js/coach.js` | 종목별 점검표: 점수 · 회차별 점수 · 다음엔 이렇게 |
| `js/game.js` | 리듬 게임 판정: 회차별 판정 · 콤보 · 점수 · 등급 |
| `js/music.js` | 스테이지 곡 합성(Web Audio) · 스테이지 박자 |
| `js/draw.js` | 그림: 뼈대 · 손 궤적 · 각도 호 · 무게중심 · 힘 화살표 · 숫자판 · 기록 카드 · 데이터 시트 |
| `js/i18n.js` | 한국어 · English · Español |
| `mp/` | MediaPipe 라이브러리 · wasm · 모델 |

## 참고 문헌

- de Leva P. (1996). Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters. *Journal of Biomechanics*, 29(9), 1223–1230.
- Drillis R., Contini R. (1966). *Body Segment Parameters.* Report 1166-03, New York University. (Winter D.A., *Biomechanics and Motor Control of Human Movement*, 4th ed., 2009, 4장에 실린 키 비율 그림)
- Lugaresi C. et al. (2019). MediaPipe: A Framework for Building Perception Pipelines. arXiv:1906.08172.

## 만든 곳

[@persianmeel](https://www.instagram.com/persianmeel/) · 힘의집 [@himuzip](https://www.instagram.com/himuzip/)

## 라이선스

이 저장소의 코드는 Apache License 2.0을 따릅니다(`LICENSE`). 함께 넣은 MediaPipe 라이브러리와 모델도 Apache License 2.0입니다(`NOTICE`).

---

## English

Music stages: pick STAGE 1–4 (45, 50, 55, 60 BPM; one swing per beat, one rep per two beats), film yourself with the phone camera while the app plays its own synthesized drum-only track, and every rep is judged against the “ting” on each bar (sync auto-calibrated), hand speed and hand path. Grade B or better clears the stage and unlocks the next. The result video carries the track.

Rhythm-game judging: every rep after the first is scored against your own beat, hand speed and hand path and shown as PERFECT, EXCELLENT, GREAT, GOOD, ALMOST or BAD, with a combo counter, a beat lane and an arcade-style result screen (grade, score, max combo). Thresholds in `js/game.js` are trial values.

Choosing an exercise (clubbell, Persian meel, macebell and Indian club swings, kettlebell snatch and jerk) adds a coaching card: a score out of 100, a checklist and one or two cues. The standards come from the Himuzip wiki; the numeric thresholds in `js/coach.js` are trial values and will change. Only body joints are tracked, not the tool. The score is not a health or injury assessment.

Pick a workout video and the AI finds your joints on your own phone, then makes:

- **an analysis video (1080×1920)** with reps, time per rep, the angle of the joint that moved most, your center of mass and ground force;
- **a result card and a data sheet** with both-side joint angles and L–R gaps, hand speed, center-of-mass sway, foot width, a ground-force graph, loads by body part and a per-rep table;
- **a CSV** with every value every 1/15 s.

- Your video never leaves your device. No server receives it, and the page is blocked from connecting anywhere else (Content-Security-Policy).
- The numbers are estimates from joint positions in the video. They are not a health or posture assessment.

**How to use:** open the link in Safari or Chrome (if it opened inside Instagram or KakaoTalk, tap “Open in browser”), choose a video, set a 2–30 s section, tap “Start analysis”, then save the video and the card. On a computer it took about twice the section length; a phone may take longer.

**Measured vs estimated:** joint angles, reps, hand speed and center-of-mass sway are measured from the video (lengths are scaled from your height: leg = 0.491 × height, Drillis & Contini; 170 cm is assumed if you leave it blank). Ground force and shoulder/hip loads are estimates: segment mass × acceleration summed over the body (de Leva 1996 adult male values), not force-plate data. One camera sees only the image plane, so front–back forces are missing; smoothing reads fast changes low (about −7% at 0.8 Hz, −21% at 1.5 Hz, −57% at 2.5 Hz for 30 fps video), so landings and sharp impacts are under-read. For tools with the weight at the end (mace, club, meel) only the tool's weight is added, not its swing. Shoulder and hip values are net forces (the hip value carries everything above the hip joints, pelvis included), not muscle, joint-compression or lower-back forces. Not a health, injury or posture assessment.

**For the best result:** whole body in frame, phone standing still, good light, 10–30 seconds, one person. For club and mace work, film from behind so the club and hands are hidden less, and set “Filmed from” to Behind: MediaPipe assumes the person faces the camera and often swaps left and right on a back view (in our 2026-12-15 test, every frame of one clip and about 20% of another); with Behind selected, frames whose hip (or shoulder) order is reversed get their left and right points swapped back.

**Pendulum path:** each rep's wrist path is drawn faintly on top of the last ones (last 8 reps in the video, all reps on the card). Steady reps stack into one bright line; uneven ones fan out. The tool head itself is not tracked.

**Run locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

**License:** Apache License 2.0 (`LICENSE`). MediaPipe library and model: Apache License 2.0 (`NOTICE`).
