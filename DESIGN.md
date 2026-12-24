---
name: imhonglu Monochrome Editorial
version: "1.0"
polarity: light-and-dark
colors:
  light:
    canvas: "#fcfcfc"
    panel: "#f3f4f6"
    elevated: "#ffffff"
    ink: "#151923"
    ink-muted: "#535965"
    ink-subtle: "#6c727f"
    line: "#dcdfe4"
    line-strong: "#b5bac4"
    control: "#737b8c"
    positive: "#1f6f4a"
    positive-surface: "#eaf6f0"
    caution: "#915612"
    caution-surface: "#f7efe3"
    danger: "#b02130"
    danger-surface: "#f8eced"
    suit-red: "#b81e2d"
  dark:
    canvas: "#14151a"
    panel: "#1d1f25"
    elevated: "#262931"
    ink: "#edeff2"
    ink-muted: "#aeb3bc"
    ink-subtle: "#8a919e"
    line: "#30333b"
    line-strong: "#4e535f"
    control: "#7e8695"
    positive: "#5ccc98"
    positive-surface: "#1f372c"
    caution: "#e8ad54"
    caution-surface: "#3c3020"
    danger: "#eb6b78"
    danger-surface: "#3c2023"
    suit-red: "#b81e2d"
typography:
  sans: '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", Roboto, "Noto Sans KR", "Malgun Gothic", sans-serif'
  mono: 'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace'
  scale:
    xs: "0.75rem"
    sm: "0.875rem"
    base: "1rem"
    h4: "1.0625rem"
    h3: "1.25rem"
    h2: "1.5rem"
    h1: "clamp(1.75rem, 3.2vw, 2.25rem)"
  leading:
    tight: 1.25
    body: 1.7
    code: 1.65
layout:
  nav-height: "3.5rem"
  app-bar-height: "3rem"
  content-width: "45rem"
  aside-width: "16rem"
  app-width: "88rem"
  breakpoints:
    sm: "40rem"
    md: "48rem"
    lg: "64rem"
    xl: "80rem"
radii:
  xs: "0.25rem"
  sm: "0.375rem"
  md: "0.625rem"
  lg: "1rem"
  pill: "9999px"
motion:
  ease-out: "cubic-bezier(0.22, 1, 0.36, 1)"
  fast: "80ms"
  normal: "160ms"
  slow: "260ms"
---

<!-- cspell:words Consolas Malgun Menlo Noto Segoe -->

# Design System (`DESIGN.md`)

`imhonglu.github.io`의 블로그, 소개, 허브, 인터랙티브 웹 앱(게임·유틸리티) 전체가 공유하는 단일 디자인 기준점입니다. 실제 CSS 토큰 정본은 `src/shell/styles/tokens.css`에 둡니다.

## 1. Visual Theme & Atmosphere

- **모노톤 에디토리얼(Monochrome Editorial)**: 장식 색채를 배제하고 명도 단계, 1px 헤어라인 구분선, 정돈된 한글·영문 타이포그래피만으로 정보 위계를 표현합니다.
- **문서와 앱의 역할 분리 및 톤 연속성**
  - `ArticleShell`은 블로그 헤더(`SiteHeader`)와 푸터(`SiteFooter`)로 문서 간 이동을 돕습니다.
  - `AppShell`은 블로그 내비게이션과 푸터를 생략합니다. 48px 높이의 콤팩트한 전용 상단 바에 홈 링크(`← imhonglu`), 앱 제목, 테마·언어 전환 컨트롤을 배치합니다.
  - 두 레이아웃은 표면 색상, 테두리, 모서리 반경, 포커스 링에 같은 디자인 토큰을 사용합니다.
- **라이트·다크 대칭 극성**: 두 테마 모두 순수 흰색(`#ffffff`) 위 절대 검정(`#000000`)의 눈부심을 피하고, 미세한 차가운 먹색/오프화이트 계열로 장시간 가독성을 유지합니다.

## 2. Color Palette & Semantic Roles

페이지와 앱의 스타일은 Tailwind CSS v4 유틸리티 클래스를 우선 사용합니다. 도메인 커스텀 CSS는 키프레임처럼 CSS 선언이 더 읽기 쉬운 경우에만 최소한으로 작성합니다.

마크다운에서 생성한 원시 HTML에는 `satteri()`의 `hastPlugins`와 래퍼의 Tailwind 유틸리티 클래스로 스타일을 적용합니다. `tokens.css`에는 디자인 토큰, 전역 포커스 표시, 모션 감소 설정에 따른 스크롤 정책만 둡니다.

