# 📦 Blackpepper Arena — 오프라인 PWA 패키지 (2026-12-25)

네모 아레나 공 배틀 최신 라이브 빌드를 **인터넷 없이 아이폰 홈 화면 앱처럼** 실행할 수 있게 묶은 패키지입니다. 게임 로직·사운드 로직(`engine.js`)은 라이브와 100% 동일하며, `index.html`에는 PWA 메타 태그 8줄(주석 포함 9줄)과 서비스워커 등록 3줄만 추가했습니다(기존 코드 삭제·수정 0줄).

## 포함 내역

| 항목 | 내용 |
|---|---|
| 게임 본체 | `index.html` (라이브 md5 `ba98f4cd…` + PWA 태그), `engine.js` (밸런스 패치 `887f80be…`) |
| 파이터 | 18명 (sword · dagger · hammer · spear · speedy · clone · thorn · shooter · claw · vampire · berserker · bomber · boxer · hook · gambler · matador · rook · saturn) |
| 사운드 | mp3 58개 (전부 로컬 파일, 외부 URL 없음) |
| 앱 아이콘 | `icons/apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` |
| PWA | `manifest.json`, `sw.js` — 첫 실행 때 **65개 항목**(`./` + 파일 64개: html·js·manifest·아이콘 3개·mp3 58개) 전부 캐시 |
| 문서 | 이 `README.md` |

## 배포 — 무료 HTTPS, 1분 (Cloudflare Pages 드래그 앤 드롭)

Service Worker는 **HTTPS에서만** 동작합니다. 아래 둘 다 무료 + 자동 HTTPS입니다.

**방법 A — Cloudflare Pages (가장 빠름)**
1. <https://dash.cloudflare.com> 로그인 → 왼쪽 **Workers & Pages** → **Create** → **Pages** → **Upload assets**(Direct Upload)
2. 프로젝트 이름 입력(예: `blackpepper-arena`) → **이 폴더 안의 파일 전체**(`index.html`, `engine.js`, `sw.js`, `manifest.json`, `icons/`, mp3 58개)를 드래그 앤 드롭 → Deploy
3. `https://blackpepper-arena.pages.dev` 같은 주소가 나옵니다. (파일 하나라도 빠지면 오프라인 캐시가 실패하니 **폴더째** 올리세요.)

**방법 B — GitHub Pages**
1. 새 저장소에 이 폴더 내용을 그대로 push (`index.html`이 저장소 루트)
2. Settings → Pages → Branch: `main` / `/ (root)` → Save
3. `https://<아이디>.github.io/<저장소>/` 주소로 열림 (상대경로라 하위 폴더에서도 그대로 동작)

## 아이폰 설치 (홈 화면 앱 + 오프라인)

1. **Safari**에서 배포 주소를 연다 (시크릿 모드 아님). 게임이 한 번 뜨면 OK.
2. 공유 버튼(⬆️) → **홈 화면에 추가** → 이름 `Arena` 확인 → **추가**
3. **홈 화면의 Arena 아이콘으로 한 번 실행**하면서 온라인 상태로 5~10초 둔다.
   → 서비스워커가 65개 파일(약 2.9MB)을 전부 캐시합니다. (iOS는 홈 화면 앱의 저장소가 Safari와 따로라서, 홈 화면 앱에서 한 번은 온라인으로 열어야 캐시가 채워집니다.)
4. 비행기 모드(또는 Wi-Fi 끄기) → 홈 화면 Arena 아이콘 실행 → **완전 오프라인으로 동작** 🎉

> 처음 캐시가 채워지기 전에 앱을 강제 종료하면 다시 받아야 합니다. 3번을 한 번만 지키면 이후엔 언제든 오프라인 실행됩니다.

## 업데이트할 때

1. 새 라이브 파일로 `index.html`·`engine.js`·mp3를 교체 (단, `index.html`의 PWA 태그 4줄은 다시 넣을 것)
2. `sw.js`의 `CACHE_NAME`을 새 날짜로 바꿈 (예: `arena-pwa-v2-20261226`) → 새 `ASSETS` 목록이 바뀌었으면 함께 갱신
3. 다시 배포 → 아이폰에서 앱을 온라인으로 한 번 열면 새 캐시로 교체됨

## 파일 구조

```
arena-battle-pwa/
├── index.html          ← 게임 (PWA 태그 추가됨)
├── engine.js           ← 게임 엔진 (무수정)
├── manifest.json
├── sw.js               ← 오프라인 캐시 (65개 항목)
├── README.md
├── icons/
│   ├── apple-touch-icon.png  (180×180)
│   ├── icon-192.png          (192×192)
│   └── icon-512.png          (512×512)
└── *.mp3 (58개)
```
