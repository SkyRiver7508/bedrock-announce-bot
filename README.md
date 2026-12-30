# bedrock-announce-bot

동의한 Xbox 친구 월드에 **봇 계정으로 접속**해, iPhone에서 보낸 안내 메시지를 채팅으로 전송하는 서비스입니다. 마인크래프트를 열지 않고, 사이트에 연동한 본인 Xbox 계정이 직접 봇으로 작용하게 할 수도 있습니다.

> 중요한 한계: 봇 자체는 iPhone 안에서 실행되지 않습니다. 봇은 항상 켜진 호스트(PC, 클라우드 서버, 라즈베리파이 등)에서 실행되고, iPhone 공간은 HTTP API로 봇 입장/나가기/안내 전송을 조작합니다. 즉 “iPhone만으로 조작”은 가능하지만, 봇을 돌릴 호스트는 하나 필요합니다.

메시지는 시스템 메시지가 아니라 **봇 계정 게이머태그 이름으로** 채팅에 표시됩니다. 예: `<AnnounceBot> [안내] 잠시 후 서버를 재시작합니다.`

## 범위와 경고

- 대상은 동의한 친구 월드 하나입니다.
- 친구가 봇 계정과 Xbox 친구이고, 월드 참여가 친구에게 열려 있어야 합니다.
- 이 패키지는 안내 메시지 전송만 합니다. 임의 명령 실행, 스팸, 다른 월드 탐색/접속 기능은 없습니다.
- 입력한 친구 게이머태그와 일치하는 세션만 선택합니다. 일치하는 세션이 없으면 다른 월드에 들어가지 않고 오류로 멈춥니다.
- 봇 계정 비밀번호는 이 프로그램에 입력하지 않습니다. Microsoft device-code 로그인으로만 인증합니다.

### 본계정을 봇으로 쓸 때

사이트에 연동한 본인 Xbox 계정을 그대로 봇으로 쓸 수 있습니다. 이 경우:

- 메시지가 **본인 게이머태그 이름으로** 채팅에 표시됩니다.
- 봇이 접속 중인 동안 같은 계정으로 마인크래프트를 열면, 한쪽이 충돌해 퇴장하거나 접속이 끊길 수 있습니다. `announce-once`는 전송 후 바로 퇴장하므로 충돌 시간이 짧습니다.

### OpenXBL API 키와의 관계

사이트의 Xbox 연동에 쓰는 OpenXBL API 키는 **친구 presence(온라인 여부) 조회용**입니다. 이 키로는 Minecraft 월드에 접속할 수 없고, 접속 인증에 재사용할 수도 없습니다. 봇 접속에는 같은 Microsoft/Xbox 계정으로 **device-code 로그인을 한 번 더** 해야 합니다. 처음 한 번 로그인하면 토큰 캐시(`profiles/`)가 남아 이후에는 보통 다시 로그인하지 않아도 됩니다.

## 라이브러리 선택

사용 라이브러리는 `bedrock-protocol` `^3.62.0`입니다.

- 공식 문서에 친구 Xbox 월드 선택용 `world: { pickSession }`이 있고, 콜백이 사용 가능한 세션 목록을 받아 하나를 반환하면 NetherNet과 인증 signalling을 자동으로 선택합니다.
- 예제 `examples/client/nethernet.js`에서 세션 이름은 `session.customProperties.hostName`, 월드 이름은 `session.customProperties.worldName`으로 확인했습니다. 이 패키지는 `hostName`을 우선 보고, 구조가 바뀔 경우를 대비해 몇 가지 대체 필드도 검사합니다.
- `bedrock-nethernet-client`도 검토했습니다. Xbox 방 접속을 `hostName`으로 감싼 패키지이지만, 내부적으로 `bedrock-protocol` 위에 얹힌 별도 패키지이고 네이티브 WebRTC 의존성(`@roamhq/wrtc`)이 있어 설치 부담이 더 큽니다. 유지보수와 설치 가능성을 고려해 공식 PrismarineJS 계열인 `bedrock-protocol` 직접 사용을 선택했습니다.
- 최신 `bedrock-protocol` 3.62.0은 Node.js 24 이상을 요구합니다. 그래서 이 패키지도 Node.js 24 이상을 권장합니다.
- 설치 시 네이티브 RakNet 빌드 문제를 피하려고 `npm install --ignore-scripts`를 사용하고, 클라이언트 옵션에서 `raknetBackend: 'jsp-raknet'`을 지정합니다. 친구 월드 접속은 NetherNet 경로를 사용합니다.