`tokens.css`의 `:root`에서 색상마다 CSS 변수 하나에 완전한 `hsl()` 값을 지정합니다. `:root[data-theme="dark"]`에서는 같은 변수의 값만 바꿉니다. 커스텀 CSS에서는 `var(--panel)`처럼 색상을 직접 참조합니다.

`@theme static`은 글꼴, 글자 크기, 모서리 반경, 이징 변수를 유틸리티 사용 여부와 관계없이 출력합니다. `@theme inline`은 색상, 그림자, 레이아웃 변수를 유틸리티에 연결합니다.

- 배경에는 `bg-canvas`, `bg-panel`, `bg-elevated`를 사용합니다.
- 글자에는 `text-ink`, `text-ink-muted`, `text-ink-subtle`을 사용합니다.
- 경계에는 `border-line`, `border-line-strong`, `border-control`을 사용합니다.

| 토큰            | 라이트 (`:root`)               | 다크 (`data-theme="dark"`)     | 역할                                                     |
| --------------- | ------------------------------ | ------------------------------ | -------------------------------------------------------- |
| `--canvas`      | `hsl(0 0% 99%)` (`#fcfcfc`)    | `hsl(224 15% 9%)` (`#14151a`)  | 기본 페이지 캔버스                                       |
| `--panel`       | `hsl(220 14% 96%)` (`#f3f4f6`) | `hsl(224 13% 13%)` (`#1d1f25`) | 보조 표면, 세그먼트 트랙, 배지, 테이블 매트, 인용구 바탕 |
| `--elevated`    | `hsl(0 0% 100%)` (`#ffffff`)   | `hsl(224 12% 17%)` (`#262931`) | 카드, 좌석, 버튼, 모달, 드롭다운 표면                    |
| `--ink`         | `hsl(222 24% 11%)` (`#151923`) | `hsl(220 16% 94%)` (`#edeff2`) | 기본 본문, 제목, 활성 상태, 주 CTA 배경                  |
| `--ink-muted`   | `hsl(220 10% 36%)` (`#535965`) | `hsl(220 10% 71%)` (`#aeb3bc`) | 보조 설명, 날짜, 비활성 내비게이션, 메타데이터           |
| `--ink-subtle`  | `hsl(220 8% 46%)` (`#6c727f`)  | `hsl(220 9% 58%)` (`#8a919e`)  | 힌트, 단축키 안내, 보조 캡션                             |
| `--line`        | `hsl(220 13% 88%)` (`#dcdfe4`) | `hsl(224 11% 21%)` (`#30333b`) | 1px 구조 구분선, 헤더·푸터·목록 경계                     |
| `--line-strong` | `hsl(220 11% 74%)` (`#b5bac4`) | `hsl(224 10% 34%)` (`#4e535f`) | 카드 테두리, 인용구 강조선, 호버 경계                    |
| `--control`     | `hsl(220 10% 50%)` (`#737b8c`) | `hsl(220 10% 54%)` (`#7e8695`) | 입력창·버튼 등 컨트롤을 식별하는 데 필요한 경계          |

HSL을 8비트 sRGB로 변환한 뒤 WCAG 2.1 기준으로 명도 대비를 계산합니다.

| 텍스트 토큰    | 라이트 배경(`--canvas`) | 다크 배경(`--canvas`) |
| -------------- | ----------------------- | --------------------- |
| `--ink`        | `17.1:1`                | `15.8:1`              |
| `--ink-muted`  | `6.9:1`                 | `8.7:1`               |
| `--ink-subtle` | `4.7:1`                 | `5.8:1`               |

`--control`의 대비는 라이트에서 `3.9:1~4.3:1`, 다크에서 `4.0:1~5.0:1`입니다. 세 표면 모두 WCAG 2.1 성공 기준 1.4.11의 비텍스트 대비 하한인 `3:1`을 충족합니다.

| 컨트롤 경계와 맞닿는 표면 | 라이트   | 다크     |
| ------------------------- | -------- | -------- |
| `--canvas`                | `4.14:1` | `4.98:1` |
| `--panel`                 | `3.86:1` | `4.50:1` |
| `--elevated`              | `4.25:1` | `3.97:1` |

### 홀덤 시맨틱 강조색

