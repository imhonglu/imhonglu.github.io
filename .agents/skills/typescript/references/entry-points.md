# 패키지 진입점과 실행 환경

## 공개 파일과 배럴

- `package.json`의 `exports`를 공개 import 경로의 단일 정본으로 삼습니다. 파일 단위로 배럴에서 직접 재수출하고 내부용 export는 별도 파일로 분리합니다.
- [`export *`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/export#re-exporting_aggregating)는 추후 추가한 named export까지 공개하며 default는 제외합니다. 타입 전용 모듈은 [`export type *`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#support-for-export-type-)로 재수출해 런타임에 로드하지 않습니다.
- `export { X } from …`과 `export type { X } from …`으로 파일 경계 문제를 가리지 않습니다. 이름 충돌 해소·별칭 지정·기존 계약 유지에 불가피할 때만 허용합니다.

## 환경·기능별 서브패스

- 값 하나만 재수출해도 원본 모듈의 초기화가 실행됩니다. 환경별 구현은 파일을 분리해 해당 [서브패스](https://nodejs.org/api/packages.html#subpath-exports)에서만 `export *`로 재수출합니다.
- `/node`에 파일 시스템 등 서버 의존성을 격리합니다. `/browser`는 전이 의존성과 `.d.ts`까지 Node.js 전용 모듈 없이 해석돼야 합니다.
- `/testing`은 외부 테스트 소비자가 쓸 때만 공개합니다. 프로덕션 루트는 테스트 도구 없이 로드돼야 합니다.
- 일부 기능만 써도 전체 모듈이 평가되면 루트를 거치지 않는 기능별 서브패스를 제공합니다. 로드 범위뿐 아니라 필수 설치 의존성도 나눠야 하면 패키지 분리를 검토합니다.
- 공개 경로마다 `.js`와 같은 이름의 `.d.ts`를 함께 배포하고 선언 위치가 다르면 `types`를 명시합니다.
- 계약이 같고 구현만 다르면 [조건부 진입점](https://nodejs.org/api/packages.html#conditional-exports)을 씁니다. 키 순서대로 검사하므로 같은 객체에서 `types`를 먼저, 구체적 실행 조건을 이어 적고 `default`를 마지막에 둡니다.
- ESM과 CommonJS(CJS)를 함께 배포하면 분기별 실행 파일과 선언의 모듈 형식을 맞춥니다. 내부 구현 선택에는 [`imports`의 `#` 경로](https://nodejs.org/api/packages.html#subpath-imports)를 씁니다.

## 부수 효과

- 배럴의 전역 등록은 무관한 심볼을 가져와도 실행될 수 있고 번들러가 제거하기 어렵습니다. 선택적 초기화는 별도 `./register`에서만 실행합니다.
- 모든 배포 파일에 import 시 필요한 부수 효과가 없을 때만 `"sideEffects": false`를 선언합니다. CSS·폴리필·등록 등 보존할 산출물은 빠짐없이 열거하고 범위가 불확실하면 필드를 생략합니다.
- [`sideEffects`](https://webpack.js.org/guides/tree-shaking/#mark-the-file-as-side-effect-free)는 번들러용이며 Node.js의 모듈 평가 순서를 바꾸지 않습니다.

## 실행 명령

- 설치 명령의 단일 정본은 [`package.json#bin`](https://docs.npmjs.com/cli/configuring-npm/package-json#bin)입니다. `scripts.start`에 중복 등록하지 않고 CLI 전용이면 공개 배럴과 `exports`를 생략합니다.
- 실행 파일(`src/main.ts` 또는 빌드 산출물) 첫 줄에 `#!/usr/bin/env node`를 두고 `chmod +x`로 실행 권한을 줍니다.
- 워크스페이스 루트 `devDependencies`에 `"workspace:*"`로 연결해 `pnpm <명령>`으로 호출자의 `cwd`를 보존합니다. `pnpm --filter`는 `cwd`를 패키지 디렉터리로 바꿉니다.
- `src/main.ts`는 인수 전달·스트림 출력·`process.exitCode`만 맡고 공개 배럴에서 제외합니다. 라이브러리 import만으로 명령을 실행하거나 종료 코드를 바꾸지 않습니다.
- `parse-*-args.ts`의 순수 함수는 선행 `--` 하나만 제거하고 뒤쪽 `--`는 보존합니다. `run-*-cli.ts`의 실행 로직은 의존성을 주입해 테스트합니다.
- `stdout`에는 `--json` 등 파이프 가능한 최종 결과만, `stderr`에는 진행·오류 로그만 씁니다. `--quiet`는 진행 로그만 억제합니다.
- 종료 코드는 **`0` 성공, `1` 런타임 오류·검증 실패, `2` CLI 인수·사용법 오류**로 구분합니다.

## 타입 검사와 직접 실행

- [TS 6](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-6-0.html)부터 기본값은 `strict: true`와 `types: []`입니다. 상속 설정부터 확인하고 Node.js 전역이 필요하면 `@types/node`를 설치해 `"types": ["node"]`를 명시합니다.
- TS 6에서 폐기 예정이던 `baseUrl`은 TS 7(`tsgo`)에서 제거됐습니다. [`paths`](https://www.typescriptlang.org/tsconfig/paths.html)에 설정 파일 기준 상대 경로를 적습니다. 출력 코드의 import는 재작성되지 않습니다.
- [Node.js 타입 제거](https://nodejs.org/api/typescript.html)는 24.12+에서 안정화됐고 26+에서는 `--experimental-transform-types`가 제거됐습니다. `tsconfig.json`을 읽지 않으므로 상대 import에 실제 `.ts` 확장자를 붙이고 `paths` 별칭에 의존하지 않습니다.
- 직접 실행 시 [`erasableSyntaxOnly`](https://www.typescriptlang.org/tsconfig/erasableSyntaxOnly.html)로 변환 문법을 차단하고 `verbatimModuleSyntax`로 타입 전용 import를 구분합니다. 검사용 `noEmit` 구성에서 `allowImportingTsExtensions`를 켭니다.
- Node.js는 `node_modules` 아래 `.ts`의 타입을 제거하지 않습니다. `noEmit`은 배포 파일을 만들지 않으므로 설치용 `exports`·`bin`은 별도로 빌드한 JavaScript 산출물을 가리키게 합니다.

## 진단과 배포 검증

<!-- cspell:words tsrs -->

1. [Oxlint](https://oxc.rs/docs/guide/usage/linter/cli.html)로 통합 시 설치 버전의 `tsgolint`/`tsrs` 지원을 확인하고 전체 검사에서만 `oxlint --type-check`를 한 번 실행합니다. 별도 `tsc --noEmit`·자동 수정·훅에 중복하지 않습니다.
2. 누락이 의심되면 `--showConfig`의 상속 결과와 `--listFilesOnly`의 참조 파일을 `oxlint --debug files`의 탐색 범위와 대조합니다.
3. 배포용 압축 파일을 [publint](https://publint.dev/)와 [`@arethetypeswrong/cli`](https://github.com/arethetypeswrong/arethetypeswrong.github.io/tree/main/packages/cli)로 검사해 공개 경로별 실행 파일과 선언이 지원하는 모듈 형식으로 해석되는지 확인합니다.
4. 깨끗한 소비자 환경에 그 파일을 설치해 공개 경로를 import하고 CLI를 실행합니다. 비공개 경로 차단과 브라우저 프로덕션 번들에 필요한 초기화·스타일만 남는지 확인합니다.
