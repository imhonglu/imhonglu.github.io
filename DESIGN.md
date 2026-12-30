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
    caution: "#e8ad54"
    caution-surface: "#3c3020"
    danger: "#eb6b78"
    danger-surface: "#3c2023"
    suit-red: "#b81e2d"
typography:
  sans: '"Pretendard Variable", "Pretendard", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", Roboto, "Noto Sans KR", "Malgun Gothic", sans-serif'
  scale:
    xs: "0.75rem"
    sm: "0.875rem" # text-sm (h6)
    base: "1rem" # text-base (h5)
    h4: "1.0625rem" # --text-h4
    xl: "1.25rem" # text-xl (h3)
    2xl: "1.5rem" # text-2xl (h2)
    h1: "clamp(1.75rem, 3.2vw, 2.25rem)" # --text-h1
  leading:
    tight: 1.25
    body: 1.7
    code: 1.65
layout:
  nav-height: "3.5rem" # h-14 (CSS 변수 없음)
  app-bar-height: "3rem" # :root --app-bar-height
  content-width: "45rem" # :root --content-width
  aside-width: "16rem" # w-64 (CSS 변수 없음)
  app-width: "88rem" # max-w-352 (CSS 변수 없음)
  breakpoints:
    sm: "40rem"
    md: "48rem"
    lg: "64rem"
    xl: "80rem"
motion:
  ease-out: "cubic-bezier(0.22, 1, 0.36, 1)"
  fast: "80ms"
  normal: "160ms"
  slow: "260ms"
---

<!-- cspell:words Malgun Noto Segoe Unicons -->

# Design System (`DESIGN.md`)

`imhonglu.github.io`의 블로그, 허브, 인터랙티브 웹 앱(게임·유틸리티) 전체가 공유하는 단일 디자인 기준점입니다. 실제 CSS 토큰 정본은 `src/shell/styles/tokens.css`에 둡니다.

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

`@theme static`은 `--font-sans`, 두 제목 크기 `--text-h1`과 `--text-h4`, `--ease-out`을 유틸리티 사용 여부와 관계없이 출력합니다. `@theme inline`은 색상과 그림자 변수만 유틸리티에 연결합니다. 레이아웃에는 별칭 없이 Tailwind 기본 크기 유틸리티(`h-14`, `w-64`, `max-w-352`)나 `:root` 변수를 직접 사용합니다. 모서리 반경과 고정폭 글꼴은 Tailwind CSS v4 기본 테마를 따릅니다.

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
| 에메랄드  | `--canvas`   | `--positive`                        | 승리 표시                    |
| 앰버      | `--caution`  | `--caution-surface`                 | 현재 차례, 딜러, 팟          |
| 크림슨    | `--danger`   | `--danger-surface`                  | 올인, 경고                   |
| 크림슨    | `--danger`   | `--canvas`, `--panel`, `--elevated` | 테마 표면의 하트, 다이아몬드 |
| 수트 레드 | `--suit-red` | 흰색 카드 면(`#ffffff`, `#f4f5f7`)  | 하트, 다이아몬드             |

승리 표시에는 `bg-positive text-canvas`를 적용합니다. 승리한 좌석과 카드의 테두리, 획득한 칩 수와 승리 요약의 글자에는 `--positive`를 씁니다.

라이트와 다크에서 세 상태색과 `--canvas`, `--panel`, `--elevated` 사이의 대비는 `4.78:1~9.15:1`입니다. 앰버와 크림슨은 각각의 전용 배경에서도 WCAG 2.1 AA 일반 텍스트 기준(`4.5:1`)을 충족합니다.

`--suit-red`는 흰색 카드 면에만 씁니다. 덱 트래커의 아웃 칩이나 수트 밀도처럼 테마 표면에 표시하는 빨간 수트 텍스트에는 `--danger`(`text-danger`)를 씁니다. 다크 모드에서 빨간 수트의 명도 대비는 `--canvas`에서 `6.00:1`, `--panel`에서 `5.42:1`, `--elevated`에서 `4.78:1`입니다.

## 3. Typography Rules

한글(네모꼴 밀도)과 영문(가변 선형)이 섞여도 줄 리듬이 깨지지 않도록 `rem` 기반 고정 스케일과 명시적 행간·자간을 사용합니다.

- **글꼴 스택 (외부 폰트 CDN 무의존)**:
  - `--font-sans`는 기기에 설치된 `Pretendard Variable`과 `Pretendard`를 차례로 적용합니다. 두 글꼴을 모두 사용할 수 없으면 운영체제의 기본 글꼴을 사용합니다.
  - 코드 블록, 인라인 코드, 방 코드, 진단 로그에는 `font-mono`로 Tailwind CSS v4의 기본 고정폭 글꼴 스택을 적용합니다.
- **타이포그래피 스케일**

대제목·중제목·소제목은 시각적 크기 등급입니다. 이 등급은 문서의 HTML 헤딩 단계를 결정하지 않습니다. 헤딩 요소는 문서 구조에 따라 선택합니다.