홀덤 화면의 90%는 모노톤으로 유지하고, 다음 기능적 신호에만 강조색을 씁니다.

| 색상      | 전경 토큰    | 배경 토큰                           | 용도                         |
| --------- | ------------ | ----------------------------------- | ---------------------------- |
| 에메랄드  | `--positive` | `--positive-surface`                | 승리                         |
| 앰버      | `--caution`  | `--caution-surface`                 | 현재 차례, 딜러, 팟          |
| 크림슨    | `--danger`   | `--danger-surface`                  | 올인, 경고                   |
| 크림슨    | `--danger`   | `--canvas`, `--panel`, `--elevated` | 테마 표면의 하트, 다이아몬드 |
| 수트 레드 | `--suit-red` | 흰색 카드 면(`#ffffff`, `#f4f5f7`)  | 하트, 다이아몬드             |

라이트와 다크에서 세 상태색을 각각 전용 배경과 `--canvas`, `--panel`, `--elevated`에 적용한 실측 대비는 `4.78:1~9.15:1`입니다. 모든 조합이 WCAG 2.1 AA 일반 텍스트 기준(`4.5:1`)을 충족합니다.

`--suit-red`는 흰색 카드 면에만 씁니다. 덱 트래커의 아웃 칩이나 수트 밀도처럼 테마 표면에 표시하는 빨간 수트 텍스트에는 `--danger`(`text-danger`)를 씁니다. 다크 모드에서 `--canvas` `5.98:1`, `--panel` `5.40:1`, `--elevated` `4.78:1`로 모든 표면이 WCAG 2.1 AA 일반 텍스트 기준(`4.5:1`)을 충족합니다.

## 3. Typography Rules

한글(네모꼴 밀도)과 영문(가변 선형)이 섞여도 줄 리듬이 깨지지 않도록 `rem` 기반 고정 스케일과 명시적 행간·자간을 사용합니다.

- **글꼴 스택 (외부 폰트 CDN 무의존)**:
  - `--font-sans`: 로컬 `Pretendard Variable` / `Pretendard`를 최우선으로 두고, OS 기본 한영 조합(`-apple-system`, `Apple SD Gothic Neo`, `Segoe UI`, `Noto Sans KR`, `Malgun Gothic`)으로 자연스럽게 폴백합니다.
  - `--font-mono`: `ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", monospace`를 코드 블록, 인라인 코드, 방 코드, 진단 로그에 일관 적용합니다.
- **타이포그래피 스케일**:

| 역할                  | 토큰          | 크기                             | 굵기      | 행간   | 자간                                 | 비고                                         |
| --------------------- | ------------- | -------------------------------- | --------- | ------ | ------------------------------------ | -------------------------------------------- |
| 페이지·글 제목 (`h1`) | `--text-h1`   | `clamp(1.75rem, 3.2vw, 2.25rem)` | `700`     | `1.22` | `-0.03em`                            | `text-wrap: balance`, `word-break: keep-all` |
| 대제목 (`h2`)         | `--text-h2`   | `1.5rem`                         | `600`     | `1.28` | `-0.025em`                           | 본문 `h2` 하단 1px 구분선                    |
| 중제목 (`h3`)         | `--text-h3`   | `1.25rem`                        | `600`     | `1.32` | `-0.02em`                            | 허브 항목, 글 하위 절                        |
| 소제목 (`h4`)         | `--text-h4`   | `1.0625rem`                      | `600`     | `1.35` | `-0.015em`                           | 홈 섹션 헤더, 카드 제목                      |
| 하위 제목 (`h5`)      | `--text-h5`   | `1rem`                           | `600/700` | `1.25` | `-0.02em`                            |                                              |
| 하위 제목 (`h6`)      | `--text-h6`   | `0.875rem`                       | `600`     | `1.25` | `-0.02em`                            |                                              |
| 본문 (`body`)         | `--text-base` | `1rem` (모바일 `0.9375rem`)      | `400`     | `1.7`  | `-0.01em`                            | `text-wrap: pretty`, 최대 독서 폭 `45rem`    |
| 보조 UI·메타          | `--text-sm`   | `0.875rem`                       | `400/500` | `1.5`  | `0`                                  | 날짜, 요약, TOC, 액션 기록                   |
| 마이크로 라벨         | `--text-xs`   | `0.75rem`                        | `500/600` | `1.4`  | `0.02em` (`uppercase` 영문 `0.08em`) | 배지, 단축키, 스트리트 라벨                  |

