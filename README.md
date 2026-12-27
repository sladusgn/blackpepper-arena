# 📦 Blackpepper Arena — 오프라인 PWA 패키지 (v22.3 · 2026-12-27)

네모 아레나 공 배틀 최신 빌드(v22.3)를 **인터넷 없이 아이폰 홈 화면 앱처럼** 실행할 수 있게 묶은 패키지입니다.
`index.html`·`boss.html`·`battle-royale.html`은 같은 앱의 진입 모드만 다른 페이지이고, 게임 로직은 전부 `engine.js`에 있습니다.

## 포함 내역 (v22.3)

| 항목 | 내용 |
|---|---|
| 게임 본체 | `index.html` = `boss.html` (모드 선택에서 RAID 활성, 기본 선택 RAID) · `battle-royale.html` (기본 선택 FREE-FOR-ALL) · `engine.js` (SPIDER·PYRAMID BOSS RAID + PYRAMID v11 정삼각형 히트박스·ROOK 돌진 수정, md5 `cfb7929d…`) |
| 모드 | 1v1(18캐릭터) · 2v2 TEAM · FREE-FOR-ALL 4P/6P · **RAID (3 fighters vs SPIDER BOSS / PYRAMID BOSS — BOSS 슬롯 탭으로 전환)** |
| 튜닝 | `sim.json` (FFA HP 150 / RAID party HP 100 / bossCfg / pyramidCfg — 없으면 페이지 내장값 사용) |
| 사운드 | mp3 73개 — v22.3: KO 승리음 `win.mp3`를 3연타 복싱벨(CC0, 0.28초 간격, 1.11초)로 교체 (기존 58 + 거미 보스 7: `boss_intro` `boss_bite` `boss_web_shot` `boss_web_bind` `boss_brood` `boss_pool` `boss_tele_up` + 피라미드 보스 8: `pyr_intro` `pyr_sweep` `pyr_gaze` `pyr_barrage` `pyr_pillar` `pyr_ring` `pyr_seal` `pyr_death`) |
| 앱 아이콘 | `icons/apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` |
| PWA | `manifest.json`, `sw.js` — 첫 실행 때 **83개 항목**(`./` + 파일 82개: html 3·js·sim.json·manifest·아이콘 3개·mp3 73개) 전부 캐시 (캐시 `arena-pwa-v22.3-20261227`) |

## 배포 — 무료 HTTPS, 1분 (Cloudflare Pages 드래그 앤 드롭)

Service Worker는 **HTTPS에서만** 동작합니다. 아래 둘 다 무료 + 자동 HTTPS입니다.

**방법 A — Cloudflare Pages (가장 빠름)**
1. <https://dash.cloudflare.com> 로그인 → 왼쪽 **Workers & Pages** → **Create** → **Pages** → **Upload assets**(Direct Upload)
2. 프로젝트 이름 입력(예: `blackpepper-arena`) → **이 폴더 안의 파일 전체**(`index.html`, `boss.html`, `battle-royale.html`, `engine.js`, `sim.json`, `sw.js`, `manifest.json`, `icons/`, mp3 73개)를 드래그 앤 드롭 → Deploy
3. `https://blackpepper-arena.pages.dev` 같은 주소가 나옵니다. (파일 하나라도 빠지면 오프라인 캐시가 실패하니 **폴더째** 올리세요.)

**방법 B — GitHub Pages**
1. 새 저장소에 이 폴더 내용을 그대로 push (`index.html`이 저장소 루트)
2. Settings → Pages → Branch: `main` / `/ (root)` → Save
3. `https://<아이디>.github.io/<저장소>/` 주소로 열림 (상대경로라 하위 폴더에서도 그대로 동작)

## 아이폰 설치 (홈 화면 앱 + 오프라인)

1. **Safari**에서 배포 주소를 연다 (시크릿 모드 아님). 게임이 한 번 뜨면 OK.
2. 공유 버튼(⬆️) → **홈 화면에 추가** → 이름 `Arena` 확인 → **추가**
3. **홈 화면의 Arena 아이콘으로 한 번 실행**하면서 온라인 상태로 5~10초 둔다.
   → 서비스워커가 83개 파일(약 5.9MB)을 전부 캐시합니다. (iOS는 홈 화면 앱의 저장소가 Safari와 따로라서, 홈 화면 앱에서 한 번은 온라인으로 열어야 캐시가 채워집니다.)
4. 비행기 모드(또는 Wi-Fi 끄기) → 홈 화면 Arena 아이콘 실행 → **완전 오프라인으로 동작** 🎉

> 처음 캐시가 채워지기 전에 앱을 강제 종료하면 다시 받아야 합니다. 3번을 한 번만 지키면 이후엔 언제든 오프라인 실행됩니다.

## 업데이트할 때

1. 새 파일로 `index.html`·`engine.js`·mp3를 교체 (단, `index.html`의 PWA 태그 4줄은 다시 넣을 것)
2. `sw.js`의 `CACHE_NAME`을 새 날짜로 바꿈 (예: `arena-pwa-v22-20261227`) → 새 `ASSETS` 목록이 바뀌었으면 함께 갱신
3. 다시 배포 → 아이폰에서 앱을 온라인으로 한 번 열면 새 캐시로 교체됨

## 파일 구조

```
arena-battle-pwa/
├── index.html          ← 게임 (v22.3, boss.html과 동일)
├── boss.html           ← RAID 기본 진입 페이지 (녹화/직접 링크용)
├── battle-royale.html  ← FREE-FOR-ALL 기본 진입 페이지 (녹화/직접 링크용)
├── engine.js           ← 게임 엔진 (v22.2)
├── sim.json            ← 모드 튜닝 (FFA / RAID bossCfg · pyramidCfg)
├── manifest.json
├── sw.js               ← 오프라인 캐시 (83개 항목, arena-pwa-v22.3-20261227)
├── README.md
├── icons/
│   ├── apple-touch-icon.png  (180×180)
│   ├── icon-192.png          (192×192)
│   └── icon-512.png          (512×512)
└── *.mp3 (73개)
```
