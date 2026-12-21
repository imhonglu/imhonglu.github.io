---
title: '소개'
description: '2016년부터 소프트웨어를 개발해 온 정범구입니다.'
createdAt: 2025-02-04
publishedAt: 2025-02-04
updatedAt: 2026-12-21
---

안녕하세요, 정범구입니다. 2016년부터 소프트웨어를 개발해 왔습니다. 현재는 상업공간 인테리어 플랫폼 [큐플레이스(QPLACE)](https://www.qplace.kr/)에서 풀스택 서비스를 개발하고 여러 프로젝트가 공유하는 TypeScript 기반을 다지고 있습니다.

군에서 체계운용담당관으로 근무하며 스마트폰으로 프로그래밍을 독학했습니다. PHP로 부대 홈페이지와 이발소 예약 시스템을 만들면서 코드로 문제를 해결하는 재미를 알게 됐습니다.

전역 후 국비 지원 Java 교육을 수료하고 스타트업에서 개발자로 일을 시작했습니다. 지금은 주로 TypeScript를 쓰며 타입 추론과 테스트 자동화로 개발자 경험을 개선하는 데 집중하고 있습니다.

## 프로젝트

### [@imhonglu/new-wheels](https://github.com/imhonglu/new-wheels/blob/main/README_KR.md)

직접 쓰고 싶은 타입 안전한 라이브러리를 만들기 위해 시작했습니다. TypeScript의 타입 시스템을 활용해 직관적인 API를 설계하고, 불필요한 의존성을 줄이면서 높은 테스트 커버리지를 유지하는 것이 목표입니다.

- [@imhonglu/json-schema](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema) — JSON Schema Draft 2020-12 구현체로, 스키마에서 정적 타입을 추론합니다. 공식 JSON Schema 테스트 모음으로 동작을 검증했습니다.
- [@imhonglu/json-schema-typed](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema-typed) — TypeScript에서 JSON Schema를 타입 안전하게 정의하고 해당 스키마에 맞는 데이터의 타입을 추론할 수 있습니다.
- [@imhonglu/format](https://github.com/imhonglu/new-wheels/tree/main/libs/format) — 내장 `JSON`과 비슷한 API로 RFC 표준에 맞춰 문자열을 처리하는 강타입 포매팅 라이브러리입니다.
- [@imhonglu/pattern-builder](https://github.com/imhonglu/new-wheels/tree/main/libs/pattern-builder) — 복잡한 정규 표현식을 읽고 수정하기 쉽게 구성할 수 있는 빌더입니다.
- [@imhonglu/toolkit](https://github.com/imhonglu/new-wheels/tree/main/libs/toolkit) — TypeScript에서 반복되는 코드를 줄이기 위해 자주 쓰는 유틸리티 함수와 타입을 모았습니다.
- [@imhonglu/type-guard](https://github.com/imhonglu/new-wheels/tree/main/libs/type-guard) — Jest 매처에서 영감을 받아 메서드를 이어서 호출할 수 있도록 `Proxy`로 구현한 타입 가드 라이브러리입니다.
- [@imhonglu/type-object](https://github.com/imhonglu/new-wheels/tree/main/libs/type-object) — `Object.keys`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`의 실제 동작을 타입에 반영한 TypeScript 래퍼입니다.

### 최근 공개 프로젝트

- [agent-skills](https://github.com/imhonglu/agent-skills) — 여러 프로젝트에서 재사용하는 코딩 에이전트 스킬 모음입니다. `npx skills`로 설치할 수 있습니다.
- [sticky-memo](https://github.com/imhonglu/sticky-memo) — Rust와 GPUI(`gpui-kit`)로 만든 Windows 네이티브 앱입니다. 바탕 화면에 메모를 여러 개 붙여 둘 수 있습니다.
- [project-template](https://github.com/imhonglu/project-template) — pnpm과 TypeScript 기반의 모노레포 템플릿입니다.