- **숫자 및 한글 규칙**:
  - 날짜, 핸드 번호, 블라인드, 칩 스택, 팟 금액에는 반드시 `font-variant-numeric: tabular-nums`를 적용합니다.
  - 한글 메타데이터·날짜에 `font-style: italic`을 쓰지 않습니다.
  - 제목과 짧은 소개 문단에는 `word-break: keep-all`을 적용해 어절 중간 줄바꿈을 막습니다.

### 앱 UI 타이포그래피 규칙

- 앱 본문과 UI 텍스트에는 `text-base`(16px), `text-sm`(14px), `text-xs`(12px)만 씁니다. **최소 글자 크기는 12px(`text-xs`)입니다.**
- `0.8125rem`, `0.72rem`, `0.7rem`, `0.6875rem`, `0.625rem` 같은 임의 크기와 `font-[750]` 같은 임의 굵기는 쓰지 않습니다.
- 패널 제목에는 `text-sm font-bold leading-snug`, 팟과 모달 제목에는 `text-h2` 또는 `text-h3`를 씁니다.
- 방 코드는 `font-mono text-h1 tracking-widest`로 표시합니다.
- 트럼프 카드 면에만 카드 크기에 따라 글자 크기를 조절할 수 있습니다. 굵기와 행간은 `font-bold leading-[1.1]`로 고정합니다.

## 4. Layout Principles & Spacing Scale

- **4px 기본 단위(0.25rem)**: 여백은 `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem` 배수로 맞춥니다.
- **문서 레이아웃 (`ArticleShell`)**:
  - 본문 최대 폭 `--content-width: 45rem` (한영 혼용 약 65ch), 목차 사이드바 `--aside-width: 16rem`.
  - 홈·블로그 목록·글 본문·소개·플레이 허브 모두 **좌측 정렬 에디토리얼 축**을 유지합니다(글 제목만 따로 가운데 정렬하지 않음).
- **앱 레이아웃 (`AppShell`)**:
  - 전용 상단 바의 높이는 `--app-bar-height: 3rem`(48px)입니다. 앱 제목은 상단 바에 페이지의 유일한 `h1`으로 표시합니다.
  - 앱 스테이지의 최소 높이는 `calc(100dvh - var(--app-bar-height))`입니다. 스테이지 안의 앱 콘텐츠는 최대 폭을 `--app-width: 88rem`으로 제한합니다.
  - 데스크톱 게임 워크스페이스는 왼쪽에 게임 테이블을, 오른쪽에 사이드 레일을 배치하는 2컬럼 구조를 사용합니다.

## 5. Depth, Elevation & Borders

- 헤더·푸터·목록·섹션은 `border-line` 색상의 1px 구분선으로 나눕니다.
- 배경(`--canvas`), 보조 표면(`--panel`), 강조 카드(`--elevated`)의 세 단계로 깊이를 표현합니다.
- 트럼프 카드에는 `shadow-card`(`--card-shadow`), 모달과 오버레이에는 `shadow-modal`(`--modal-shadow`)을 사용합니다. 표면 위에 떠 있는 요소에만 그림자를 허용합니다.

## 6. Shapes & Geometry

과도한 둥근 모서리를 피하고 개발자 도구다운 절제된 곡률을 유지합니다.

- `--radius-xs` (`4px`): 인라인 `code`, 포커스 링 기본 곡률
- `--radius-sm` (`6px`): 세그먼트 활성 필, 소형 태그, 콤팩트 카드
- `--radius-md` (`10px`): 버튼, 입력창, 코드 블록(`pre`), 본문 이미지, 모바일 TOC 토글
- `--radius-lg` (`16px`): 게임 테이블 매트, 패널, 모달 카드, 히어로 이미지
- `--radius-pill` (`9999px`): 상태 배지, 원형 딜러/블라인드 마커, 액션 콜아웃

## 7. Component Stylings

- **에디토리얼 전용 헤더 (`SiteHeader`)**
  - `ArticleShell`에서 사용하며 기본 높이는 `--nav-height: 3.5rem`입니다. 하단에 `border-b border-line`으로 구분선을 둡니다.
  - 모바일에서는 테마·언어 전환 컨트롤과 소셜 링크를 숨기고 내비게이션을 오른쪽에 정렬합니다. 헤더는 기본 높이를 최소 높이로 유지하고 내비게이션이 여러 줄이면 함께 늘어납니다.
  - 내비게이션 링크(`HeaderLink`)는 비활성 상태에 `text-ink-muted`, 호버·활성 상태에 `text-ink`를 적용합니다. 글자 굵기는 유지하고 하단에 `2px` 밑줄을 표시합니다.