| 역할             | 유틸리티    | 크기                             | 굵기                        | 행간   | 자간                            | 적용 예와 비고                                               |
| ---------------- | ----------- | -------------------------------- | --------------------------- | ------ | ------------------------------- | ------------------------------------------------------------ |
| 페이지·글 제목   | `text-h1`   | `clamp(1.75rem, 3.2vw, 2.25rem)` | `700`                       | `1.22` | `-0.03em`                       | 페이지·글 `h1`, `text-wrap: balance`, `word-break: keep-all` |
| 대제목           | `text-2xl`  | `1.5rem`                         | `600`                       | `1.28` | `-0.025em`                      | 본문 `h2` 하단 1px 구분선, 404 언어별 제목                   |
| 중제목           | `text-xl`   | `1.25rem`                        | `600`                       | `1.32` | `-0.02em`                       | 글 하위 절 `h3`, 앱 모달·P2P 카드 제목                       |
| 소제목           | `text-h4`   | `1.0625rem`                      | `600`                       | `1.35` | `-0.015em`                      | 홈 섹션 제목 `h2`, 글 `h4`                                   |
| 앱·브랜드 제목   | `text-base` | `1rem`                           | `700`                       | `1.25` | `-0.02em`                       | `SiteHeader` 브랜드 링크, `AppShell` 상단 바 `h1`            |
| 목록 항목 제목   | `text-base` | `1rem`                           | `600`                       | `1.5`  | `-0.01em`                       | 홈·블로그 목록·게임 허브 항목 제목                           |
| 하위 제목 (`h5`) | `text-base` | `1rem`                           | `600`                       | `1.25` | `-0.02em`                       |                                                              |
| 하위 제목 (`h6`) | `text-sm`   | `0.875rem`                       | `600`                       | `1.25` | `-0.02em`                       |                                                              |
| 본문 (`body`)    | `text-base` | `1rem` (문서 모바일 `0.9375rem`) | `400`                       | `1.7`  | `-0.01em`                       | `text-wrap: pretty`, 최대 독서 폭 `45rem`                    |
| 보조 UI·메타     | `text-sm`   | `0.875rem`                       | `400/500` (활성 목차 `600`) | `1.5`  | `0`                             | 날짜, 요약, 목차, 푸터, 선택기                               |
| 마이크로 레이블  | `text-xs`   | `0.75rem`                        | `500/600`                   | `1.4`  | `0.02em` (영문 대문자 `0.08em`) | 분류 배지, 단축키, 스트리트 레이블                           |

- **숫자 및 한글 규칙**:
  - 날짜, 핸드 번호, 블라인드, 칩 스택, 팟 금액에는 반드시 `font-variant-numeric: tabular-nums`를 적용합니다.
  - 한글 메타데이터·날짜에 `font-style: italic`을 쓰지 않습니다.
  - 제목과 짧은 소개 문단에는 `word-break: keep-all`을 적용해 어절 중간 줄바꿈을 막습니다.

### 앱 UI 타이포그래피 규칙

- 앱 본문과 일반 UI 텍스트에는 `text-base`(16px), `text-sm`(14px), `text-xs`(12px)만 씁니다. **최소 글자 크기는 12px(`text-xs`)입니다.**
- `0.8125rem`, `0.72rem`, `0.7rem`, `0.6875rem`, `0.625rem` 같은 임의 크기와 `font-[750]` 같은 임의 굵기는 쓰지 않습니다.
- 홀덤 앱 루트(`.holdem-app`)에는 `text-sm leading-snug tracking-normal tabular-nums`를 기본으로 적용합니다. 문서 본문의 자간(`-0.01em`)은 상속하지 않습니다.

홀덤에서는 다음 요소에 게임 전용 규칙을 적용합니다.

| 요소                                                         | 타이포그래피                                                                                                              |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| 패널 제목(덱 트래커·진행 기록·로비 참가자·툴팁·용어집 그룹)  | `text-sm leading-snug font-bold`                                                                                          |
| 팟 금액                                                      | `text-2xl/tight`(모바일 `max-sm:text-lg/tight`)                                                                           |
| 모달·P2P 카드 제목                                           | `text-xl leading-[1.32] font-semibold tracking-[-0.02em]`                                                                 |
| 로비 방 코드                                                 | `font-mono text-h1 leading-tight font-bold tracking-widest`                                                               |
| 경기 중 방 코드 배지                                         | `font-mono text-xs font-bold tracking-widest`                                                                             |
| 진행 기록 항목                                               | `text-xs/[1.4]`                                                                                                           |
| 포지션 마커(딜러 정원·블라인드 캡슐)                         | `text-xs leading-none font-bold`                                                                                          |
| 문자 카드 칩                                                 | `text-xs leading-none font-semibold`                                                                                      |
| 올인·베팅/레이즈 주 액션 버튼, 최상위 족보 배지, 올인 콜아웃 | `font-extrabold` 허용                                                                                                     |
| 트럼프 카드 면                                               | 트럼프 카드 면에만 카드 크기에 따라 글자 크기를 조절할 수 있습니다. 굵기와 행간은 `font-bold leading-[1.1]`로 고정합니다. |

## 4. Layout Principles & Spacing Scale

