---
name: imhonglu Monochrome Editorial
version: "1.0"
polarity: light-and-dark
colors:
  light:
    bg: "#fcfcfc"
    surface: "#f3f4f6"
    surface-raised: "#ffffff"
    text: "#151923"
    text-muted: "#535965"
    text-subtle: "#6c727f"
    border: "#dcdfe4"
    border-strong: "#b5bac4"
    control-border: "#737b8c"
  dark:
    bg: "#14151a"
    surface: "#1d1f25"
    surface-raised: "#262931"
    text: "#edeff2"
    text-muted: "#aeb3bc"
    text-subtle: "#8a919e"
    border: "#30333b"
    border-strong: "#4e535f"
    control-border: "#7e8695"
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
  content-width: "45rem"
  aside-width: "16rem"
  app-width: "70rem"
  breakpoints:
    mobile: "768px"
    tablet: "79em"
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
- **문서와 앱의 연속성**: 글 읽기 화면(`ArticleShell`)과 인터랙티브 앱(`AppShell`)이 같은 상단 헤더(`SiteHeader`), 같은 표면 톤, 같은 보더·래디우스·포커스 링 규격을 공유합니다.
- **라이트·다크 대칭 극성**: 두 테마 모두 순수 흰색(`#ffffff`) 위 절대 검정(`#000000`)의 눈부심을 피하고, 미세한 차가운 먹색/오프화이트 계열로 장시간 가독성을 유지합니다.

## 2. Color Palette & Semantic Roles

모든 색상은 `tokens.css`의 HSL 시맨틱 토큰으로 참조합니다. 임의의 파란색(`accent`)이나 카지노 원색을 컴포넌트에 하드코딩하지 않습니다.

Tailwind CSS v4의 `@theme static`은 글꼴, 글자 크기, 모서리 반경, 이징 변수를 유틸리티 사용 여부와 관계없이 출력합니다. `@theme inline`은 테마에 따라 바뀌는 HSL 토큰을 다음 색상 이름에 연결합니다.

- 배경에는 `canvas`, `panel`, `elevated`를 사용합니다(예: `bg-panel`).
- 글자에는 `ink`, `ink-muted`, `ink-subtle`을 사용합니다(예: `text-ink-muted`).
- 경계에는 `line`, `line-strong`, `control`을 사용합니다(예: `border-control`).

| 토큰                     | 라이트 (`:root`)            | 다크 (`data-theme="dark"`)  | 역할                                                     |
| ------------------------ | --------------------------- | --------------------------- | -------------------------------------------------------- |
| `--color-bg`             | `0, 0%, 99%` (`#fcfcfc`)    | `224, 15%, 9%` (`#14151a`)  | 기본 페이지 캔버스                                       |
| `--color-surface`        | `220, 14%, 96%` (`#f3f4f6`) | `224, 13%, 13%` (`#1d1f25`) | 보조 표면, 세그먼트 트랙, 배지, 테이블 매트, 인용구 바탕 |
| `--color-surface-raised` | `0, 0%, 100%` (`#ffffff`)   | `224, 12%, 17%` (`#262931`) | 카드, 좌석, 버튼, 모달, 드롭다운 표면                    |
| `--color-text`           | `222, 24%, 11%` (`#151923`) | `220, 16%, 94%` (`#edeff2`) | 기본 본문, 제목, 활성 상태, 주 CTA 배경                  |
| `--color-text-muted`     | `220, 10%, 36%` (`#535965`) | `220, 10%, 71%` (`#aeb3bc`) | 보조 설명, 날짜, 비활성 내비게이션, 메타데이터           |
| `--color-text-subtle`    | `220, 8%, 46%` (`#6c727f`)  | `220, 9%, 58%` (`#8a919e`)  | 힌트, 단축키 안내, 보조 캡션                             |
| `--color-border`         | `220, 13%, 88%` (`#dcdfe4`) | `224, 11%, 21%` (`#30333b`) | 1px 구조 구분선, 헤더·푸터·목록 경계                     |
| `--color-border-strong`  | `220, 11%, 74%` (`#b5bac4`) | `224, 10%, 34%` (`#4e535f`) | 카드 테두리, 인용구 강조선, 호버 경계                    |
| `--color-control-border` | `220, 10%, 50%` (`#737b8c`) | `220, 10%, 54%` (`#7e8695`) | 입력창·버튼 등 컨트롤을 식별하는 데 필요한 경계          |

HSL을 8비트 sRGB로 변환한 뒤 WCAG 2.1 기준으로 명도 대비를 계산합니다.

| 텍스트 토큰           | 라이트 배경(`--color-bg`) | 다크 배경(`--color-bg`) |
| --------------------- | ------------------------- | ----------------------- |
| `--color-text`        | `17.1:1`                  | `15.8:1`                |
| `--color-text-muted`  | `6.9:1`                   | `8.7:1`                 |
| `--color-text-subtle` | `4.7:1`                   | `5.8:1`                 |

`--color-control-border`의 대비는 라이트에서 `3.9:1~4.3:1`, 다크에서 `4.0:1~5.0:1`입니다. 세 표면 모두 WCAG 2.1 성공 기준 1.4.11의 비텍스트 대비 하한인 `3:1`을 충족합니다.

