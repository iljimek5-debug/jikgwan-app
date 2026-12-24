# 직관갈래 앱 (PWA)

프로토타입 28개 화면(`src/screens/*.dc.html`)을 그대로 폰에서 돌아가는 웹앱으로 묶은 프로젝트입니다.

- `src/dc-runtime.js` — 프로토타입 형식(x-dc 템플릿 + DCLogic)을 Preact로 실행하는 런타임
- `src/shell.html` — 앱 껍데기 (전체화면, 노치/홈바 safe-area, 데스크톱에선 가운데 폰 폭)
- `public/` — 매니페스트, 서비스워커(오프라인), 앱 아이콘
- `npm run build` → `dist/` (홈 화면 설치용) · `npm run build:single` → `dist-single/index.html` (파일 하나)

## 폰에 설치하기
`dist/` 폴더를 HTTPS 정적 호스팅(GitHub Pages, Netlify Drop, Vercel 등)에 올린 뒤 폰에서 주소를 엽니다.
- 안드로이드(Chrome): 메뉴 ⋮ → **홈 화면에 추가 / 앱 설치**
- 아이폰(Safari): 공유 버튼 → **홈 화면에 추가**

화면을 고치려면 `src/screens/`의 파일을 수정하고 다시 빌드하세요.

## 안드로이드 APK
`android/build-apk.sh` → `jikgwan.apk` (WebView로 `dist-single/index.html`을 띄우는 앱).
필요한 도구(Ubuntu): `apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23` + JDK.
서명 키는 처음 빌드할 때 `android/keystore/`에 테스트용으로 만들어져요. 같은 키로 서명해야 기존 설치 위에 업데이트됩니다.

## 프로토타입이 바뀌면
디자인 캔버스의 `project/*.dc.html`을 `src/screens/`에 덮어쓰고 `npm run build` → `android/build-apk.sh`.

## 아이폰에 설치 (GitHub Pages)
`main`에 푸시하면 `.github/workflows/pages.yml`이 `dist/`를 빌드해 GitHub Pages에 올립니다.
주소: https://iljimek5-debug.github.io/jikgwan-app/

1. 아이폰 **Safari**로 위 주소를 엽니다 (Chrome 등 다른 앱에서는 홈 화면 앱으로 설치되지 않아요).
2. 공유 버튼 → **홈 화면에 추가** → 추가.
3. 홈 화면의 직관갈래 아이콘으로 열면 주소창 없이 전체 화면 앱으로 실행돼요.