- **여백의 기본 단위**는 `0.25rem`(루트 글꼴 크기 `16px` 기준 `4px`)입니다. 여백은 이 단위의 배수로 맞추되, 버튼 패딩을 다듬거나 테두리 두께를 보정할 때는 더 작은 단위로 조절할 수 있습니다.
- 레이아웃 치수 중 `calc()`에 쓰는 `--app-bar-height`와 `--content-width`만 `:root`에 정의합니다.
- **문서 레이아웃 (`ArticleShell`)**:
  - 본문 최대 폭은 `--content-width: 45rem`(한영 혼용 약 65ch)입니다. 목차 사이드바는 `w-64 flex-none`(80rem 미만 `max-xl:w-full`)으로 폭을 `16rem`에 맞춥니다.
  - 홈·블로그 목록·글 본문·게임 허브 모두 **좌측 정렬 에디토리얼 축**을 유지합니다(글 제목만 따로 가운데 정렬하지 않음).
- **앱 레이아웃 (`AppShell`)**:
  - 전용 상단 바에는 `h-(--app-bar-height)`를 적용해 높이를 `3rem`(48px)으로 맞춥니다. 상단 바의 앱 제목은 페이지의 유일한 `h1`이며, `text-base leading-tight font-bold tracking-[-0.02em]`(`16px/700`)을 적용합니다.
  - 앱 스테이지의 최소 높이는 `calc(100dvh - var(--app-bar-height))`입니다. 스테이지 안에서는 `max-w-352`로 앱 콘텐츠의 최대 폭을 `88rem`으로 제한합니다.
  - 데스크톱 게임 워크스페이스는 왼쪽에 게임 테이블을, 오른쪽에 사이드 레일을 배치하는 2컬럼 구조를 사용합니다.

## 5. Depth, Elevation & Borders

- 헤더·푸터·목록·섹션은 `border-line` 색상의 1px 구분선으로 나눕니다.
- 배경(`--canvas`), 보조 표면(`--panel`), 강조 카드(`--elevated`)의 세 단계로 깊이를 표현합니다.
- 표면 위에 떠 있는 트럼프 카드에는 `shadow-card`(`--card-shadow`), 모달 패널과 툴팁에는 `shadow-modal`(`--modal-shadow`)을 적용합니다. 모달 뒤의 오버레이에는 반투명 배경과 블러(`backdrop-blur-xs`)를 적용합니다.

## 6. Shapes & Geometry

모서리 반경은 Tailwind CSS v4의 기본 곡률 스케일을 따릅니다. 별도의 `--radius-*` 토큰은 선언하지 않습니다. 아래 `rem` 값은 루트 글꼴 크기 `16px`을 기준으로 픽셀로 환산했습니다.

- `rounded-sm` (`0.25rem`, `4px`)은 인라인 `code`, 키캡, 카드 칩, 기본 포커스 링, 세그먼트 버튼과 단계 표시기의 각 항목에 사용합니다.
- `rounded-md` (`0.375rem`, `6px`)는 트럼프 카드, 툴팁 배지, 안내 배너, 규칙 탭, 참가자 행, 홈·게임 허브 목록 행의 호버 영역에 사용합니다. 인용구는 `rounded-e-md`로 끝 모서리에만 같은 반경을 적용합니다.
- `rounded-lg` (`0.5rem`, `8px`)는 버튼, 입력창, 코드 블록(`pre`), 본문 이미지, 모바일 목차 토글, 툴팁, 세그먼트 트랙과 단계 표시기 외곽에 사용합니다.
- `rounded-2xl` (`1rem`, `16px`)은 게임 테이블 매트, 패널, 좌석, 모달 카드, P2P 카드, 히어로 이미지에 사용합니다.
- `rounded-full` (`calc(infinity * 1px)`)은 한 줄로 표시하는 상태·용어·분류 배지, 원형 딜러·캡슐형 블라인드 마커, 액션 콜아웃에 사용합니다. 여러 항목을 감싸는 스위치, 트랙, 단계 표시기에는 사용하지 않습니다.
- **동심 곡률(Concentric Curvature) 원칙**
  - 트랙과 선택된 항목의 모서리가 같은 중심을 갖도록 `R_outer = R_inner + padding + border`를 따릅니다.
  - 모드·인원·속도를 선택하는 테두리 없는 세그먼트 트랙에는 `rounded-lg p-1`을, 선택된 항목에는 `rounded-sm`을 적용합니다(`0.5rem = 0.25rem + 0.25rem`).
  - 테두리가 있는 진행 단계 표시기에는 `rounded-lg border p-[calc(0.25rem-1px)]`를, 선택된 항목에는 `rounded-sm`을 적용합니다. 패딩에서 테두리 두께를 빼면 루트 글꼴 크기가 바뀌어도 `0.5rem = 0.25rem + (0.25rem - 1px) + 1px` 관계가 유지됩니다. 루트 글꼴 크기가 `16px`이면 `8px = 4px + 3px + 1px`, `20px`이면 `10px = 5px + 4px + 1px`입니다.
  - 대형 패널(`rounded-2xl`) 안의 독립 버튼과 태그는 패널 모서리에 직접 맞닿지 않으므로 각 역할에 맞는 곡률을 유지합니다.

## 7. Component Stylings

