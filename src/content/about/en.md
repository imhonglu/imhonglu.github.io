---
title: 'About'
description: 'Jung Beom-Ku has been building software since 2016.'
createdAt: 2025-02-04
publishedAt: 2025-02-04
updatedAt: 2026-12-21
---

Hello, I'm Jung Beom-Ku. I've been building software since 2016. At [QPLACE](https://www.qplace.kr/), a commercial interior design platform, I build full-stack services and develop the TypeScript code shared across projects.

While serving as a systems operations officer in the military, I taught myself to program using my smartphone. Building a website for my unit and a barbershop booking system in PHP showed me how much I enjoyed solving problems with code.

After leaving the military, I completed a government-funded Java course and started my career as a developer at a startup. I now work mainly in TypeScript and focus on improving the developer experience through type inference and test automation.

## Projects

### [@imhonglu/new-wheels](https://github.com/imhonglu/new-wheels/blob/main/README.md)

I started this project to build the kind of type-safe libraries I wanted to use. My goal is to design intuitive APIs with TypeScript’s type system, keep dependencies to a minimum, and maintain high test coverage.

- [@imhonglu/json-schema](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema) — An implementation of JSON Schema Draft 2020-12 that infers static types from schemas. I verified its behavior with the official JSON Schema test suite.
- [@imhonglu/json-schema-typed](https://github.com/imhonglu/new-wheels/tree/main/libs/json-schema-typed) — A library for defining type-safe JSON schemas in TypeScript and inferring the types of data that matches them.
- [@imhonglu/format](https://github.com/imhonglu/new-wheels/tree/main/libs/format) — A strongly typed library for formatting strings according to RFC standards, with an API similar to the built-in `JSON` object.
- [@imhonglu/pattern-builder](https://github.com/imhonglu/new-wheels/tree/main/libs/pattern-builder) — A builder for composing complex regular expressions that are easy to read and modify.
- [@imhonglu/toolkit](https://github.com/imhonglu/new-wheels/tree/main/libs/toolkit) — A collection of utility functions and types I use to reduce repetitive code in TypeScript.
- [@imhonglu/type-guard](https://github.com/imhonglu/new-wheels/tree/main/libs/type-guard) — A type guard library with a chainable API inspired by Jest matchers and implemented with `Proxy`.
- [@imhonglu/type-object](https://github.com/imhonglu/new-wheels/tree/main/libs/type-object) — A TypeScript wrapper with types that reflect the behavior of `Object.keys`, `Object.entries`, `Object.fromEntries`, and `Object.hasOwn`.

### Recent public projects

- [agent-skills](https://github.com/imhonglu/agent-skills) — A collection of coding agent skills I reuse across projects. You can install them with `npx skills`.
- [sticky-memo](https://github.com/imhonglu/sticky-memo) — A native Windows app built with Rust and GPUI (`gpui-kit`) for keeping multiple sticky notes on your desktop.
- [project-template](https://github.com/imhonglu/project-template) — A monorepo template built with pnpm and TypeScript.