## 준비물

1. 봇으로 쓸 Microsoft/Xbox 계정
2. 그 계정과 친구 추가를 마친 월드 주인 친구
3. 친구가 월드를 열고, 친구 참여가 가능한 상태
4. 봇 호스트: Windows PC, Linux 서버, 클라우드, 라즈베리파이 등 Node.js 24 이상 실행 가능
5. iPhone에서 봇 호스트 HTTP API에 닿을 수 있는 주소

## 설치와 실행

### Windows

1. zip 압축을 풉니다.
2. 필요하면 `.env.example`을 복사해 `.env`로 만들고 값을 바꿉니다.
3. `start.bat`를 실행합니다.
4. 처음 실행하면 패키지를 설치합니다.
5. 콘솔에 HTTP API 주소가 표시됩니다. 기본 포트는 `8002`입니다.

### Linux/macOS/클라우드

```bash
npm install --ignore-scripts
cp .env.example .env
# .env에서 CONTROL_TOKEN을 강한 값으로 변경
npm start
```

### Render 무료 웹 서비스에 배포

봇 호스트로 Render 무료 웹 서비스를 쓸 수 있습니다. 배포가 끝나면 iPhone에서는 Render가 준 `https://...onrender.com` 주소로 봇을 조작합니다.

**방법 1: Blueprint (권장)**

1. 이 폴더를 GitHub 저장소에 올립니다. `node_modules/`, `profiles/`, `.env`는 올리지 마세요(`.gitignore`에 이미 들어 있습니다).
2. Render 대시보드에서 **New → Blueprint**를 선택하고 저장소를 연결합니다.
3. 저장소 루트의 `render.yaml`을 Render가 읽어 무료 Node 웹 서비스를 만듭니다. 빌드는 `npm install --ignore-scripts`, 시작은 `npm start`, 상태 확인 경로는 `/health`입니다.
4. `CONTROL_TOKEN`은 Render가 강한 값으로 자동 생성합니다. 대시보드의 서비스 **Environment**에서 값을 확인해 iPhone 공간의 조작 토큰으로 사용하세요.
5. 배포가 끝나면 `https://서비스이름.onrender.com/health`가 응답하는지 확인합니다.

**방법 2: 수동 Web Service**

1. Render 대시보드에서 **New → Web Service**를 선택하고 저장소를 연결합니다.
2. Runtime은 **Node**, Plan은 **Free**를 선택합니다.
3. Build Command에 `npm install --ignore-scripts`, Start Command에 `npm start`를 입력합니다.
4. Health Check Path에 `/health`를 입력합니다.
5. Environment에 `NODE_VERSION=24`와 강한 임의 문자열인 `CONTROL_TOKEN`을 직접 추가합니다.

**Render 무료 플랜 주의사항**

- 무료 웹 서비스는 일정 시간 요청이 없으면 잠들고, 다음 첫 요청에서 깨어나는 데 시간이 걸립니다. 그래서 오랜만에 처음 보내기를 누르면 응답이 늦을 수 있습니다. 상태 확인(`/health`)을 먼저 한 번 호출해 깨운 뒤 전송하면 안정적입니다.
- Render 무료 플랜의 파일시스템은 휘발성입니다. 서비스가 재시작되거나 재배포되면 `profiles/`의 Microsoft/Xbox 토큰 캐시가 사라질 수 있어, **device-code 로그인을 다시 해야 할 수 있습니다.** 인증 코드가 다시 뜨면 iPhone에서 로그인한 뒤 다시 보내기를 누르세요.
- `CONTROL_TOKEN`은 반드시 Render 환경변수로 고정하세요. 환경변수가 없으면 재시작할 때마다 새 토큰이 생성되어 iPhone에 입력한 토큰과 달라집니다. Blueprint의 자동 생성 값을 쓰거나, 수동 배포에서 직접 정한 값을 유지하세요.
- Render가 주는 `PORT` 환경변수를 이 프로그램이 우선 사용하므로, Render에서는 포트를 따로 설정하지 않아도 됩니다. `BOT_HTTP_PORT`는 로컬 실행용 폴백입니다.