- **에디토리얼 전용 헤더 (`SiteHeader`)**
  - `ArticleShell`에서 사용하며 `h-14`로 기본 높이를 `3.5rem`으로 정합니다. 하단에 `border-b border-line`으로 구분선을 둡니다.
  - 사이트 브랜드는 문서 첫 헤딩을 차지하지 않도록 일반 링크 컨테이너로 두고 `text-base leading-tight font-bold tracking-[-0.02em]`를 적용합니다.
  - 모바일에서는 테마·언어 전환 컨트롤과 소셜 링크를 숨기고 내비게이션을 오른쪽에 정렬합니다. 헤더에 `max-md:h-auto max-md:min-h-14`를 적용해 `3.5rem`을 최소 높이로 둡니다. 내비게이션이 여러 줄이면 헤더도 함께 늘어납니다.
  - 내비게이션 링크(`HeaderLink`)는 비활성 상태에 `text-ink-muted`, 호버·활성 상태에 `text-ink`를 적용합니다. 글자 굵기는 유지하고 하단에 `2px` 밑줄을 표시합니다.
- **목록 행의 구분선과 호버 효과**
  - 홈에서는 `divide-y divide-line`으로 행을 나누고 각 행 전체를 링크로 만듭니다. 호버 시 `hover:bg-panel`로 행의 배경색을 바꿉니다.
  - 블로그 목록에서는 각 행에 `border-t border-line`을 적용하고 호버 시 `hover:border-line-strong`으로 구분선을 강조합니다.
  - 게임 허브에서는 각 행에 `border-t border-line`을 적용하고 홈과 같이 행 전체를 링크로 만듭니다. 행에 마우스를 올리면 `hover:bg-panel`로 행의 배경을 강조하고 `group-hover:decoration-current`로 ‘열기’ 문구의 밑줄을 글자색에 맞춰 선명하게 표시합니다.
- **마크다운 본문과 링크**:
  - 링크는 `text-decoration: underline`, `text-decoration-color: var(--control)`, `text-underline-offset: 0.22em`을 기본으로 하고 호버 시 `text-decoration-color: currentColor`로 선명해집니다.
  - 제목 구분선은 `h2` 하단에만 둡니다(`h3`/`h4` 중복 선 금지).
  - 인용구(`blockquote`)는 `border-inline-start: 3px solid var(--line-strong)`과 `background-color: var(--panel)`을 사용합니다.
- **버튼 위계 (앱·폼 공통)**:
  - **Primary** (`베팅/레이즈`, `다음 핸드`, `방 만들기`, 활성 세그먼트)에 `bg-ink text-canvas`를 적용합니다.
  - **Secondary** (`새 매치`, 일반 버튼)에 `border border-control bg-elevated`를 적용합니다.
  - 솔로 플레이에서 탈락한 뒤 새 매치를 시작할 수 있으면 `다시 하기`를 **Primary**로, `다음 핸드`를 **Secondary**로 표시합니다.
  - **Ghost** (보조 제어)에 `border border-control bg-transparent text-ink-muted`를 적용합니다.
  - **홀덤 액션 버튼**은 3단계로 구분합니다. 모바일에서는 `min-w-11`로 최소 너비 `44px`을 확보합니다.
    - `폴드`는 `border-dashed border-line-strong bg-transparent`로 테두리를 옅은 점선으로 표시합니다.
    - `체크/콜`은 `border-[1.5px] border-ink bg-elevated font-bold`로 테두리와 글자를 강조합니다.
    - `베팅/레이즈`는 **Primary**에 `flex-[1.35] font-extrabold`를 더해 버튼을 넓히고 글자를 더 굵게 표시합니다.
  - 다이얼로그 닫기에만 **무테 고스트 아이콘 버튼**(`rounded-lg border-transparent bg-transparent text-ink-muted hover:bg-panel hover:text-ink`)을 씁니다. `44×44px` 터치 영역 중앙에 `20px` 크기의 `×` SVG를 놓고 `aria-label`에 `닫기`처럼 문자 `X`가 아닌 행동을 적습니다.
  - **High-Emphasis Special** (`올인`)에는 단일 `2px` 크림슨 테두리와 강조 배경, 굵은 글자(`border-2 border-danger bg-danger-surface text-danger`)를 적용합니다. 이중 inset 그림자는 쓰지 않습니다. 호버 시 `bg-danger text-canvas`로 바꿉니다.
  - **위험 확인 실행 버튼**(`방 닫고 나가기` 등)은 크림슨으로 채웁니다(`border-danger bg-danger text-canvas`). 호버 시 임의의 `box-shadow`를 추가하지 않고 표면의 명도만 바꿉니다.
