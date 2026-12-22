---
title: "소개"
description: "2016년부터 소프트웨어를 개발해 온 정범구입니다."
createdAt: 2025-02-04
publishedAt: 2025-02-04
updatedAt: 2026-12-21
---

안녕하세요, 정범구입니다. 2016년부터 소프트웨어를 만들어 왔습니다. 지금은 상업 공간 인테리어 플랫폼 [큐플레이스(QPLACE)](https://www.qplace.kr/)에서 프론트엔드와 백엔드를 함께 다루며, 여러 서비스가 공통으로 쓰는 TypeScript 라이브러리도 만들고 있습니다.

군에서 체계운용담당관으로 근무할 때 스마트폰으로 프로그래밍을 혼자 배웠습니다. PHP로 부대 홈페이지와 이발소 예약 시스템을 만들면서 코드로 문제를 해결하는 재미를 알게 됐습니다.

전역 후 국비 지원 Java 교육을 마치고 스타트업에서 개발자로 일하기 시작했습니다. 지금은 주로 TypeScript를 쓰고, 타입 추론과 테스트 자동화로 개발자 경험을 개선하는 데 집중하고 있습니다.

## 프로젝트

### [@imhonglu/new-wheels](https://github.com/imhonglu/new-wheels/blob/main/README_KR.md)

직접 쓸 라이브러리를 만들면서 타입 안전성도 챙기고 싶어 시작했습니다. TypeScript의 타입 시스템을 활용해 직관적인 API를 설계하고, 불필요한 의존성을 줄이면서 테스트 커버리지를 높게 유지하는 게 목표입니다.

- [@imhonglu/json-schema](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema): JSON Schema Draft 2020-12에 따라 런타임 검증과 정적 타입 추론을 지원하고 공식 테스트 모음으로 검증한 라이브러리
- [@imhonglu/json-schema-typed](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema-typed): TypeScript에서 JSON Schema를 타입 안전하게 정의하고 인스턴스 타입을 추론하는 라이브러리
- [@imhonglu/format](https://github.com/imhonglu/new-wheels/tree/main/libs/format): 내장 `JSON`과 비슷한 API로 RFC 표준에 맞게 문자열을 포매팅하는 강타입 라이브러리
- [@imhonglu/pattern-builder](https://github.com/imhonglu/new-wheels/tree/main/libs/pattern-builder): 복잡한 정규 표현식도 읽고 고치기 쉽게 만들어 주는 빌더
- [@imhonglu/toolkit](https://github.com/imhonglu/new-wheels/tree/main/libs/toolkit): TypeScript에서 반복되는 코드를 줄여 주는 유틸리티 함수와 타입 모음
- [@imhonglu/type-guard](https://github.com/imhonglu/new-wheels/tree/main/libs/type-guard): Jest 매처에서 영감을 받아 `Proxy`로 메서드 체이닝을 구현한 타입 가드 라이브러리
- [@imhonglu/type-object](https://github.com/imhonglu/new-wheels/tree/main/libs/type-object): `Object.keys`, `Object.entries`, `Object.fromEntries`, `Object.hasOwn`의 실제 동작을 타입에 반영한 TypeScript 래퍼

### 최근 공개 프로젝트

- [agent-skills](https://github.com/imhonglu/agent-skills): `npx skills`로 설치해 여러 프로젝트에서 재사용하는 코딩 에이전트 스킬 모음
- [sticky-memo](https://github.com/imhonglu/sticky-memo): Rust와 GPUI(`gpui-kit`)로 만들고 여러 창을 지원하는 Windows 네이티브 스티커 메모 앱
- [project-template](https://github.com/imhonglu/project-template): pnpm과 TypeScript 기반 모노레포 템플릿