- **목록 행 (홈·블로그 목록·플레이 허브)**:
  - 항목 간 경계는 `border-t border-line`으로 통일합니다.
  - 호버 시 `hover:text-ink`로 글자를 강조하고 경계와 배경의 명도를 조금 바꿉니다.
- **마크다운 본문과 링크**:
  - 링크는 `text-decoration: underline`, `text-decoration-color: var(--line-strong)`, `text-underline-offset: 0.22em`을 기본으로 하고 호버 시 `text-decoration-color: currentColor`로 선명해집니다.
  - 제목 구분선은 `h2` 하단에만 둡니다(`h3`/`h4` 중복 선 금지).
  - 인용구(`blockquote`)는 `border-inline-start: 3px solid var(--line-strong)`과 `background-color: var(--panel)`을 사용합니다.
- **버튼 위계 (앱·폼 공통)**:
  - **Primary** (`베팅/레이즈`, `다음 핸드`, `방 만들기`, 활성 세그먼트)에 `bg-ink text-canvas`를 적용합니다.
  - **Secondary** (`체크/콜`, `새 매치`, 일반 버튼)에 `border border-control bg-elevated`를 적용합니다.
  - **Ghost** (`폴드`, 보조 제어)에 `border border-control bg-transparent text-ink-muted`를 적용합니다.
  - **High-Emphasis Special** (`올인`)에는 크림슨 테두리와 굵은 글자를 적용합니다(`border-danger bg-danger-surface text-danger`).
- **홀덤 상태 표시**에서 승리는 에메랄드, 현재 차례와 딜러, 팟은 앰버, 올인과 경고는 크림슨으로 강조합니다.
  - 툴바의 `힌트`와 `트래커`는 기본으로 켜 둡니다. 켜진 토글은 활성 세그먼트와 같이 `bg-ink text-canvas`로 배경색과 글자색을 반전합니다.
  - 팟 옆에 `프리플롭 -> 플롭 -> 턴 -> 리버 -> 쇼다운` 다섯 단계를 한 줄로 표시합니다. 현재 단계는 색을 반전하고 `aria-current="step"`으로 알립니다. 각 단계를 누르면 해당 용어 설명이 열립니다.
  - 용어 툴팁은 뷰포트에 고정하고(`fixed z-30`) 글자는 최소 12px로 표시합니다. 데스크톱에서는 용어 버튼이나 액션 버튼에 마우스를 올리거나 키보드로 포커스를 옮기면 설명이 열립니다. 용어 버튼을 탭하면 설명이 열린 채로 유지됩니다. 액션 버튼을 클릭하거나 탭하면 즉시 액션을 실행합니다.
  - 족보와 툴팁의 예시에서 족보를 결정하는 카드 칩에는 다크 모드에서 `dark:bg-canvas`를 적용합니다. 빨간 수트(`text-danger`)의 명도 대비는 약 `6.0:1`로 WCAG 2.1 AA 일반 텍스트 기준을 충족합니다.
- **2색 에디토리얼 플레잉 카드**는 두 테마 모두 흰색 카드 면에 수트를 단색으로 채웁니다.
  - 스페이드(♠)와 클럽(♣)은 먹색(`#14171f`), 하트(♥)와 다이아몬드(♦)는 크림슨(`--suit-red`, `#b81e2d`)을 씁니다.

## 8. Motion, Sound & Game Feel

- **반응 임계치**: 직접 조작(버튼·토글)은 `80ms` 이내 촉감 전환, UI 전환은 `160ms`, 카드·모달 등장은 `260ms` + `--ease-out` (`cubic-bezier(0.22, 1, 0.36, 1)`)을 사용합니다.
- **컬러·배경 동시 전환**: 반전 토글(세그먼트 등)은 반드시 `color`와 `background-color`를 같은 시간으로 전환해 흰 글자 깜박임을 방지합니다.
- **홀덤 쇼다운**에서는 새로 공개되는 상대의 홀 카드를 좌석별·카드별로 시차를 두고 3D로 뒤집습니다(`rotateY(180deg) -> rotateY(0deg)`). 한 장당 `slow 420ms`, `normal 340ms`, `fast 220ms`가 걸리며, 각 카드를 뒤집기 시작할 때 카드 소리를 냅니다.
  - 올인 시에는 상대의 홀 카드를 모두 뒤집은 뒤 남은 보드 카드를 차례로 펼칩니다. 세 가지 속도 모두 마지막 카드를 다 펼친 뒤에 승리 카드를 들어 올립니다. 이때 결과 요약을 표시하고 정산음을 재생합니다.
  - `prefers-reduced-motion: reduce`에서는 카드 앞면과 결과를 즉시 보여 줍니다. 홀 카드를 뒤집는 소리는 생략하고 보드 카드 소리와 정산음은 화면에 맞춰 지연 없이 재생합니다.
