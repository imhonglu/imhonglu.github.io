# 에이전트 작업 지침

이 블로그는 Astro 기반의 단일 패키지입니다. 모든 명령은 저장소 루트에서 실행합니다. 최초 설치는 [README의 Local development](README.md#local-development)를 따릅니다.

## 작업 원칙

- 현재 브랜치에서 요청받은 범위만 수정하고 기존 사용자 변경은 보존합니다.
- 커밋, 푸시, 풀 리퀘스트 생성은 사용자가 요청한 경우에만 수행합니다. 풀 리퀘스트 본문은 [템플릿](.github/pull_request_template.md)에 맞춰 작성합니다.
- `main`에 직접 푸시하거나 Git 훅과 서명을 우회하지 않습니다. 비밀 정보와 로컬 환경 파일은 커밋하지 않습니다.
- 잠금 파일(`mise.lock`, `pnpm-lock.yaml`, `skills-lock.json`)과 `.astro/`, `dist/`의 생성물은 직접 편집하지 않습니다. 원본을 수정한 뒤 해당 도구로 다시 생성합니다.

## 작성 규칙

- TSDoc과 인라인 주석은 한국어로 작성합니다. 식별자, API 이름, 도구 지시문, 공식 문서 URL과 직접 인용은 원문을 유지합니다.
- 파일과 디렉터리 이름은 `kebab-case`로 씁니다. 도구가 지정한 이름과 Astro 라우트 `[...slug].astro`, `404.astro`는 예외입니다.
- UI·타이포그래피·색상·여백·컴포넌트 변경은 루트 [DESIGN.md](DESIGN.md)와 `src/shell/styles/tokens.css`의 시맨틱 토큰을 따릅니다.
- 기본값과 최신 안정 버전을 우선합니다. 기본값을 바꾸거나 버전을 고정하면 주석에 목적, 이유, 공식 문서 링크를 적습니다. 버전 번호는 `mise.toml`, `package.json`, 잠금 파일에서만 관리합니다.
- 의존 방향은 `src/pages/`(얇은 라우트) -> `src/domains/<도메인>/`(독립 도메인) -> `src/shell/`(공용 토큰, 테마, `ArticleShell`, `AppShell`) -> `src/catalog/`(내비게이션, 앱 레지스트리)로 제한합니다. 도메인은 카탈로그를 직접 참조할 수 있습니다.
- `src/domains/games/*`와 `src/domains/tools/*`의 앱 모듈은 `astro:*`, `src/shell/`, 다른 도메인을 import하지 않고 순수 진입점 `mount(container, options) => dispose`를 노출합니다.
- 앱을 포함한 모든 UI 스타일은 Tailwind CSS v4 유틸리티 클래스를 우선 사용합니다. 도메인 커스텀 CSS는 키프레임처럼 CSS 선언이 더 읽기 쉬운 경우에만 최소한으로 작성합니다.
- 마크다운에서 생성한 원시 HTML에는 `satteri()`의 `hastPlugins`와 래퍼의 Tailwind 유틸리티 클래스로 스타일을 적용합니다. `tokens.css`에는 디자인 토큰, 전역 포커스 표시, 모션 감소 설정에 따른 스크롤 정책만 둡니다.
- 앱은 `AppShell`에서 실행하고 앱 경계를 넘는 링크에는 `data-astro-reload`를 붙입니다.

## Astro 예외

- 마크다운 HAST 플러그인(`create-markdown-utilities-plugin.ts`)의 유틸리티 클래스를 바꾼 뒤 로컬에서 `pnpm build`와 `pnpm check`가 이전 Content Layer 캐시(`node_modules/.astro/data-store.json`)를 재사용하지 않도록 `package.json`의 `build` 스크립트에 `astro build --force`를 지정합니다. Astro의 설정 다이제스트가 `visit` 콜백이 참조하는 클래스 문자열 변경을 감지하지 못해 이전 클래스가 HTML에 남을 수 있기 때문입니다. [Astro CLI 공식 문서](https://docs.astro.build/en/reference/cli-reference/#astro-build)
- `@astrojs/check`가 다음 TypeScript 주 버전을 지원할 때까지 `typescript`는 `package.json`의 버전 범위를 유지합니다. `pnpm check`에서 `astro sync`로 타입을 생성한 뒤 `oxlint --type-check`로 `.ts`와 설정 파일을, `astro check`로 `.astro` 템플릿을 검사합니다.
- `.oxfmtrc.jsonc`의 `"astro": true`로 `.astro` 파일을 포맷하려면 `@astrojs/compiler-rs`가 필요합니다.
- Tailwind CSS v4는 `@tailwindcss/vite`로 빌드합니다. `src/shell/styles/tokens.css`에 `@theme`과 `@custom-variant`를 정의하고, `oxfmt`의 `sortTailwindcss`도 이 파일을 기준으로 클래스를 정렬합니다.
- `src/content/**`에는 키보드로 직접 입력할 수 있는 문자만 씁니다. 렌더링한 HTML에 스마트 따옴표가 다시 생기지 않도록 `astro.config.js`의 `satteri({ features: { smartPunctuation: false } })` 설정을 유지합니다.

## 도구, 의존성, 스킬 갱신

- 도구, 의존성, 외부 스킬을 함께 갱신하려면 `mise run update` 다음에 `mise run setup`을 실행합니다.
- `mise.toml`을 직접 변경하면 `mise lock --platform macos-arm64 --platform linux-x64`, `mise install --locked`, `mise run setup` 순으로 실행합니다.
- 스킬의 정본은 `.agents/skills/`에 둡니다. `.claude/skills/<이름>`은 `../../.agents/skills/<이름>`을 가리키는 상대 심볼릭 링크로 유지합니다. 두 디렉터리는 `oxlint`, `oxfmt`, `cspell`에서 제외되고 `skills-lock.json`은 `oxfmt`, `cspell`에서 제외되므로 갱신 후 링크, 형식, 철자와 `skills-lock.json`의 출처, 고정 커밋을 직접 대조합니다.

## 완료 조건

1. `pnpm fix`로 변경을 정리한 뒤 `pnpm check`가 통과하는지 확인합니다.
2. 변경 내용, 검사 결과와 남은 제약을 보고합니다. 실패하거나 실행하지 못한 검사는 이유를 밝힙니다.