| 컨트롤 경계와 맞닿는 표면 | 라이트   | 다크     |
| ------------------------- | -------- | -------- |
| `--color-bg`              | `4.14:1` | `4.98:1` |
| `--color-surface`         | `3.86:1` | `4.50:1` |
| `--color-surface-raised`  | `4.25:1` | `3.97:1` |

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
| 본문 (`body`)         | `--text-base` | `1rem` (모바일 `0.9375rem`)      | `400`     | `1.7`  | `-0.01em`                            | `text-wrap: pretty`, 최대 독서 폭 `45rem`    |
| 보조 UI·메타          | `--text-sm`   | `0.875rem`                       | `400/500` | `1.5`  | `0`                                  | 날짜, 요약, TOC, 액션 기록                   |
| 마이크로 라벨         | `--text-xs`   | `0.75rem`                        | `500/600` | `1.4`  | `0.02em` (`uppercase` 영문 `0.08em`) | 배지, 단축키, 스트리트 라벨                  |

- **숫자 및 한글 규칙**:
  - 날짜, 핸드 번호, 블라인드, 칩 스택, 팟 금액에는 반드시 `font-variant-numeric: tabular-nums`를 적용합니다.
  - 한글 메타데이터·날짜에 `font-style: italic`을 쓰지 않습니다.
  - 제목과 짧은 소개 문단에는 `word-break: keep-all`을 적용해 어절 중간 줄바꿈을 막습니다.

## 4. Layout Principles & Spacing Scale

- **4px 기본 단위(0.25rem)**: 여백은 `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem` 배수로 맞춥니다.
- **문서 레이아웃 (`ArticleShell`)**:
  - 본문 최대 폭 `--content-width: 45rem` (한영 혼용 약 65ch), 목차 사이드바 `--aside-width: 16rem`.
  - 홈·블로그 목록·글 본문·소개·플레이 허브 모두 **좌측 정렬 에디토리얼 축**을 유지합니다(글 제목만 따로 가운데 정렬하지 않음).
- **앱 레이아웃 (`AppShell`)**:
  - 상단은 `ArticleShell`과 동일한 `SiteHeader`(`--nav-height: 3.5rem`)를 `variant="app"`으로 재사용하고 `SiteFooter`만 생략합니다.
  - 앱 스테이지 최대 폭은 `--app-width: 70rem`, 최소 높이는 `calc(100dvh - var(--nav-height))`입니다.

## 5. Depth, Elevation & Borders

- **플랫 헤어라인 우선**: 헤더·푸터·목록·섹션 구분에는 그림자를 쓰지 않고 `1px solid hsl(var(--color-border))`만 사용합니다.
- **표면 톤 계층**: 배경(`--color-bg`) -> 보조 표면(`--color-surface`) -> 강조 카드(`--color-surface-raised`) 3단계로 깊이를 표현합니다.
- **그림자 제한 (`--shadow-sm`, `--shadow-lg`)**: 물리적 트럼프 카드, 부유 모달/오버레이 카드처럼 실제로 떠 있는 요소에만 절제된 그림자를 허용합니다.

## 6. Shapes & Geometry

과도한 둥근 모서리를 피하고 개발자 도구다운 절제된 곡률을 유지합니다.

- `--radius-xs` (`4px`): 인라인 `code`, 포커스 링 기본 곡률
- `--radius-sm` (`6px`): 세그먼트 활성 필, 소형 태그, 콤팩트 카드
- `--radius-md` (`10px`): 버튼, 입력창, 코드 블록(`pre`), 본문 이미지, 모바일 TOC 토글
- `--radius-lg` (`16px`): 게임 테이블 매트, 패널, 모달 카드, 히어로 이미지
- `--radius-pill` (`9999px`): 상태 배지, 원형 딜러/블라인드 마커, 액션 콜아웃

## 7. Component Stylings

- **상단 헤더 (`SiteHeader`)**:
  - 기본 높이는 `3.5rem`이며 하단에 `1px solid hsl(var(--color-border))` 구분선만 둡니다. 모바일 앱 헤더는 이 값을 최소 높이로 사용하고, 내비게이션이 여러 줄로 늘어나면 높이도 함께 늘립니다.
  - 내비게이션 링크(`HeaderLink`)는 비활성 `--color-text-muted`, 호버·활성 `--color-text`로 전환하며 하단 `2px` 모노톤 언더라인만 표시합니다(`font-weight` 변경으로 인한 가로 흔들림 금지).
- **목록 행 (홈·블로그 목록·플레이 허브)**:
  - 항목 간 경계는 `border-top: 1px solid hsl(var(--color-border))`로 통일합니다.
  - 호버 시 색상 점프 대신 `--color-text` 강조와 미세한 경계/배경 톤 변화로 반응합니다.