- **홀덤 상태 표시**에서 승리는 에메랄드, 현재 차례와 딜러, 팟은 앰버, 올인과 경고는 크림슨으로 강조합니다.
  - 툴바 왼쪽에는 모드 전환 버튼을, 오른쪽에는 소리, 설정, 규칙 버튼을 둡니다. `sm` 이상에서는 모드 전환 버튼 옆에 솔로 인원 선택기와 `새 매치` 버튼을 둡니다.
  - 화면 크기와 관계없이 오른쪽 소리·설정·규칙 버튼은 모두 `44×44px` 아이콘 전용 버튼으로 표시합니다. 각 버튼의 이름과 소리의 현재 상태는 `aria-label`, `sr-only` 텍스트, `title` 툴팁으로 알립니다.
  - 소리는 기본으로 켜 둡니다. 켜짐(`aria-pressed="true"`) 상태에서는 일반 툴바 표면에 먹색 `volume` 아이콘을 표시합니다(`border-control bg-elevated text-ink`). 음소거(`aria-pressed="false"`) 상태에서는 표면을 한 톤 낮추고 `volume-mute` 아이콘을 표시합니다(`border-line bg-panel text-ink-muted`).
  - 셸과 공유하는 **Unicons Line** 아이콘은 툴바에서 `16×16px`, 다이얼로그 닫기 버튼에서 `20×20px`로 표시합니다. SVG에 `fill="currentColor"`를 적용해 버튼의 글자색을 따릅니다.
  - `설정` 버튼으로 여닫는 팝오버에는 `rounded-2xl border-line-strong bg-elevated shadow-modal`을 적용합니다. `힌트`와 `트래커`를 한 그룹으로 묶고 그 아래에 진행 속도 선택기를 둡니다.
  - `sm` 미만에서는 솔로 인원 선택기(`2P/4P/6P`)와 `새 매치` 버튼을 `설정` 팝오버 상단의 `매치` 그룹으로 옮깁니다. 인원을 바꾸거나 `새 매치`를 누르면 팝오버를 닫고 `설정` 버튼으로 포커스를 되돌립니다. P2P 모드에서는 `매치` 그룹을 숨깁니다.
  - `힌트`와 `트래커`는 기본으로 켜 둡니다. 켜진 토글은 활성 세그먼트와 같이 `bg-ink text-canvas`로 배경색과 글자색을 반전합니다.
  - 테이블 첫 행(`.holdem-table-meta`)에는 인원 수, 핸드 번호, 블라인드를 가운데 정렬해 표시합니다(`2P · 핸드 #1 · 블라인드 10/20`). 그 아래에 상대 좌석을 둡니다. 블라인드를 누르면 용어 설명이 열립니다.
  - 좌석 헤더에서 딜러(`D`)는 정원(`size-5.5`, 모바일 `max-sm:size-5`)으로 표시합니다. 두 글자 블라인드(`SB`·`BB`)는 글자 크기를 유지하고 좌우에 여백을 둔 캡슐 배지(`h-5.5 min-w-5.5 px-1.5`, 모바일 `max-sm:h-5 max-sm:min-w-5`)로 표시합니다.
  - `프리플롭 -> 플롭 -> 턴 -> 리버 -> 쇼다운` 다섯 단계는 한 줄에 표시하고, 공간이 부족하면 팟을 다음 줄로 넘깁니다. 현재 단계는 색을 반전하고 `aria-current="step"`으로 알립니다. 각 단계를 누르면 해당 용어 설명이 열립니다. `sm` 미만에서는 9절의 모바일 홀덤 규칙을 따릅니다.
  - 용어 툴팁은 뷰포트에 고정하고(`fixed z-30`) 글자는 최소 12px로 표시합니다. 데스크톱에서는 용어 버튼이나 액션 버튼에 마우스를 올리거나 키보드로 포커스를 옮기면 설명이 열립니다. 용어 버튼을 탭하면 설명이 열린 채로 유지됩니다. 액션 버튼을 클릭하거나 탭하면 즉시 액션을 실행합니다.
  - 족보와 툴팁의 예시에서 족보를 결정하는 카드 칩에는 다크 모드에서 `dark:bg-canvas`를 적용합니다. 빨간 수트(`text-danger`)의 명도 대비는 약 `6.0:1`로 WCAG 2.1 AA 일반 텍스트 기준을 충족합니다.
- **덱 트래커**에서는 앰버와 에메랄드 상태 표시가 눈에 띄도록 확률을 모노톤으로 표시하고 명도와 굵기로 구분합니다.
  - 요약 카드(`px-2.5 py-1.5`)의 아웃 용어 버튼 안에서 아웃 수(`text-xs font-medium text-ink-muted`)와 확률(`text-sm font-bold text-ink`)을 같은 기준선에 나란히 놓습니다. 리버 확정이나 추가 아웃 없음 문구에는 `font-semibold text-ink-muted`를 적용합니다.
  - 확률 막대의 전체 트랙은 `h-1.5 bg-line/70`으로 표시합니다. 확률이 25% 이상이면 `bg-ink`, 그보다 낮으면 `bg-ink-muted`로 채웁니다.
  - 데스크톱에서는 하단 칩이 잘리지 않도록 드로우 목록 높이를 `lg:h-46`으로 고정합니다. 모바일에서는 내용에 맞춰 늘리고(`max-lg:h-auto max-lg:max-h-56`) 최대 높이를 넘으면 목록 안에서 스크롤합니다.
  - 아웃 칩에는 `border-line-strong/80 px-1.5 py-0.5`를 적용합니다. 하단의 `무늬별 남은 카드` 소제목에 용어 툴팁을 연결하고 그 아래에 내 카드 2장과 공용 카드를 제외한 나머지 카드의 무늬별 장수를 네 칸(`rounded-md bg-panel py-1 font-semibold`)에 나눠 표시합니다. 빨간 수트에는 `text-danger`, 검은 수트에는 `text-ink`를 씁니다.
