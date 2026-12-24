# AI 모션 (AI Motion)

힘의집 [@himuzip](https://www.instagram.com/himuzip/)이 만드는 움직임 분석 웹앱입니다.

방망이를 돌리는 모습을 휴대폰으로 찍거나 찍어 둔 영상을 고르면, 움직임을 재서 그 영상 위에 보여 줍니다. 결과마다 **중심화 %**가 나옵니다. 중심화는 매번 같은 축 · 같은 길 · 같은 박자로 움직이는 정도입니다. 화면 모양은 하나이고, 재는 길이 둘입니다.

- **뒤에서, 휴대폰을 세워 두고 찍은 메이스벨 → 스윙 점수.** 영상 위에 관절선과 방망이 끝의 길을 그리고, 스윙마다 여덟 가지를 점검해 100점으로 매깁니다. 손에 걸리는 무게(체감 무게)와 관절 각도가 장면마다 바뀌고, 영상을 누르면 멈추면서 그 순간의 무게가 나옵니다. 멈춘 채 방망이 끝을 잡고 밀면 무게가 따라 바뀌고, 「돌려 보기」를 누르면 같은 순간을 옆 · 앞 · 위에서 봅니다.
- **그 밖의 도구 · 앞이나 옆에서 찍은 영상 · 손에 들고 찍은 영상 → 매번 같은가.** 가장 크게 움직이는 사람을 찾아 그 사람만 따라가며 관절선 · 지나간 길 · 속도 · 높이 · 관절 각도를 영상 위에 그립니다. 회마다 자기 움직임의 가운데 값에서 얼마나 벗어났는지를 보고, 관절은 기준과 견줍니다. 케틀벨 저크 · 스내치는 세계 정상급 선수의 경기를 이 앱으로 잰 값이 표준입니다(아래 「표준 선수」).

- 영상은 기기 밖으로 나가지 않습니다. 영상을 받아 가는 서버가 없고, 페이지가 다른 곳으로 연결하지 못하게 막아 두었습니다(Content-Security-Policy). 기록도 그 기기(localStorage)에만 남습니다.
- 숫자는 카메라 한 대의 영상에서 관절 자리를 찾아 어림한 값입니다. 건강이나 몸 상태를 판단하지 않습니다.

## 쓰는 법

1. 주소를 휴대폰 브라우저(사파리 · 크롬)로 엽니다. 인스타그램 · 카카오톡 안에서 열렸다면 위에 뜨는 「브라우저로 열기」를 누르세요.
2. 「지금 찍기」 → 도구 · 무게 · 키 · 찍는 방향을 고릅니다. 무게와 키는 점수에 들어가지 않습니다. 무게를 모르면 「모름」을 누르세요. 그러면 kg 대신 「방망이의 몇 배」로 보여 줍니다. 메이스벨은 무게를 체감 무게를 kg으로 보여 주는 데 쓰고, 키는 어느 도구든 길이와 속도를 cm · m/s로 보여 주는 데 씁니다.
3. 휴대폰을 세워 두고 온몸 · 발 · 밝기 · 거리 표시가 켜지는지 봅니다. 「10초 뒤 시작」을 누르고 자리로 가면 소리로 세어 주고, 메이스벨(뒤에서)은 15초, 나머지는 30초를 찍습니다.
4. 결과: 영상을 누르면 멈추고 그 순간의 숫자가 나옵니다. 아래 막대를 밀면 다른 순간으로 갑니다. 영상 바로 아래에 중심화 %가 ArcX 영상으로 차오르고, 이어서 「다음에 이것 하나」가 있고, 그 아래로 회마다의 점검 · 관절이 움직인 폭 · 재는 방법이 이어집니다. 뒤에서 찍은 메이스벨은 100점 점수 · 무게 곡선 · 돌려 보기 · 연속 사진이 더 나옵니다.
5. 「사진 · 영상 저장」에서 지금 보는 장면 · 분석 영상 · 숫자 표(CSV)를 받습니다. 뒤에서 찍은 메이스벨은 연속 사진과 15초쯤 되는 짧은 영상도 만듭니다. 「지난 기록」은 같은 도구 · 같은 방향끼리 이어서 보여 줍니다.
6. 「북소리에 맞춰 도전」: 지난 기록의 내 박자에서 시작해 한 단마다 5%씩 빨라지는 북소리(1~4단)에 맞춰 찍습니다.

이미 찍어 둔 영상은 「영상 고르기」로 불러옵니다. 90초까지는 앱이 움직임이 잘 보이는 곳을 스스로 찾고, 그보다 길면 구간을 고릅니다.

### 잘 나오게 찍는 법

- 머리 위 도구 자리부터 발끝까지 화면에 다 들어오게, 휴대폰은 움직이지 않게 세워 두고, 밝은 곳에서
- 손에 들고 찍은 영상이나 사람이 많은 곳에서 찍은 영상도 읽습니다. 다만 100점 점수는 세워 두고 찍은 뒷모습 메이스벨에서만 나옵니다.
- 메이스벨은 방망이가 지나가는 자리까지(좌우로 두 팔 너비쯤) 화면에 넣습니다. 세 번 넘게 이어서 스윙하면 됩니다. 휴대폰을 3m 넘게 떨어뜨려 허리 높이(1m쯤)에 세우면 돌려 보기가 덜 틀립니다.
- 같은 동작을 쉬지 않고 이어 가면 중심화 %가 나옵니다. 서너 회면 「어림」으로 90%까지만 차고, 8회(한 회가 2.5초 넘는 느린 동작은 6회, 4초 넘게 걸리는 저크 같은 종목은 5회)를 이어서 하면 어림이 아닌 값이 나옵니다. 좌우를 번갈아 하면 그 두 배가 필요합니다.

## 스윙 점수는 이렇게 나옵니다 (뒤에서, 휴대폰을 세워 두고 찍은 메이스벨)

1. **훑기**: 초당 5장을 보며 장면이 바뀌는 곳과 머리부터 무릎까지 보이는 곳을 찾고, 두 손의 높이가 어떻게 움직이는지 적어 둡니다. 두 손이 쉬지 않고 움직이는 토막만 남기고, 길면 가장 많이 움직인 30초를 고릅니다. 장면을 옮기는 데 오래 걸리는 기기나 영상이면 20초, 12초로 줄입니다(재는 방법은 그대로).
2. **따라가기**: 고른 토막을 1/30초마다 봅니다. 관절은 MediaPipe로 찾습니다. 방망이 끝은 배경과 다른 곳을 찾아 손에서 뻗은 길 가운데 가장 매끄럽게 이어지는 길을 고릅니다(테이프 없이, `js/track.js`).
3. **스윙 나누기**: 방망이 끝이 어깨 위에서 떨어져 가장 낮은 곳을 초속 1m보다 빠르게 지나고 다시 어깨 위로 올라와야 한 번으로 셉니다. 늘어뜨린 채 서 있기 · 내려놓기는 세지 않습니다. 쉬는 시간은 스윙에 넣지 않습니다. 앞뒤가 잘렸거나 끝까지 안 보인 스윙은 채점하지 않습니다.
4. **점수를 내지 않을 때**: 휴대폰이 움직인 영상이거나, 몸이 다 안 보이거나, 방망이 끝을 못 따라갔거나, 온전한 스윙이 세 번이 안 되거나, 앞에서 찍은 영상이면 100점 점수를 내지 않습니다. 대신 아래의 「매번 같은가」로 재고 까닭을 적습니다. 뒤에서 찍었는데 앞이라고 하면 「뒤에서 찍은 영상이 맞아요. 다시 읽기」를 누르면 됩니다.

| 점검(하나에 12.5점) | 그대로 | 절반 |
|---|---|---|
| 팔꿈치 높이: 방망이가 가장 낮을 때 어깨보다 위 | 5cm 이상 | -3cm 이상 |
| 손 내리기: 그때 손이 귀보다 아래 | 3cm 이상 | -4cm 이상 |
| 머리 시소: 머리와 방망이 끝이 반대로 움직인 정도(상관) | -0.85 이하 | -0.6 이하 |
| 골반 제자리: 좌우로 움직인 폭 | 15cm 이하 | 22cm 이하 |
| 폭 유지: 세트에서 가장 넓은 스윙 대비 | 90% 이상 | 80% 이상 |
| 고른 박자: 세트의 가운데 값과 차이 | 7% 이하 | 14% 이하 |
| 느려진 시간: 앞에서 초속 1m보다 느린 시간 | 0.35초 이하 | 0.5초 이하 |
| 속도 유지: 세트에서 가장 빠른 스윙 대비 | 90% 이상 | 80% 이상 |

- **느려진 시간**은 화면에서도 느리고, 앞뒤까지 되살린 길에서도 느릴 때만 셉니다. 방망이가 카메라 쪽으로 다가오거나 멀어지는 동안에는 화면에서만 멈춘 것처럼 보이기 때문입니다.
- **체감 무게** = 방망이 끝이 움직이는 빠르기의 변화로 계산한, 손이 버티는 힘을 무게로 바꾼 값입니다(|가속도 - 중력| ÷ 중력 × 방망이 무게). 무게가 모두 끝에 몰려 있다고 봅니다. 등 뒤를 지날 때는 화면에서 바로 계산하고, 몸 앞에서 자루가 앞뒤로 누울 때는 되살린 길로 계산한 값을 섞습니다. 덜 확실한 순간의 숫자는 흐리게, 곡선은 점선으로 보여 줍니다. 방망이 무게를 적지 않으면 「몇 배」로 보여 줍니다.
- **관절 각도**: 팔은 화면에 보이는 길이를 실제 팔 길이와 견주어 앞뒤 기울기를 계산합니다. 몸에 가려진 팔은 숫자를 내지 않습니다.
- **어림**: cm · m/s는 적은 키에 맞춘 값이라 10~15%, 체감 무게는 가장 무거울 때 20~25%, 팔 각도는 15°쯤 다를 수 있습니다. 센서와 비교한 적은 없습니다.
- **재지 못한 점검**은 빼고 나머지로 100점을 나눕니다. 폭 · 속도는 온전한 스윙이 둘 이상, 박자는 이어진 간격이 둘 이상일 때만 견줍니다.
- **기준은 임시입니다**(`himuzip-mace-2026.12`): 힘의집 코치를 뒤에서 찍은 영상 한 편의 스윙 열네 번에서 잡았습니다. 처음 하는 사람 · 다른 사람의 영상이 모이면 다시 맞춥니다(`js/grade.js`의 `LIMIT`).
- 흰 그림자는 그 영상의 관절 자리를 적은 키에 맞춘 것입니다(`js/shadow.js`, 숫자만 있고 영상은 없습니다).

### 돌려 보기는 이렇게 만듭니다

카메라 한 대는 앞뒤 거리를 재지 못합니다. 대신 이미 아는 사실로 앞뒤를 되살립니다(`js/solid.js`). 자루의 길이는 늘 같고, 멀리 있는 것은 작게 보이고, 등 뒤와 몸 앞을 이미 알고, 방망이는 순간 이동하지 않고, 몸을 뚫고 지나가지 않고, 머리 뒤로 넘긴 손은 머리보다 앞에 있을 수 없습니다. 장마다 앞뒤 후보 61개를 놓고 이 여섯을 가장 덜 어기며 부드럽게 이어지는 길을 고릅니다.

- 답을 아는 가짜 스윙으로 견주면 방망이 끝의 앞뒤가 가운데 6cm, 열 번 가운데 아홉 번은 15cm 안에서 틀립니다. 카메라가 2.5m로 가까우면 가운데 15cm로 나빠집니다. 실제 사람 영상을 센서와 견준 적은 없습니다.
- 그래서 앞뒤 거리를 숫자로 말하지 않습니다. 돌려 보는 화면에는 「앞뒤 거리는 추정값」이라고 적습니다.
- 앞뒤를 믿을 만하게 되살리지 못한 스윙은 돌려 볼 수 없습니다(예시 스윙 14번 가운데 13번을 돌려 볼 수 있습니다).
- 돌려 보는 화면에는 관절선 · 방망이 · 방망이 끝이 지나간 길만 그립니다. 사람 모양을 만들어 넣지 않습니다.

### 연속 사진과 분석 영상

- **연속 사진**: 스윙 한 번의 방망이를 영상에서 오려 한 장에 놓고, 자리마다 그 순간의 무게를 적습니다. 배경은 그 스윙 앞뒤 장면에서 방망이가 없는 자리를 모아 만듭니다. 새로 그린 것은 없습니다. 카메라가 움직여 오려 낼 수 없으면 만들지 않습니다.
- **분석 영상**: 가장 무거운 순간 → 관절선이 한 바퀴 → 이어지는 스윙 → 연속 사진. 맨 첫 장도 연속 사진이라 올렸을 때 대표 그림으로 보입니다. 세로 1080×1920, 초당 30장, 15초쯤입니다. 한 장씩 그려 담으므로 느린 휴대폰에서도 길이와 박자가 그대로입니다(`js/mp4.js`). 그 기능이 없는 브라우저에서는 화면을 녹화합니다.

## 매번 같은가: 이렇게 잽니다 (그 밖의 도구 · 앞과 옆 · 손에 들고 찍은 영상)

1. **누가 움직이나**: 초당 5장을 보며(45초가 넘는 영상은 30초 안팎으로 나눠 가운데부터) 배경이 옮겨 간 만큼을 되돌리고, 그래도 달라진 자리를 쌓아 움직임 지도를 만듭니다. 가장 밝은 자리가 휘두르는 사람입니다. 사람이 많아도, 멀리 있어도 그 자리만 크게 잘라 다시 찾습니다(`js/follow.js`). 잠깐씩만 보인 사람은 재지 않습니다. 엉뚱한 사람을 재는 것보다 낫기 때문입니다.
2. **흔들림 되돌리기**: 손에 들고 찍은 영상은 배경의 점들을 장마다 맞춰 카메라가 움직인 만큼을 되돌립니다(`js/steady.js`). 결과 화면의 영상도 그 자리에 멈춰 있는 것처럼 보입니다.
3. **그 사람만 따라가기**: 고른 토막(방망이 끝까지 따라가면 24 · 17 · 12초 가운데 하나, 나머지는 30 · 21 · 14초 가운데 하나. 이 기기가 읽는 빠르기를 재어 고르고 다음에도 그 길이를 씁니다)을 1/30초마다 보며 관절을 찾습니다. 추정기가 한 사람만 물고 가게 하고, 앞을 지나가는 사람에게 옮겨붙지 않게 자리 · 크기 · 옷 색을 함께 봅니다. 메이스벨은 방망이 끝도 따라갑니다.
4. **회 나누기**: 온몸의 움직임이 스스로와 얼마나 닮았는지를 보고 되풀이를 찾습니다(`js/beat.js`). 좌우를 번갈아 하는 동작은 한 번 한 번을 따로 세고, 견줄 때는 같은 쪽끼리 견줍니다(`js/move.js`). 회마다 같은 길 · 머리 · 골반 · 몸통 · 높이 · 폭 · 박자 · 속도 여덟 가지를 그 영상의 가운데 값과 견줍니다. 정답은 없습니다.
5. **손에 걸리는 무게**: 방망이 끝이 또렷이 보이는 메이스벨은 끝의 움직임으로, 클럽벨 · 인디언클럽 · 케틀벨 스내치는 팔이 펴져 매달린 순간에만 아래팔의 연장선으로 계산합니다(아래 「체감 무게」). 그럴 수 없는 영상에서는 도구의 모양으로 계산한 값을 「계산값」이라고 적어 보여 줍니다.

- 사람을 못 찾으면 그때만 결과가 없습니다. 사람이 3초 넘게 보이면 되풀이가 없어도 관절선 · 속도 · 각도가 나옵니다.
- 손이 몸에 가려지는 때가 많은 영상(두 손 도구를 뒤에서 찍은 것)은 길 · 폭 · 속도를 더 너그럽게 보고, 까닭을 적습니다.
- 카메라 쪽으로 오가는 움직임은 화면에 다 보이지 않아 실제보다 작게 나옵니다.

### 뜻 · 기준 · 훈련 (`js/learn.js`)

숫자마다 세 가지를 붙입니다: 무슨 뜻인가, 기준은 얼마인가, 그래서 무엇을 하면 되는가.

**체감 무게** (`js/load.js`)

- 움직이는 도구는 가만히 들고 있을 때보다 무겁게 걸립니다(관성 과부하). 도는 물건을 붙잡는 힘은 무게 × 빠르기² ÷ 반지름이라, 같은 빠르기라면 원이 클수록 가벼워집니다.
- 도구 끝을 따라가지 못하는 종목은 팔이 펴져 매달린 순간에만 잽니다. 그때는 도구가 아래팔의 연장선에 놓이므로, 그 위의 무게중심이 얼마나 빠르게 · 얼마나 작은 원으로 돌았는지로 계산합니다. 도구 무게 · 도구 길이 · 팔 길이를 고치면 다시 셉니다(`js/tools.js`에 처음 값).
- 클럽벨 영상 한 편에서 도구 끝을 직접 따라간 값과 여덟 번 견주었습니다. 일곱 번이 13% 안, 한 번이 23% 차이였습니다. 팔이 접히는 등 뒤에서는 재지 않습니다. 센서와 견준 적은 없습니다.
- 「지금, 보통」은 회마다 가장 무거웠던 값의 가운데이고, 「여기까지」는 **내 회 가운데 가장 가벼웠던 값**입니다. 남의 값이나 바람이 아니라 방금 스스로 해낸 값입니다. 두 회의 원 크기 · 빠르기 · 손으로 더 당긴 몫을 견주어 차이의 까닭을 적습니다.
- 「손을 한자리에 두면」은 맨 위에서 떨어뜨린 도구가 맨 아래를 지날 때의 계산값입니다. 영상에서 잰 값이 아닙니다.

**관절**

- 종목마다 셋을 골라 그 순간의 장면 위에 선과 각도를 그리고, 뜻 · 기준 · 훈련을 적습니다. 기준은 힘의집 시연을 이 앱으로 잰 값(2026-12, 종목마다 영상 한두 편)이고, 카메라 한 대의 오차를 생각해 10°까지는 같은 것으로 봅니다. 케틀벨 저크 · 스내치는 세계 정상급 선수의 경기 영상이 표준입니다(아래 「표준 선수」). 프레스는 「팔을 다 펴고 멈춘 것을 한 번으로 센다」는 대회 규칙이 기준입니다.
- 기준이 없는 종목(상 · 스톤 · 카바데 · 쉐나 · 맨손)은 없다고 적고 뜻만 보여 줍니다.
- 관절 아홉 곳의 막대에 그은 세로 선은 건강한 성인(20~44세)이 평균으로 움직일 수 있는 끝입니다.

**훈련**은 힘의집 강의(케틀벨 · 메이스벨 · 페르시안밀 · 인디언클럽 · 클럽벨 · 스톤 · 쉐나)에서 가져왔습니다. 강의에 없는 넷(맨 위에서 하나 세기 · 위팔을 귀 옆에 · 12cm 표시 · 무릎으로 길게 받기)은 이 앱이 재는 항목에 맞춰 썼습니다. 상 · 카바데는 아직 훈련이 없어 북소리에 맞추기만 권합니다. 몇 번 하라고 정해 주지 않고, 다시 찍어 무엇이 달라지는지 보게 합니다.

**근거**

- 건강한 성인의 관절 범위: [미국 질병통제예방센터(CDC)](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html)
- 케틀벨 스내치의 힘과 고정 자세: [Ross 외, PeerJ 2017, 5:e3111](https://doi.org/10.7717/peerj.3111), 남자 동호인 12명 · 24kg · 6분
- 엘리트 선수의 되풀이: [Ross 외, Int J Sports Sci Coaching 2015](https://doi.org/10.1260/1747-9541.10.2-3.439), 네 명
- 원을 도는 물체의 힘: [OpenStax University Physics 1권 6.3](https://openstax.org/books/university-physics-volume-1/pages/6-3-centripetal-force)

### 종목

고대중심운동(케틀벨 저크 · 케틀벨 프레스 · 상 · 스톤리프팅), 고대진자운동(메이스벨 · 케틀벨 스내치 · 페르시안밀 · 인디언클럽 · 클럽벨 · 카바데), 고대리듬운동(쉐나), 도구 없이. 케틀벨 프레스 · 상 · 스톤리프팅 · 카바데 · 쉐나는 여덟 번 넘게 이어 한 영상으로 확인하지 못해 아직 시험 중입니다. 앱의 고르는 화면에도 그렇게 적습니다.

### 중심화 %

| 무엇 | 어떻게 재나 | 비중 |
|---|---|---|
| **궤적** | 회차마다 팔이 지나간 길을 32점으로 다시 뽑아, 가운데 길(회차들의 가운데 값)에서 벗어난 거리를 길의 크기로 나눔 | 0.45 |
| **리듬** | 회차 시작 시각이 고른 간격에서 벗어난 정도(60%) + 한 회 안에서 빨라지고 느려지는 흐름이 매번 같은가(40%) | 0.35 |
| **축** | 골반 가운데 · 어깨 가운데가 지나간 길이 회차마다 같은가(몸통 길이 = 1). 무거운 도구는 몸이 같이 흔들리기 마련이라, 흔들림의 크기가 아니라 「매번 같은가」를 봄 | 0.20 |

- 세 값을 0~1로 바꿔 가중 기하평균을 내고 5 단위로 끊습니다. 하나라도 못 재면 %를 내지 않습니다. 가장 높은 값은 99%입니다.
- **어림**: 회수가 모자라면 회끼리 둘씩 견준 값으로 어림합니다(적은 회수로는 실제보다 좋게 나오기 쉬워서). 어림은 90%까지만 차고 「어림」이라고 적습니다. 긴 영상을 네 스윙씩 잘라 견주면 대개 10점 안쪽이지만, 뒤로 갈수록 흐트러지는 사람은 15점쯤 높게 나올 수 있습니다.
- **1회** = 같은 자리로 돌아오기까지 한 바퀴. 좌우를 번갈아 하면 좌우 한 번씩이 1회입니다(같은 쪽끼리 견주기 위해서).
- 팔의 길은 손목을 따라가고, 뒤에서 찍어 손목이 몸에 가려지면 팔꿈치를 따라갑니다. 방망이 끝을 따라간 메이스벨도 중심화 %는 팔의 길로 잽니다. 어느 점으로 쟀는지 결과에 적습니다.
- 케틀벨을 머리 위로 드는 종목(저크 · 프레스 · 스내치)은 대회에서 세듯이 셉니다: 몸이 서 있고 손이 머리 위에 놓인 때가 맨 위이고, 맨 위 한 번이 한 회입니다(`js/lift.js`). 한 회를 올리기 · 맨 위 · 내리기 · 아래 네 토막으로 나눠 같은 토막끼리 견주므로, 쉬는 시간이 회마다 달라도 길이 벌어진 것으로 잡히지 않습니다. 스내치는 도구를 쥔 손만 봅니다. 저크는 한 회가 4초를 넘어 5회부터 %를 냅니다.
- 방망이 끝을 따라간 메이스벨은 그 스윙으로 회를 나눕니다. 나머지는 되풀이가 가장 또렷한 점에서 회차 경계를 잡습니다. 원을 그리는 동작은 돈 각도를 쌓아서, 오가는 동작은 2~3회 안쪽의 높낮이를 기준으로 셉니다. 간격이 두 배쯤 벌어진 곳은 놓친 회차로 보고 자리를 채우되, 그 회차는 점수에 넣지 않습니다.
- 지난 기록과는 같은 도구 · 방향 · 잰 관절 · 기준끼리만 견주고, 10점 안쪽 차이는 「비슷함」으로 적습니다.

### 표준 선수: 케틀벨 저크 · 스내치 (`athlete-2026.12`)

이 두 종목의 기준은 세계 정상급 선수 두 명의 경기와 훈련 영상입니다. 영상을 이 앱에 그대로 넣어 같은 계산으로 쟀습니다. 카메라 한 대가 만드는 치우침(곧게 편 팔이 170° 안팎으로 읽히는 것 등)이 선수와 나에게 똑같이 걸리므로, 나란히 놓고 볼 수 있습니다. 선수의 이름과 영상은 싣지 않습니다.

| 잰 영상 | 센 회 | 1분에 | 회마다 시간 차이 | 맨 위 팔꿈치 | 맨 위에서 멈춤 | 팔이 수직에서 | 퍼스트딥 · 세컨딥 | 중심화 |
|---|---|---|---|---|---|---|---|---|
| 스내치 24kg, 2013년 러시아 선수권, 초반 | 12 | 17.8 | 1.3% | 165° | 1.2초 | 5° | – | 99% |
| 〃 중반 | 12 | 17.8 | 1.4% | 162° | 1.2초 | 4° | – | 99% |
| 〃 후반 | 13 | 18.3 | 1.3% | 166° | 1.0초 | 1° | – | 99% |
| 스내치, 다른 경기, 정면 | 13 | 19.4 | 1.6% | 169° | 1.1초 | 1° | – | 99% |
| 스내치 28kg, 초반 | 17 | 25.4 | 2.5% | 174° | 0.4초 | 6° | – | 99% |
| 〃 마지막 구간 | 15 | 23.4 | 6.5% | 179° | 0.1초 | 7° | – | 90% |
| 스내치 32kg | 14 | 21.7 | 2.5% | 158° | 0.7초 | 3° | – | 99% |
| 스내치, 정면 훈련 영상 | 13 | 18.8 | 5.4% | 177° | 0.4초 | 6° | – | 95% |
| 저크 32kg 두 개, 2013년 세계 선수권, 초반 | 10 | 13.5 | 2.9% | 비스듬함 | 0.8초 | 비스듬함 | 11 · 11cm | 99% |
| 〃 중반 | 9 | 11.9 | 4.9% | 비스듬함 | 0.7초 | 비스듬함 | 12 · 10cm | 99% |
| 〃 마지막 45초 | 12 | 17.1 | 7.6% | 비스듬함 | 0.6초 | 비스듬함 | 12 · 12cm | 95% |
| 저크, 정면 훈련 영상 하나 | 10 | 12.3 | 5.6% | 173 · 170° | 0.8초 | 3° | 12 · 12cm | 99% |
| 저크, 정면 훈련 영상 둘 | 9 | 12.6 | 5.3% | 172 · 168° | 0.9초 | 3° | 12 · 10cm | 99% |
| 저크 32kg 두 개, 2025년 | 5 | 8.9 | 1.5% | 161 · 178° | 1.0초 | 2° | 14 · 12cm | 어림 90% |

- **여기서 잡은 표준.** 스내치: 팔꿈치 160° 이상, 멈춤 0.4초 이상, 팔이 수직에서 7° 이하, 회마다 시간 차이 3% 이하, 1분에 18~25회. 저크: 팔꿈치 165° 이상, 멈춤 0.6초 이상, 퍼스트딥 10~14cm, 세컨딥 7~12cm, 팔이 수직에서 7° 이하, 회마다 시간 차이 6% 이하, 1분에 12~17회. 1분에 든 수는 보여 주기만 하고 판정하지 않습니다.
- **키.** 선수의 키는 스내치 24kg 165cm, 나머지 175cm로 놓고 쟀습니다. 앉은 깊이는 키에 견준 비율(퍼스트딥은 키의 약 6~8%, 세컨딥은 약 4~7%)로 재서, 쓰는 사람의 키로 바꿔 보여 줍니다.
- **세는 법의 확인.** 영상 제목이나 점수판에 적힌 횟수와 견줬습니다. 24kg 스내치는 10분에 179회(1분에 17.9회)이고 앱은 17.8~18.3회, 32kg 스내치는 10분에 212회(21.2회)이고 앱은 21.7회, 28kg 스내치는 10분에 230회(23회)이고 앱은 초반 25.4회 · 마지막 23.4회, 저크는 9분 20초에 122회(13.1회)이고 앱은 초반 13.5회 · 중반 11.9회 · 마지막 45초 17.1회로 셌습니다.
- **같은 것으로 보는 폭.** 각도 5°(수직에서 벗어난 각은 2°), 멈춤 0.05초, 깊이 1cm, 시간 차이 1%까지는 표준 안으로 봅니다.
- **비스듬히 찍힌 영상**에서는 머리 위로 편 팔이 굽어 보입니다. 그래서 골반 폭이 몸통 길이의 4분의 1보다 좁게 보이면 팔꿈치와 수직에서 벗어난 각은 판정하지 않습니다.
- **맨 위가 화면 밖이면** 빈손을 재게 되므로 %도 표준도 내지 않고, 뒤로 물러나 다시 찍으라고 말합니다. **옆에서 찍으면** 두 팔이 서로 가려 맨 위를 재지 못합니다(선수를 옆에서 찍은 짧은 영상도 멈춤이 0초로 읽혔습니다). 그래서 옆모습은 표준과 견주지 않고, 앞에서 찍으라고 말합니다.
- **중심화 100%**는 선수가 경기 초반과 중반에 보인 만큼 매번 같다는 뜻입니다. 선수의 관절에 회마다 다른 어긋남을 일부러 섞어 보면, 손 5cm · 시간 3%에서 80~85%, 손 12cm · 시간 10%에서 55~65%, 손 18cm · 시간 15%에서 40%쯤으로 내려갑니다.
- 선수가 둘뿐이라 이 값은 정답이 아니라 견줄 자리입니다. 체격이 다르면 모양도 달라질 수 있습니다.

### 나머지 종목의 기준은 임시입니다 (`himuzip-2026.12a`)

- 「100%가 되는 값 · 0%가 되는 값」(`js/center.js`의 `REF`)은 힘의집 코치를 뒤에서 찍은 영상 다섯 개(메이스벨 · 페르시안밀 · 인디언클럽, 2026-12)에 맞춰 잡은 값입니다. 그 영상들은 지금 70~90% 사이로 나옵니다. 처음 하는 사람의 영상이나 기준 시연 영상이 모이면 다시 맞추고 기준 이름을 바꿉니다.
- 자세 모델이 바뀌면 값이 달라지므로 기준도 다시 맞춥니다. 기록에는 기준 이름과 엔진 판을 함께 남깁니다.

### 기준을 넓히는 길

저크와 스내치처럼 다른 도구도 세계 정상급 선수의 영상을 같은 계산으로 재서 기준으로 삼을 수 있게, 기준은 한곳에 모아 두었습니다: 관절은 `js/learn.js`의 `AIM` · `ATHLETE`, 중심화는 `js/center.js`의 `REF`, 스윙 점수는 `js/grade.js`의 `LIMIT`, 흰 그림자는 `js/shadow.js`. 바꿀 때마다 기준 이름을 새로 붙입니다(기록은 같은 기준끼리만 견줍니다). 선수의 영상은 휴대폰을 세워 두고 온몸이 보이게 찍은 것이어야 하고, 이름과 영상을 화면에 쓰려면 본인의 허락이 있어야 합니다.

### 같은 영상이면 같은 결과

- 분석할 때마다 자세 추정기를 새로 만들고, 영상을 틀어 놓고 따라가지 않고 정해진 자리마다 그 장면으로 옮겨서 찾습니다(`js/extract.js`).
- 아이폰 · 안드로이드에서 두 번 돌려 견준 적은 아직 없습니다.
- 장면 옮기기가 너무 느린 기기에서는 재는 토막을 줄입니다. 그래도 느리면 짧은 영상으로 다시 해 달라고 말합니다.

### 못 재는 것

- 카메라 한 대 · 화면 안(좌우 · 위아래)만 봅니다. 앞뒤 방향의 움직임은 빠집니다.
- 관절이나 허리에 걸리는 힘, 근육이 내는 힘은 재지 않습니다. 체감 무게는 손이 버티는 힘을 어림한 값입니다.
- 메이스벨이 아닌 도구의 끝은 아직 따라가지 못합니다. 손이 지나간 길을 잽니다. 클럽벨 · 인디언클럽 · 케틀벨 스내치의 체감 무게는 팔이 펴진 순간에만 나옵니다.
- 손목만 돌리는 작은 동작(인디언클럽 손목 서클 등)은 팔이 거의 움직이지 않아 아직 잴 수 없습니다.
- ArcX 그림 속의 글자(MEDITATIVE CAPACITY · STRENGTH PERFORMANCE)는 그 작품의 일부입니다. 이 앱이 재는 것은 중심화뿐입니다.

## 북소리

- 곡은 앱이 그 자리에서 합성합니다(녹음 파일 · 외부 음원 없음, `js/music.js`). 타악기만: 낮은 「둠」, 손바닥 「탁」, 한 회의 첫 자리에 작은 종 「팅」.
- 「둠」 두 번이 한 회입니다. 1단은 지난 기록의 내 박자 그대로, 2 · 3 · 4단은 5% · 10% · 15% 빠르게.
- 북소리에 맞춰 찍으면 리듬은 북을 기준으로 봅니다. 사람마다 박을 느끼는 자리와 스피커의 늦음이 달라, 늘 같은 만큼 어긋난 것은 빼고 같은 간격으로 오는지를 봅니다.
- 중심화 70% 이상이고 내 박자가 북소리에서 4% 넘게 벗어나지 않으면 다음 단이 열립니다(그 기기에만 저장).

## 어떻게 만들었나

- 관절 찾기: Google MediaPipe Pose Landmarker(full 모델, 못 읽으면 lite). 라이브러리와 모델을 `mp/`에 함께 넣어 바깥 서버에서 받지 않습니다.
- 빌드 과정 없이 정적 파일만 있습니다. 내 컴퓨터에서 돌려 보려면 이 폴더에서 `python3 -m http.server 8000`을 실행하고 http://localhost:8000 을 엽니다.
- 다른 사이트로 옮기기: 모든 경로가 상대 경로라 폴더째 하위 주소(예: `/ai-motion/`)에 올리면 그대로 돕니다. 서버가 `.wasm`을 `application/wasm`으로 보내야 합니다. 페이지의 보안 정책이 바깥 연결을 막으니, 기록을 사이트로 보내려면 정책과 코드를 함께 고쳐야 합니다.
- 다른 앱 안에 끼워 넣기: 같은 주소(origin) 안에서 `index.html#embed=1&lang=ko&ex=mace&view=back&kg=8&cm=175`로 엽니다. 창틀(iframe)이면 결과가 나올 때마다 숫자만 `postMessage`로 알리고(`js/embed.js`), 한 화면으로 열면 `&back=/돌아갈/길/`로 「닫기」가 생깁니다. 영상 · 그림은 보내지 않습니다.
- 알리는 결과에는 중심화 % · 축 · 길 · 박자 · 체감 무게(`felt`)와 함께 관절 항목(`marks`)이 들어 있습니다. 항목 하나는 `{ q 무엇, side 쪽, v 잰 값, unit 단위, lo · hi 기준, s 판정(2 안 · 1 가까이 · 0 밖 · null 판정 안 함) }`입니다.
- 새 판을 낼 때는 파일을 부르는 자리의 판 번호(`?v=` 뒤의 숫자)를 모두 같은 새 번호로 바꿉니다. 하나라도 다르면 옛 파일과 섞여 화면이 안 열릴 수 있습니다.
- 첫 화면과 결과의 중심화 그림은 한얼의 ArcX 원본 영상입니다(`demo/arcx.mp4`). 다시 그리거나 고치지 않고, 원본의 배경만 화면 색에 맞췄습니다. 원본은 20%에서 시작해 99%까지 차서, 큰 숫자는 0%부터 셉니다. 이 그림을 쓰는 곳에는 「ArcX · Created by 한얼」을 함께 적습니다. 이 영상은 Apache License 2.0에 들어가지 않습니다(`NOTICE`).
- 링크를 보낼 때 뜨는 그림(`demo/og.jpg`)은 온 주소로 적혀 있습니다. 다른 곳에 올리면 `index.html`의 `og:url` · `og:image`를 그 주소로 바꿉니다.

| 파일 | 하는 일 |
|---|---|
| `index.html` · `style.css` | 화면 |
| `js/app.js` | 흐름: 고르기 → 찍기(또는 영상 고르기) → 읽기 → 결과 → 저장 · 기록 · 북소리 |
| `js/follow.js` · `js/steady.js` | 모든 도구: 움직이는 사람 찾기 · 흔들림 되돌리기 · 그 사람만 따라가기 |
| `js/arcx.js` | 중심화 %만큼 차오르는 ArcX 영상(첫 화면 · 결과 카드) |
| `js/beat.js` · `js/move.js` · `js/center.js` | 모든 도구: 회 나누기 · 여덟 가지를 가운데 값과 견주기 · 축 · 궤적 · 리듬 · 중심화 % |
| `js/lift.js` | 케틀벨 저크 · 프레스 · 스내치: 맨 위에 놓인 때로 회 세기 · 퍼스트딥 · 세컨딥 · 멈춤 |
| `js/tools.js` · `js/load.js` | 종목표(무게 · 길이 · 권하는 방향) · 도구 끝을 못 따라가는 종목의 체감 무게 |
| `js/learn.js` · `js/learnwords.js` | 뜻 · 기준 · 훈련: 관절의 그림과 카드, 표준 선수와 나란히 놓는 표 |
| `js/free.js` · `js/freeview.js` · `js/freewords.js` | 모든 도구: 영상 위 그림과 숫자판 · 리포트 · 글(한국어 · English · Español) |
| `js/read.js` · `js/track.js` | 코치: 훑기 → 잴 곳 고르기 → 관절과 방망이 끝을 장마다 찾기 |
| `js/swing.js` · `js/grade.js` | 코치: 스윙 나누기 · 속도 · 체감 무게 · 관절 각도 · 여덟 가지 점수 |
| `js/solid.js` | 코치: 앞뒤 자리 되살리기 · 몸 앞쪽의 무게 |
| `js/coach.js` · `js/badges.js` · `js/shadow.js` | 코치: 화면 그림 · 번호표 자리 · 흰 그림자 |
| `js/orbit.js` | 코치: 관절선과 방망이를 돌려 보기 |
| `js/player.js` · `js/coachview.js` · `js/dom.js` · `js/pack.js` | 재생과 멈춤 · 단추와 리포트 · 화면 조각 · 숫자 표와 예시 데이터 |
| `js/fixpic.js` | 코치: 「다음 세트에는 이것 하나」의 그림(고칠 스윙과 목표를 영상 위에) |
| `js/strobe.js` · `js/reel.js` · `js/mp4.js` | 코치: 연속 사진 · 15초 영상의 짜임과 소리 · 영상 파일로 담기 |
| `js/hero.js` · `js/watch.js` | 첫 화면의 방망이 · 기다리는 화면 |
| `js/words.js` | 코치 화면의 글(한국어 · English · Español) |
| `js/extract.js` | 영상에서 관절 찾기(같은 영상이면 같은 결과) |
| `js/metrics.js` | 다듬기: 빈 장 메우기 · 왼쪽/오른쪽 바로잡기(뒤에서 찍었을 때) · 몸통 길이 |
| `js/draw.js` | 그림: 지난 기록 |
| `js/music.js` | 북소리 합성(Web Audio) |
| `js/i18n.js` | 한국어 · English · Español |
| `js/embed.js` | 다른 앱 안에 끼워 넣을 때의 문(`#embed=1`) |
| `demo/arcx.mp4` · `demo/arcx.webp` | ArcX · Created by 한얼(원본 영상과 99% 장면) |
| `demo/mace.json` · `demo/hero.webp` · `demo/og.jpg` | 예시 결과(힘의집 코치의 실제 스윙을 같은 계산으로 잰 값, 영상은 없음) · 메이스벨 무게 그림 · 링크 미리보기 그림 |
| `mp/` · `fonts/` | MediaPipe 라이브러리 · 모델, 글꼴(Barlow Condensed, 화면에 쓰는 글자만 뽑은 Pretendard) |

## 만든 곳

힘의집 [@himuzip](https://www.instagram.com/himuzip/) · 중심화 %의 그림은 한얼의 ArcX입니다(ArcX · Created by 한얼).

## 라이선스

이 저장소의 코드는 Apache License 2.0을 따릅니다(`LICENSE`). ArcX 영상과 그림(`demo/arcx.*`)은 한얼의 작품이라 여기에 들어가지 않습니다. 함께 넣은 MediaPipe 라이브러리와 모델은 Apache License 2.0, 글꼴 Barlow Condensed와 Pretendard는 SIL Open Font License 1.1입니다(`NOTICE`, `fonts/OFL.txt`).

---

## English

Film club, mace or meel swings, or choose a video you already have. The result is drawn on your own video, and every result shows a **centering %**: how alike your reps are in axis, path and rhythm. There are two ways of measuring.

- **Mace filmed from behind with the phone standing still → a score for every swing.** Joint lines and the path of the mace head are drawn over your video, and every swing is checked on eight points for a score out of 100. The felt weight in your hands and the joint angles change frame by frame; tap the video to stop it and see the weight at that moment. While it is stopped you can grab the mace and move it, or turn the same moment around and look from the side, the front or above.
- **Other tools, front or side views, hand-held videos → is every rep the same?** The app finds the person who moves the most, follows only that person, and draws joints, path, speed, height and joint angles on the video. You see how far each rep strays from the middle of your own movement, and how your joints compare with a mark. For the kettlebell jerk and snatch the mark is a standard measured from world-class athletes. 

Everything runs on your own device; the video is never uploaded (no server, and the page's Content-Security-Policy blocks outside connections). History stays in the browser's local storage.

### Swing score (mace from behind, phone standing still)

- The app scans up to 90 s, keeps the parts where the body is visible from head to knees and both hands keep moving, picks up to about 30 s with the most movement, and reads it at 30 frames per second. The mace head is followed without tape (background difference plus the smoothest path from the hands). On slow phones or slow-to-seek files it reads 20 or 12 s instead.
- If the phone was moving, the body or the mace head cannot be followed, fewer than three full swings are visible, or the video was filmed from the front, there is no score out of 100. The video is measured the second way instead and the screen says why. If the app takes a rear view for a front view, tap “It was filmed from behind” and it reads the video again.
- Eight checks, 12.5 points each: elbow height, hand drop, head against the mace, hips in place, and evenness of arc, tempo, slowed time in front and speed within the set (`LIMIT` in `js/grade.js`). Swings cut off at either end are not scored. A check that could not be measured is left out and the rest share the 100 points.
- Felt weight = |acceleration - gravity| / gravity × mace weight, as if all the weight were at the end. Behind the back it is worked out straight from the picture; in front, where the handle points toward or away from the camera, a value from the rebuilt path is mixed in. Less certain moments are dimmed. Without a mace weight it is shown as a multiple.
- Estimates: cm and m/s can be off by 10–15%, the felt weight by 20–25% at the heaviest moment, arm angles by about 15°. None of it has been compared with a sensor.
- The limits (`himuzip-mace-2026.12`) are starting values from fourteen swings by a Himuzip coach in one video.
- **Turning view:** one camera cannot measure depth, so it is rebuilt from what is already known: the handle never changes length, far things look smaller, the mace does not jump or pass through the body, and a hand behind the head cannot be in front of it. On made-up swings with known answers the mace head is off by 6 cm front to back in the middle case and within 15 cm nine times out of ten; with the camera only 2.5 m away the middle case is 15 cm. It has not been compared with a sensor on real people, so the app never states depth as a number and marks it as estimated.
- **One-swing photo and film:** the maces in the photo are cut from your own video, nothing is generated. If the camera moved, the same picture is drawn from the rebuilt body and says so. The film (1080×1920, 30 fps, about 15 s) is drawn frame by frame, so slow phones keep the right length.

### Is every rep the same? (all other videos)

- **Who moves:** at 5 frames per second (videos over 45 s are searched in parts of about 30 s, from the middle) the camera's own movement is taken out and whatever still changes is added up into a map. The brightest spot is the person swinging, even far away or in a crowd (`js/follow.js`).
- **Hand-held videos:** background points are matched frame by frame and the shake is undone (`js/steady.js`), on the result screen too.
- **Following:** the chosen stretch (12–24 s when the mace head is followed, up to 30 s otherwise) is read at up to 30 frames per second. Place, size and clothing color keep the tracker from jumping to someone who walks past.
- **Reps:** found by how much the whole body's movement resembles itself (`js/beat.js`); alternating swings are counted one by one and compared with swings on the same side (`js/move.js`). Each is compared with the middle value of the same video on eight points: path, head, hips, trunk, height, width, tempo and speed.
- **Felt weight:** for a mace whose head is clearly visible it comes from the head's movement. For clubbells, Indian clubs and kettlebell snatches it is read only while the arm hangs long, when the tool lies in line with the forearm. Otherwise a value worked out from the shape of the tool is shown and labeled "calculated".
- If no person is found there is no result. If someone is visible for more than 3 seconds you get joints, speed and angles even without repeats.

### Meaning, mark, drill (`js/learn.js`)

Every number comes with what it means, the mark to compare it with, and what to do next.

- **Felt weight** (`js/load.js`): the force that holds a turning object is mass × speed² ÷ radius, so at the same speed a bigger circle means less weight in the hand. "Now, usually" is the middle of the heaviest moments of your reps; "down to here" is **your own lightest rep**, not someone else's number. The circle size, speed and extra pull of the two reps are compared to say why they differ. Tool weight, tool length and arm length can be changed on the screen. In one clubbell video the method was compared eight times with the tracked end of the club: seven within 13%, one 23% off. It has not been compared with a sensor.
- **Joints:** three per exercise, drawn on your own video. The marks were measured with this app on one or two Himuzip demonstrations per tool (December 2026); up to 10° counts as the same. For the kettlebell jerk and snatch the mark is a standard measured from world-class athletes (below); for the press it is the competition rule: arm straight and still overhead. Exercises without a mark say so.
- **Drills** come from Himuzip lessons (kettlebell, macebell, Persian meel, Indian club, clubbell, stone, shena). Four were written to match what the app measures: counting one at the top, upper arm by the ear, the 12 cm marks, and catching with the knees. **Sources:** [CDC joint range of motion](https://archive.cdc.gov/www_cdc_gov/ncbddd/jointrom/index.html), [Ross et al. 2017](https://doi.org/10.7717/peerj.3111), [Ross et al. 2015](https://doi.org/10.1260/1747-9541.10.2-3.439), [OpenStax University Physics 6.3](https://openstax.org/books/university-physics-volume-1/pages/6-3-centripetal-force).
- **Exercises:** centering (kettlebell jerk and press, sang, stone lifting), pendulum (macebell, kettlebell snatch, Persian meel, Indian club, clubbell, kabbadeh), rhythm (shena), or no tool. The kettlebell press, sang, stone, kabbadeh and shena are still being tested, and the app says so.

### The standard for the kettlebell jerk and snatch (`athlete-2026.12`)

For these two exercises the reference is competition and training footage of two world-class athletes, measured with this same app and the same math, so whatever a single camera distorts (a straight arm reads as about 170°) applies to the athlete and to you alike. Their names and videos are not included.

- **Measured:** the 24 kg snatch of the 2013 Russian Championship (start, middle, end), 28 kg and 32 kg snatches, the 2 × 32 kg jerk of the 2013 World Championships (start, middle, last 45 s) and front-view training clips. The full table is in the Korean section above.
- **Snatch:** elbow 160° or more at the top, at least 0.4 s still, arm within 7° of vertical, reps within 3% of each other in time, 18–25 reps a minute. **Jerk:** elbow 165° or more, at least 0.6 s still, first dip 10–14 cm and second dip 7–12 cm for a height of 175 cm (scaled to your height), arm within 7° of vertical, reps within 6%, 12–17 a minute. Reps per minute are shown, not judged.
- **Counting check** against the totals in the video titles or on the scoreboard: 179 reps in 10 minutes (17.9 a minute), app 17.8–18.3; 212 in 10 minutes (21.2), app 21.7; 230 in 10 minutes (23), app 25.4 early and 23.4 late.
- **100% centering** means as alike as the athletes’ reps in the first and middle parts of the set. In the last, tired part they read 90–95%. Adding artificial wobble to the athletes’ joints lowers it step by step: 5 cm and 3% in time gives about 80–85%, 12 cm and 10% about 55–65%, 18 cm and 15% about 40%.
- At an oblique angle an overhead arm looks bent, so elbow and vertical are not judged. If the hand is never seen overhead, or the lift is filmed from the side so that one arm hides the other, there is no comparison and the app says how to film again.
- Two athletes are a place to compare with, not the one right answer.

### Centering %

- **Path (0.45):** each rep's arm path is resampled to 32 points and compared with the median path of all reps.
- **Rhythm (0.35):** how evenly rep starts are spaced (60%) and how alike the speed profile inside each rep is (40%).
- **Axis (0.20):** whether the hip and shoulder centers follow the same path every rep (sameness, not size: heavy tools are meant to move the body).
- The three are combined as a weighted geometric mean and rounded to 5. A % needs 8 reps (6 when one rep takes over 2.5 s, 5 for lifts over 4 s such as the jerk); with fewer reps you get a rough value, labeled as such, that fills only up to 90%.
- Kettlebell lifts (jerk, press, snatch) are counted the way a judge does: torso upright and the hand overhead is one rep (`js/lift.js`).
- One rep = one full cycle back to the same place; when you alternate sides, left plus right is one rep.
- The arm path follows the wrist, or the elbow when the wrist is hidden (filmed from behind). For a mace whose head was followed the reps come from its swings, but the % still uses the arm path.
- For all other tools the reference values are provisional (`himuzip-2026.12a`), fitted to five clips of a Himuzip coach filmed from behind; those clips currently score 70–90%. They are kept in one place (`REF` in `js/center.js`) so that they can be replaced, tool by tool, with values measured from world-class athletes.
- Same video, same result: a fresh pose estimator per run and frame-by-frame seeking. Not yet verified on phones.
- Not measured: front–back movement, joint or back loads. Only the head of a mace is followed; for other tools it is the hands. This is not a health, injury or posture assessment.

The moving picture that fills with the centering % is the original ArcX video by 한얼 (Haneol), credited as “ArcX · Created by 한얼”. The words inside it are part of the artwork; the app measures centering only.

**Drum mode:** the app synthesizes a drum-only track from your own tempo (stage 1) and speeds it up by 5% per stage. Two low beats are one rep.

**Run locally:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

**License:** Apache License 2.0 (`LICENSE`). MediaPipe library and models: Apache License 2.0; Barlow Condensed and Pretendard: SIL OFL 1.1 (`NOTICE`, `fonts/OFL.txt`).