## 환경변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `PORT` | (없음) | Render 등 호스팅이 주는 포트. 있으면 `BOT_HTTP_PORT`보다 우선합니다. |
| `BOT_HTTP_PORT` | `8002` | iPhone 공간이 조작할 HTTP API 포트 (`PORT`가 없을 때 사용) |
| `CONTROL_TOKEN` | 자동 생성 | 조작 API 토큰. 없거나 16자 미만이면 실행할 때마다 강한 토큰을 만들어 콘솔에만 표시합니다. 재시작 후에도 같은 토큰을 쓰려면 `.env`에 설정하세요. |
| `BOT_USERNAME` | `AnnounceBot` | 인증 캐시 구분 이름. 실제 채팅 이름은 로그인한 봇 계정 게이머태그입니다. |
| `PROFILES_FOLDER` | `./profiles` | Microsoft/Xbox 토큰 캐시 폴더. 공유하거나 zip에 넣지 마세요. |
| `ANNOUNCE_PREFIX` | `[안내]` | 안내 메시지 앞에 붙는 접두사 |
| `ANNOUNCE_ONCE_TIMEOUT_MS` | `60000` | `announce-once` 입장 대기 상한 |
| `ANNOUNCE_ONCE_AUTH_WAIT_MS` | `20000` | 인증 코드가 뜬 뒤 로그인 완료를 기다리는 시간 |
| `ANNOUNCE_ONCE_LEAVE_DELAY_MS` | `750` | `announce-once` 전송 후 퇴장 전 대기 |

## iPhone만으로 조작하는 순서

1. 봇 호스트에서 이 서비스를 실행합니다.
2. iPhone 공간의 봇 안내 영역에 다음을 입력합니다.
   - 봇 서비스 주소: 예 `http://호스트주소:8002`
   - 조작 토큰: `.env`의 `CONTROL_TOKEN` 또는 콘솔에 표시된 이번 실행용 토큰
   - 친구 게이머태그: 월드 주인 친구의 정확한 게이머태그
3. “봇 입장”을 누릅니다.
4. 처음 로그인하거나 토큰 캐시가 만료됐으면 상태에 인증 주소와 코드가 표시됩니다. iPhone에서 그 주소를 열고 봇 계정으로 Microsoft 로그인을 완료합니다. 비밀번호는 Microsoft 로그인 페이지에만 입력하고, 이 프로그램이나 채팅에 보내지 마세요.
5. 상태가 `connected`가 되면 봇이 친구 월드에 접속한 것입니다.
6. 안내 메시지를 입력해 전송합니다. 최대 200자, 분당 30회까지 보낼 수 있습니다.
7. 끝나면 “봇 나가기”를 누릅니다. 자동 재접속은 하지 않습니다. 다시 들어가려면 입장 버튼을 다시 눌러야 합니다.

### 한 번에 보내기 (announce-once)

마인크래프트를 열지 않고 안내만 보내려면 `announce-once`를 쓰세요. 입장 → 전송 → 퇴장을 한 번의 요청으로 처리합니다.

1. iPhone 공간에서 친구 게이머태그와 안내 메시지를 입력하고 한 번에 보내기를 누릅니다.
2. 봇이 친구 월드에 입장해 `[안내]` 메시지를 보내고, 짧게 기다린 뒤 퇴장합니다.
3. 처음이라 Microsoft 로그인이 필요하면 요청이 오래 매달리지 않고 인증 필요로 반환됩니다. 상태 확인에 표시된 인증 주소와 코드로 iPhone에서 로그인한 뒤, 한 번에 보내기를 다시 누르면 이어서 전송하고 퇴장합니다.
4. 이미 같은 친구 월드에 접속 중이면 메시지만 보내고 **접속을 유지**합니다(응답 `mode: "already-connected"`, `keptConnected: true`). 다른 친구 월드에 접속 중이면 오류로 거부합니다.

