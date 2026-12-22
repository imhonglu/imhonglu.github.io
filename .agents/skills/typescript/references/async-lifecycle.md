# 비동기 자원 수명과 오류 처리

## 소유권과 종료

- 직접 연 자원은 획득 즉시 정리를 등록합니다. 후속 획득이나 초기화가 중간에 실패해도 이미 연 자원은 닫습니다.
- 빌린 자원은 명시적으로 소유권을 넘겨받지 않으면 닫거나 `using`에 묶지 않습니다.
- 팩토리·`static async`에서 반환할 자원은 직접 `using`에 묶지 않습니다. 동기는 `using`으로 선언한 `DisposableStack`, 비동기는 `await using`의 `AsyncDisposableStack`에 등록합니다. 실패하면 스택이 정리하고 반환 직전 `stack.move()`로 새 스택을 인스턴스에 넘깁니다.
- 공유 초기화는 소유자가 관리하며 호출자 `AbortSignal`은 해당 대기만 취소합니다. 종료 시 새 작업을 막고 진행 중인 작업이 끝나면 닫습니다. 중복 종료에는 같은 정리 Promise를 반환합니다.

## 작업 완료와 정리 시점

- `using`은 `Symbol.dispose`를 호출하고 `await using`은 `Symbol.asyncDispose`의 완료를 기다립니다.
- `await using file = await open(path, "r")`에서 오른쪽 `await`는 획득을, 왼쪽은 스코프를 떠날 때 정리를 기다립니다. 둘 다 반환식의 작업을 기다려 주지 않습니다.
- 두 스코프 모두 Promise 반환 시 **`return await`가 필수**입니다. `return await file.readFile("utf8")`에서 `await`를 빼면 읽기와 닫기가 겹칠 수 있습니다.
- 스트림·지연 이터레이터는 반환 Promise가 끝난 뒤에도 자원을 씁니다. 소비가 끝날 때까지 스코프를 유지하거나 호출자에게 정리 책임을 넘깁니다.

## 실패가 겹칠 때

- 자원은 선언의 역순으로 정리합니다. 본문과 정리가 모두 실패하면 [`SuppressedError`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SuppressedError)의 `.error`는 정리 오류, `.suppressed`는 본문 오류입니다.
- 정리가 연이어 실패하면 직전 `SuppressedError`가 다음 오류의 `.suppressed`에 들어갑니다. 두 경로를 끝까지 추적해 보고합니다.
- 수동 `finally`에서 던지면 앞선 예외가 덮입니다. 두 실패를 따로 수집해 `AggregateError` 등 호출 계약에 맞게 전달합니다.

## 병렬 작업

- `Promise.all`은 첫 거부를 전달해도 나머지 작업을 취소하지 않습니다. 공유 자원을 닫기 전에 모든 작업의 완료를 기다립니다.
- `const pending = tasks.map(async (task) => task())`처럼 `async`로 감싸 시작 중 동기 예외도 거부로 수집합니다. 그래야 앞서 시작한 작업도 기다릴 수 있습니다.
- `try`에서 `await Promise.all(pending)`을 실행하고 `finally`에서 `await Promise.allSettled(pending)`으로 모두 끝난 뒤 첫 오류를 전달합니다.
- 독립적인 정리를 병렬 실행하면 `Promise.allSettled` 결과 중 `rejected` 항목의 `reason`을 모아 전달합니다. 의존 관계가 있으면 순서대로 닫습니다. 예를 들어 쓰기를 마치고 핸들을 닫은 뒤 임시 디렉터리를 삭제합니다.

## 검증

- 작업을 지연시켜 완료 전 정리가 없는지 확인합니다. 성공·거부·초기화 실패마다 직접 연 자원은 각각 1회, 빌린 자원은 0회 닫혀야 합니다.
- 본문과 정리를 동시에 실패시켜 두 오류의 원인과 순서를 확인합니다.

[명시적 자원 관리](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-2.html) · [`AsyncDisposableStack.prototype.move()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/AsyncDisposableStack/move) · [Node.js 파일 핸들](https://nodejs.org/api/fs.html#class-filehandle) · [`Promise.allSettled`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled)