- **진행 기록** 헤더 오른쪽에는 현재 핸드의 전체 행동 건수를 표시하고 목록에는 최근 행동을 최대 12건까지 최신순으로 보여 줍니다.
  - 각 행은 스트리트 미니 배지(`rounded-sm bg-panel text-xs font-medium`), 플레이어 이름, 행동 순으로 배치합니다. 내 이름은 `font-semibold text-ink`로 표시합니다. 모든 행의 왼쪽 여백을 `ps-2.5`로 맞춰 열을 정렬합니다.
  - 같은 핸드에 새 행동이 추가되면 최신 행에 `bg-panel/80` 배경을 적용합니다. 목록 구분선(`divide-y divide-line/60`)과 겹치지 않도록 행 왼쪽 안쪽에 앰버 세로 막대(`before:w-0.5 before:rounded-full before:bg-caution`)를 둡니다. 최신 행의 스트리트 미니 배지에는 `border-line/80 bg-elevated`를 적용해 행 배경과 구분합니다.
  - 올인은 `font-bold text-danger`, 베팅·레이즈는 `font-bold text-ink`, 콜·체크는 `font-medium text-ink`로 표시합니다. 폴드 문구는 WCAG AA 명도 대비를 확보하도록 `text-ink-muted`를 쓰고 기본 굵기로 다른 행동과 구분합니다.
  - `lg` 이상에서는 사이드 레일(`.holdem-rail`)에 `lg:h-0 lg:min-h-full`을 적용해 메인 테이블 높이에 맞춥니다. 진행 기록 패널과 목록(`lg:min-h-0 lg:flex-1 lg:max-h-none`)은 남은 높이를 채웁니다. 기록이 늘어나도 테이블 높이와 액션 도크 위치가 바뀌지 않도록 목록 안에서 스크롤합니다. 그보다 좁은 화면에서는 목록 높이를 `min-h-25 max-h-56`으로 제한합니다.
- **홀덤 테이블과 액션 도크**는 내 패와 지금 할 일을 먼저 읽을 수 있게 배치합니다.
  - 상대 좌석은 원형 테이블의 위쪽 가장자리를 따라 아치형으로 배치하고 홀 카드는 부채꼴로 겹칩니다. `md` 미만에서는 좌석 간 높이 차를 작게 두고 `md` 이상에서는 높이 차를 키워 아치를 뚜렷하게 만듭니다.
  - 내 좌석은 히어로 패 트레이로 구성합니다. 족보 배지는 4단계 티어로 강조하고 옆의 5칸 핍으로 패의 강도를 표시합니다.
  - 내 차례에는 테이블 프레임(`.holdem-table--your-turn`)을 `border-caution inset-ring-2 inset-ring-caution/25`로 강조합니다. `md` 이상에서는 안쪽 타원형 레일도 `md:before:border-caution/50`으로 밝힙니다.
  - 액션 도크는 내 차례에 `border-caution ring-2 ring-caution/20`으로 점등하고, 상대 차례를 기다릴 때는 `border-line bg-panel/80`으로 낮춥니다. 정산 후에는 기본 표면으로 되돌립니다.
  - 각 좌석의 마지막 액션은 현재 스트리트가 끝날 때까지 콜아웃으로 남겨 둡니다.
- **2색 에디토리얼 플레잉 카드**는 두 테마 모두 흰색 카드 면에 수트를 단색으로 채웁니다.
  - 스페이드(♠)와 클럽(♣)은 먹색(`#14171f`), 하트(♥)와 다이아몬드(♦)는 크림슨(`--suit-red`, `#b81e2d`)을 씁니다.

## 8. Motion, Sound & Game Feel

- **전환 시간**은 버튼·토글을 누를 때 `80ms` 이내, 일반 UI 전환에 `160ms`, 카드와 테이블 오버레이가 나타날 때 `260ms`로 설정합니다. 등장 효과에는 `--ease-out`(`cubic-bezier(0.22, 1, 0.36, 1)`)을 사용합니다.
- **모달 패널**에는 `shadow-modal`을 적용합니다. 반투명 배경과 블러를 적용한 모달 오버레이는 `160ms` 동안 불투명도를 높여 표시합니다.
- **컬러·배경 동시 전환**: 반전 토글(세그먼트 등)은 반드시 `color`와 `background-color`를 같은 시간으로 전환해 흰 글자 깜박임을 방지합니다.
- **홀덤 액션·카드 공개 연출**은 모두 `motion-safe:`에서만 한 번씩 재생합니다.
  - 같은 핸드의 기록에 새 행동이 추가되면 `latestAction`에 해당하는 좌석에서만 액션을 연출합니다. 내 좌석은 위쪽(`up`), 상대 좌석은 아래쪽(`down`)으로 카드와 칩을 움직입니다.
  - 폴드하면 홀 카드를 던지고(`holdem-card-muck-*`), 체크하면 홀 카드 영역을 두 번 가볍게 두드립니다(`holdem-check-tap`).
  - 현재 스트리트의 베팅 금액이 표시될 때 콜·베팅·레이즈는 칩을 내밀고(`holdem-chip-toss-*`), 올인은 칩을 더 멀리 밀어 넣는 쇼브(`holdem-chip-shove-*`)로 표현합니다.
  - 쇼다운에서는 새로 공개되는 상대 홀 카드를 좌석별·카드별로 시차를 두고 3D로 뒤집습니다(`holdem-card-flip`). `rotateY(180deg)`에서 `rotateY(0deg)`로 회전하는 중간에 카드를 `6px` 들어 올리고 `1.08`배로 확대합니다. 한 장당 `slow 420ms`, `normal 340ms`, `fast 220ms`가 걸리며, 각 카드를 뒤집기 시작할 때 카드 소리를 냅니다.
  - 올인 시에는 상대의 홀 카드를 모두 뒤집은 뒤 남은 보드 카드를 차례로 펼칩니다. 세 가지 속도 모두 마지막 카드를 다 펼친 뒤에 승리 카드를 들어 올립니다. 이때 결과 요약을 표시하고 정산음을 재생합니다.
  - 히어로의 홀 카드는 위로, 상대의 홀 카드는 아래로 밀어 보드 중앙에서 비교할 수 있게 합니다. 패배한 좌석의 홀 카드는 정산 시점(`--settle-delay`)에 맞춰 채도와 불투명도를 낮춥니다.
  - `prefers-reduced-motion: reduce`에서는 카드 앞면과 결과를 즉시 보여 줍니다. 홀 카드를 뒤집는 소리는 생략하고 보드 카드 소리와 정산음은 화면에 맞춰 지연 없이 재생합니다.