- **모션 감소**는 Tailwind CSS의 기본 변형인 `motion-reduce:`로 처리합니다. CSS에서는 `@variant motion-reduce`를 사용합니다. 사용자가 모션 감소를 설정하면 비필수 애니메이션과 전환을 모두 끄고 선택이나 승리를 강조하는 최종 상태는 유지합니다.
- **절제된 오디오**: 게임 앱은 외부 음원 없이 Web Audio API로 합성하며, 첫 사용자 입력 후에만 활성화하고 즉시 음소거(`M`)할 수 있어야 합니다.

## 9. Responsive Behavior, Accessibility & Agent Prompt Guide

- **반응형 변형**은 Tailwind CSS v4의 기본 브레이크포인트만 사용합니다. 뷰포트 너비에 따라 `max-sm:`(`< 40rem`), `max-md:`(`< 48rem`), `max-lg:`(`< 64rem`), `max-xl:`(`< 80rem`)을 적용합니다.
  - 본문 `45rem`, 좌우 패딩 합계 `2rem`, 양쪽 여백 합계 `32rem`을 더하면 `79rem`입니다. `xl` 기준인 `80rem`에서는 `1rem`의 여유가 있습니다.
  - 뷰포트 너비가 `80rem` 이상이면 오른쪽 여백에 데스크톱 목차를, 그 미만이면 본문 위에 접이식 목차를 표시합니다. 목차 스크립트는 `max-xl:`과 같은 조건인 `matchMedia("(width < 80rem)")`을 사용합니다.
  - 브라우저 기본 글꼴 크기가 `16px`이면 `1280px` 이상에서 데스크톱 목차를, `1279px` 이하에서 접이식 목차를 표시합니다. 기본 글꼴 크기가 `20px`이면 `1600px` 미만에서 접이식 목차를 표시합니다.
- **다크 모드**에서는 시맨틱 색상이 자동으로 바뀝니다. `[data-theme="dark"]` 요소와 그 하위 요소에만 적용할 추가 스타일은 `dark:` 변형으로 지정합니다.
- **터치 타겟**: 모바일 인터랙티브 컨트롤은 최소 `44×44px` 이상을 보장합니다.
  - 모바일 홀덤의 작은 용어 버튼은 화면 배치를 유지하면서 `::after` 가상 요소로 터치 영역을 가로세로 각각 44px 이상으로 넓힙니다.
- **전역 포커스 링 (WCAG 2.2 Focus Appearance)**: `tokens.css`에 `:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: var(--radius-xs); }`를 전역 선언하고 어떤 컴포넌트도 대체 표시 없이 `outline: none`으로 숨기지 않습니다.
  - 뷰포트 경계에서 포커스 링이 잘리지 않도록 헤더 링크에는 `outline-offset: -3px`, 모바일 앱 헤더의 선택 상자 레이블에는 `outline-offset: -2px`를 적용해 링을 안쪽에 그립니다.

### Do's and Don'ts (에이전트 체크리스트)

- **Do**: 새 페이지·컴포넌트 작성 전 `DESIGN.md`와 `src/shell/styles/tokens.css`의 시맨틱 토큰을 먼저 재사용합니다.
- 게임과 도구 앱은 `src/shell/`을 직접 import하지 않고 공용 토큰에 연결된 Tailwind CSS v4 유틸리티 클래스를 사용합니다.
- **Don't**: 파란색 강조(`#3b82f6` 등), 카지노 원색, 임의의 `box-shadow`, `font-style: italic` 한글, `font-weight` 호버 점프, `AppBar` 같은 중복 헤더를 추가하지 않습니다.
- 외부 웹폰트 CDN이나 무거운 런타임 CSS 프레임워크를 도입하지 않습니다.