## 친구 쪽 설정

- 월드 주인은 봇 계정과 Xbox 친구여야 합니다.
- 월드를 열어 둔 상태여야 합니다.
- 월드 멀티플레이 설정에서 친구 참여가 가능해야 합니다.
- 봇이 보이지 않거나 세션을 찾지 못하면, 친구가 월드를 다시 열고 봇 계정이 친구 목록에 있는지 확인하세요.
- 입력한 게이머태그가 월드 주인의 표시 이름과 다르면 세션을 찾지 못합니다. 대소문자는 구분하지 않지만 철자와 공백은 맞아야 합니다.

## 호스트 공개 방법

iPhone이 봇 HTTP API에 닿아야 합니다. 봇이 Xbox 월드에 접속하는 연결은 호스트에서 밖으로 나가는 연결이라 별도 게임 포트 개방이 필요하지 않지만, 조작 API 포트 `8002`는 iPhone에서 닿아야 합니다.

선택지:

- 같은 집 Wi-Fi에서만 쓸 경우: 호스트의 내부 IP 사용. 예 `http://192.168.0.10:8002`
- 외부에서 쓸 경우: 공유기 포트포워딩으로 `8002`를 호스트에 연결
- 터널 사용: Cloudflare Tunnel, ngrok http, Tailscale 등. 조작 API는 일반 HTTP라 터널을 쓸 수 있습니다.
- 클라우드 서버에 봇을 올리고 방화벽에서 `8002`만 열기

보안상 조작 토큰이 있어도 API를 아무나 닿는 곳에 오래 열어두지 마세요. 가능하면 Tailscale 같은 사설망이나 HTTPS 터널 뒤에 두는 편이 좋습니다.

## HTTP API

### 상태 확인

```http
GET /health
```

응답 예:

```json
{
  "ok": true,
  "minecraftConnected": false,
  "state": "authenticating",
  "friendName": "Target Friend",
  "auth": {
    "verificationUri": "https://www.microsoft.com/link",
    "userCode": "ABCD1234",
    "message": "..."
  }
}
```

상태값은 `idle`, `authenticating`, `joining`, `connected`, `disconnected`, `error` 중 하나입니다.

### 봇 입장

```http
POST /join
Authorization: Bearer <CONTROL_TOKEN>
Content-Type: application/json

{"friendName":"Target Friend"}
```

### 봇 나가기

```http
POST /leave
Authorization: Bearer <CONTROL_TOKEN>
```

### 한 번에 안내 전송 (입장 → 전송 → 퇴장)

```http
POST /announce-once
Authorization: Bearer <CONTROL_TOKEN>
Content-Type: application/json

{"friendName":"Target Friend","message":"잠시 후 서버를 재시작합니다."}
```

성공 응답:

```json
{"ok": true, "delivered": 1, "mode": "once", "keptConnected": false}
```

이미 같은 친구 월드에 접속 중이면 메시지만 보내고 접속을 유지합니다.

```json
{"ok": true, "delivered": 1, "mode": "already-connected", "keptConnected": true}
```

타임아웃 정책:

- 전체 입장 대기는 기본 60초(`ANNOUNCE_ONCE_TIMEOUT_MS`)입니다. 시간이 지나면 `504`로 반환하고, 인증 대기 중이 아니면 접속 시도를 정리합니다.
- 인증 코드가 뜬 뒤 로그인 완료 대기는 기본 20초(`ANNOUNCE_ONCE_AUTH_WAIT_MS`)입니다. 이 시간이 지나면 `401` `auth_required`와 함께 인증 정보를 반환하되, 로그인 시도 자체는 살려 둡니다. iPhone에서 로그인을 마친 뒤 다시 호출하면 이어서 전송하고 퇴장합니다.
- 전송 후 퇴장 전 대기는 기본 750ms(`ANNOUNCE_ONCE_LEAVE_DELAY_MS`)입니다.

### 안내 전송

```http
POST /announce
Authorization: Bearer <CONTROL_TOKEN>
Content-Type: application/json

{"message":"잠시 후 서버를 재시작합니다."}
```

성공 응답:

```json
{"ok": true, "delivered": 1}
```