- **홀덤 외곽 비네트**는 뷰포트 가장자리에만 옅은 방사형 그라디언트를 깔아 중앙의 카드와 글자를 가리지 않습니다.
  - 내 차례에는 테이블 프레임이 돋보이도록 앰버 비네트(`var(--caution) 14%`)를 `opacity-35`로 옅게 유지합니다. 핸드 승리와 매치 우승은 해당 상태가 끝날 때까지 옅은 에메랄드로 표시합니다. 올인과 참가 패배는 크림슨으로 한 번만 짧게 표시합니다. 폴드했거나 관전 중인 핸드의 정산에는 표시하지 않습니다.
  - 승패 비네트는 승리 카드, 결과 요약, 정산음과 같은 시점에 시작합니다.
  - 비네트는 `.holdem-app`의 첫 자식으로 두고 `fixed z-10 pointer-events-none`과 `aria-hidden="true"`를 적용합니다. 툴바보다 먼저 배치해 같은 `z-10`의 설정 팝오버 아래에 표시합니다. 규칙 모달(`z-20`)이나 대기실이 열리면 숨깁니다.
  - 모션 감소 설정에서는 올인과 패배 비네트를 생략하고 내 차례와 승리는 움직임 없이 표시합니다.
- **모션 감소**는 Tailwind CSS의 기본 변형인 `motion-reduce:`로 처리합니다. CSS에서는 `@variant motion-reduce`를 사용합니다. 사용자가 모션 감소를 설정하면 비필수 애니메이션과 전환을 모두 끄고 선택이나 승리를 강조하는 최종 상태는 유지합니다.
- **절제된 오디오**: 게임 앱은 외부 음원 없이 Web Audio API로 합성하며, 첫 사용자 입력 후에만 활성화하고 즉시 음소거(`M`)할 수 있어야 합니다.
  - 홀덤은 기본으로 소리를 켜 둡니다. `AudioContext`가 멈춰 있으면 이전 `resume()` 요청이 끝나지 않았더라도 사용자 입력이 있을 때마다 재개를 시도해야 합니다.
  - 재개를 기다리는 동안 대기열에 최근 효과음 요청을 최대 24개까지 보관합니다. 재개 시 단조 시계로 측정한 대기 시간이 `250ms` 이하인 효과음만 요청 순서대로 한 번씩 재생합니다. `playDeal`과 `playShowdown`은 화면 연출과 맞추기 위해 예약한 지연 시간에서 재개까지 기다린 시간을 뺍니다. 음소거하거나 재생을 취소하거나 오디오 엔진을 폐기하면 대기열을 비웁니다.

## 9. Responsive Behavior, Accessibility & Agent Prompt Guide

- **반응형 변형**은 Tailwind CSS v4의 기본 브레이크포인트만 사용합니다. 뷰포트 너비에 따라 `max-sm:`(`< 40rem`), `max-md:`(`< 48rem`), `max-lg:`(`< 64rem`), `max-xl:`(`< 80rem`)을 적용합니다.
  - 본문 `45rem`, 좌우 패딩 합계 `2rem`, 양쪽 여백 합계 `32rem`을 더하면 `79rem`입니다. `xl` 기준인 `80rem`에서는 `1rem`의 여유가 있습니다.
  - 뷰포트 너비가 `80rem` 이상이면 오른쪽 여백에 데스크톱 목차를, 그 미만이면 본문 위에 접이식 목차를 표시합니다. 목차 스크립트는 `max-xl:`과 같은 조건인 `matchMedia("(width < 80rem)")`을 사용합니다.
  - 브라우저 기본 글꼴 크기가 `16px`이면 `1280px` 이상에서 데스크톱 목차를, `1280px` 미만에서 접이식 목차를 표시합니다. 기본 글꼴 크기가 `20px`이면 `1600px` 미만에서 접이식 목차를 표시합니다.