- **본문 링크 & 마크다운 (`.markdown`)**:
  - 링크는 `text-decoration: underline`, `text-decoration-color: hsl(var(--color-border-strong))`, `text-underline-offset: 0.22em`을 기본으로 하고 호버 시 `text-decoration-color: currentColor`로 선명해집니다.
  - 제목 구분선은 `h2` 하단에만 둡니다(`h3`/`h4` 중복 선 금지).
  - 인용구(`blockquote`)는 `border-inline-start: 3px solid hsl(var(--color-border-strong))`과 `--color-surface` 바탕을 사용합니다.
- **버튼 위계 (앱·폼 공통)**:
  - **Primary** (`베팅/레이즈`, `다음 핸드`, `방 만들기`, 활성 세그먼트): 배경 `hsl(var(--color-text))`, 글자 `hsl(var(--color-bg))`.
  - **Secondary** (`체크/콜`, `새 매치`, 일반 버튼): 배경 `hsl(var(--color-surface-raised))`, 테두리 `1px solid hsl(var(--color-control-border))`.
  - **Ghost** (`폴드`, 보조 제어): 투명 바탕, `--color-text-muted`, 1px `--color-control-border`.
  - **High-Emphasis Special** (`올인`): 이중 모노톤 보더와 굵은 타이포그래피.
- **모노톤 플레잉 카드**:
  - 스페이드·클럽은 솔리드 먹색(`#14171f`), 하트·다이아는 아웃라인 스트로크 그라파이트(`#525866`)로 색채 없이 즉시 판별합니다.

## 8. Motion, Sound & Game Feel

- **반응 임계치**: 직접 조작(버튼·토글)은 `80ms` 이내 촉감 전환, UI 전환은 `160ms`, 카드·모달 등장은 `260ms` + `--ease-out` (`cubic-bezier(0.22, 1, 0.36, 1)`)을 사용합니다.
- **컬러·배경 동시 전환**: 반전 토글(세그먼트 등)은 반드시 `color`와 `background-color`를 같은 시간으로 전환해 흰 글자 깜박임을 방지합니다.
- **모션 감소 존중**: `@media (prefers-reduced-motion: reduce)`에서 모든 비필수 애니메이션과 전환을 비활성화하되 최종 상태(선택·승리 강조)는 유지합니다.
- **절제된 오디오**: 게임 앱은 외부 음원 없이 Web Audio API로 합성하며, 첫 사용자 입력 후에만 활성화하고 즉시 음소거(`M`)할 수 있어야 합니다.

## 9. Responsive Behavior, Accessibility & Agent Prompt Guide

- **반응형 변형**은 `mobile:`(`max-width: 768px`)과 `tablet:`(`max-width: 79em`)을 사용합니다. 일반 CSS에서는 같은 조건을 `@media`에 직접 씁니다.
  - 본문 `45rem`, 좌우 패딩 합계 `2rem`, 양쪽 여백 각 `16rem`을 합치면 `79rem`입니다. 뷰포트가 `79em`을 넘으면 오른쪽 여백에 목차를 표시하고, 그 이하에서는 본문 위에 접이식 목차를 표시합니다.
  - 브라우저 기본 글꼴이 `16px`이면 기준 폭은 `1264px`입니다. `1025px`에서는 접이식 목차를, `1280px`에서는 데스크톱 목차를 표시합니다. 기본 글꼴이 `20px`이면 기준 폭이 `1580px`로 늘어나 `1280px`에서도 접이식 목차를 표시합니다.
- **다크 모드**에서는 시맨틱 색상이 자동으로 바뀝니다. `[data-theme="dark"]` 요소와 그 하위 요소에만 적용할 추가 스타일은 `dark:` 변형으로 지정합니다.
- **터치 타겟**: 모바일 인터랙티브 컨트롤은 최소 `44×44px` 이상을 보장합니다.
- **전역 포커스 링 (WCAG 2.2 Focus Appearance)**: `tokens.css`에 `:focus-visible { outline: 2px solid hsl(var(--color-text)); outline-offset: 2px; border-radius: var(--radius-xs); }`를 전역 선언하고 어떤 컴포넌트도 대체 표시 없이 `outline: none`으로 숨기지 않습니다.
  - 뷰포트 경계에서 포커스 링이 잘리지 않도록 헤더 링크에는 `outline-offset: -3px`, 모바일 앱 헤더의 선택 상자 레이블에는 `outline-offset: -2px`를 적용해 링을 안쪽에 그립니다.

### Do's and Don'ts (에이전트 체크리스트)

- **Do**: 새 페이지·컴포넌트 작성 전 `DESIGN.md`와 `src/shell/styles/tokens.css`의 시맨틱 토큰을 먼저 재사용합니다.
- **Do**: `src/domains/<도메인>/` 앱 스타일은 `tokens.css`의 CSS 변수에 안전한 폴백 값을 함께 적어 도메인 격리를 유지합니다.
- **Don't**: 파란색 강조(`#3b82f6` 등), 카지노 원색, 임의의 `box-shadow`, `font-style: italic` 한글, `font-weight` 호버 점프, `AppBar` 같은 중복 헤더를 추가하지 않습니다.
- **Don't**: 외부 웹폰트 CDN이나 무거운 런타임 CSS 프레임워크를 도입하지 않습니다(빌드 타임 제로 런타임 Tailwind CSS v4 유틸리티만 사용).