오류 구분(응답에 `code`와 한국어 `error` 포함):

- `401` `unauthorized`: 조작 토큰 오류
- `401` `auth_required`: Microsoft 로그인 필요. 응답과 `GET /health`에 인증 주소/코드가 들어 있습니다.
- `400`: 입력값 오류(게이머태그/메시지 검증)
- `404` `session_not_found`: 친구 월드 세션을 찾지 못함
- `409`: 아직 접속하지 않았거나 이미 다른 월드에 접속/접속 중, 또는 전송 진행 중
- `413`: 요청 본문이 너무 큼
- `429`: 분당 전송 한도 초과
- `502`: 입장 실패/내보내짐
- `504` `timeout`: 입장 대기 시간 초과

## 보안

- `CONTROL_TOKEN`을 아는 사람은 봇을 입장/퇴장시키고 안내 메시지를 보낼 수 있습니다. 토큰을 공유하지 마세요.
- `profiles/` 폴더에는 Microsoft/Xbox 인증 캐시가 저장됩니다. 이 폴더를 공유, 업로드, zip 포함하지 마세요.
- `.env`도 공유하지 마세요.
- 본계정으로 로그인하면 메시지가 본인 게이머태그로 표시되고, 봇 접속 중 같은 계정으로 게임을 열면 충돌/퇴장할 수 있습니다.
- 안내 메시지는 봇 이름으로 표시되므로, 친구와 월드 참여자들에게 봇이 안내용임을 미리 알려두세요.

## 문제 해결

### 인증 코드가 계속 뜸

- iPhone에서 인증 주소를 열고 봇 계정으로 로그인했는지 확인하세요.
- 다른 Microsoft 계정으로 로그인하면 친구 세션을 찾지 못할 수 있습니다.
- 캐시가 꼬였으면 봇을 종료하고 `profiles/` 폴더를 지운 뒤 다시 입장해 로그인하세요. 이 경우 다시 device-code 로그인이 필요합니다.

### 친구 월드 세션을 찾지 못함

- 친구가 월드를 열고 있는지 확인하세요.
- 봇 계정과 월드 주인이 Xbox 친구인지 확인하세요.
- 월드 참여 설정이 친구에게 열려 있는지 확인하세요.
- 입력한 게이머태그가 정확한지 확인하세요.
- 친구가 방금 월드를 열었다면 잠시 뒤 다시 입장 버튼을 누르세요. 자동 재접속은 하지 않습니다.

### 접속은 됐는데 안내가 안 보임

- 상태가 `connected`인지 확인하세요. `joining` 상태에서는 전송이 거부됩니다.
- 월드 채팅 설정이나 봇 계정 채팅 제한을 확인하세요.
- 봇이 월드에 실제로 들어와 있는지 친구에게 확인하세요.

### iPhone에서 봇 서비스에 닿지 않음

- 봇 호스트에서 서비스가 실행 중인지 확인하세요.
- 주소 포트가 `8002`인지, `BOT_HTTP_PORT`를 바꿨다면 그 포트인지 확인하세요.
- 같은 Wi-Fi가 아니면 포트포워딩/터널/클라우드 방화벽 설정을 확인하세요.
- Windows 방화벽이 Node.js 수신 연결을 막고 있지 않은지 확인하세요.

## 테스트

```bash
npm test
```

테스트는 mock 봇 클라이언트로 HTTP API와 상태 머신을 검증합니다.

- health
- 토큰 오류
- join 입력 검증
- device-code 상태 노출
- 친구 세션 선택과 없는 세션 오류
- 미접속 announce 409
- 접속 mock announce 성공과 `[안내]` prefix
- leave
- 전송 한도 429
- 임의 명령 경로 없음
- announce-once 입장→전송→퇴장, 세션 없음 404, 토큰/검증 오류, 인증 필요 401 후 재개, 이미 접속 중이면 접속 유지

실제 Xbox 로그인, 친구 월드 세션 조회, 실제 월드 접속과 채팅 표시는 봇 계정과 동의한 친구 월드가 필요해 이 패키지 제작 환경에서는 검증하지 못했습니다. 처음 사용할 때 친구와 함께 한 번 테스트하세요.