- **모바일 홀덤**은 테이블과 액션을 한 화면에서 조작할 수 있도록 보조 정보를 접어 둡니다.
  - `lg` 미만에서는 테이블 아래 레일 맨 위에 `트래커`와 `기록` 버튼을 둡니다. 두 패널은 기본으로 접고 한 번에 하나만 펼칩니다. `lg` 이상에서는 요약 버튼을 숨기고 활성화된 패널을 펼쳐 둡니다.
  - `트래커` 버튼은 아웃 수와 확률을 요약하고 아웃이 없으면 현재 패를 표시합니다. `기록` 버튼은 현재 핸드의 액션 수를 표시합니다. 설정이나 `T` 키로 트래커를 끄면 트래커 버튼과 패널을 함께 숨깁니다.
  - 버튼의 `aria-expanded`로 펼침 상태를 알립니다. 같은 버튼을 다시 누르거나 레일 안에서 `Escape`를 누르면 패널을 접습니다. `Escape`는 열린 용어 설명을 먼저 닫고, 패널을 접을 때 해당 버튼으로 포커스를 되돌립니다.
  - `sm` 미만(`matchMedia("(width < 40rem)")`)에서는 상단 툴바 왼쪽에 모드 전환 버튼(`솔로 | P2P 방`)을, 오른쪽에 소리, 설정, 규칙 버튼을 한 줄로 배치합니다. 키보드 단축키 안내는 숨깁니다. 솔로 인원 선택기와 `새 매치` 버튼은 `설정` 팝오버의 `매치` 그룹에 둡니다.
  - 화면 크기와 관계없이 툴바 오른쪽의 소리·설정·규칙 버튼은 모두 `44×44px` 아이콘 전용 버튼으로 유지합니다. 각 버튼의 이름과 소리의 현재 상태는 `aria-label`, `sr-only` 텍스트, `title` 툴팁으로 알립니다.
  - `sm` 미만에서는 액션 도크를 `sticky bottom-0`으로 테이블 플레이 구간(`.holdem-main`) 안에서만 화면 하단에 고정하고 `shadow-modal`로 테이블과 구분합니다. 도크에는 내부 스크롤을 두지 않습니다.
  - `sm` 미만에서는 비활성 스트리트를 진행 도트로 축약하고 `max-sm:pointer-events-none`으로 터치 대상에서 제외합니다. 활성 단계만 이름을 표시하고 터치할 수 있습니다.
- **홀덤 차례 안내**(`.holdem-status--routine`)는 모든 화면에서 `sr-only min-h-0`을 적용해 스크린 리더에만 제공합니다. 중앙에는 핸드 정산 결과와 경고만 표시합니다.
  - 데스크톱에서는 알림이 나타나거나 사라져도 테이블이 밀리지 않도록 중앙 상태 영역(`.holdem-status-slot`)에 `min-h-8.5`를 적용합니다.
  - 내 차례와 대기 상태가 바뀌어도 액션 도크가 움직이지 않도록 도크 내부(`.holdem-controls`)에 `min-h-[140px] max-sm:min-h-[132px]`를 적용합니다. 이 최소 높이는 기본 글꼴 크기 `16px`에서 액션과 사이징이 각각 한 줄에 들어가는 배치를 기준으로 합니다. 글꼴을 크게 확대하거나 좁은 화면에서 줄바꿈이 생기면 내부 스크롤 없이 내용에 맞춰 도크 높이가 늘어납니다.
  - 좌석별 베팅 영역(`.holdem-seat-meta`)에는 `min-h-6`을 적용해 베팅 금액이 표시될 때도 좌석 높이를 유지합니다.
- **다크 모드**에서는 시맨틱 색상이 자동으로 바뀝니다. `[data-theme="dark"]` 요소와 그 하위 요소에만 적용할 추가 스타일은 `dark:` 변형으로 지정합니다.
- 모바일 컨트롤의 **터치 영역**은 `44×44px` 이상으로 확보합니다.
  - 모바일 홀덤의 작은 용어 버튼은 화면 배치를 유지하면서 `::after` 가상 요소로 터치 영역을 가로세로 각각 44px 이상으로 넓힙니다.
- **전역 포커스 링 (WCAG 2.2 Focus Appearance)**: `tokens.css`에 `:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; border-radius: var(--radius-sm); }`를 전역 선언하고 어떤 컴포넌트도 대체 표시 없이 `outline: none`으로 숨기지 않습니다.
  - 뷰포트 경계에서 포커스 링이 잘리지 않도록 헤더 링크에는 `outline-offset: -3px`, 모바일 앱 헤더의 선택 상자 레이블에는 `outline-offset: -2px`를 적용해 링을 안쪽에 그립니다.

### Do's and Don'ts (에이전트 체크리스트)

- **Do**: 새 페이지·컴포넌트 작성 전 `DESIGN.md`와 `src/shell/styles/tokens.css`의 시맨틱 토큰을 먼저 재사용합니다.
- 게임과 도구 앱은 `src/shell/`을 직접 import하지 않고 공용 토큰에 연결된 Tailwind CSS v4 유틸리티 클래스를 사용합니다.
- **Don't**: 파란색 강조(`#3b82f6` 등), 카지노 원색, 임의의 `box-shadow`, `font-style: italic` 한글, `font-weight` 호버 점프, `AppBar` 같은 중복 헤더를 추가하지 않습니다.
- 외부 웹폰트 CDN이나 무거운 런타임 CSS 프레임워크를 도입하지 않습니다.
