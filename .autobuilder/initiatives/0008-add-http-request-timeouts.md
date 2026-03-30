---
id: passport-etoro-add-http-request-timeouts
title: "Add HTTP request timeouts to token exchange and refresh"
parent: passport-etoro
deps: []
split: false
depth: 1
planned: true
executed: false
---

## Problem statement

Both the token exchange in `strategy.js` (`postForm` function, lines 141-175) and the token refresh in `refresh.js` (lines 35-72) use Node.js `http.request` with no timeout configured. If eToro's token endpoint is slow or unresponsive, the consuming Express application will hang indefinitely — the callback never fires, the request object is never cleaned up, and the user's HTTP request to the Express server never completes. This is a production reliability issue and a potential denial-of-service vector.

All professional HTTP-calling libraries include timeouts. The `passport-oauth2` library uses the `oauth` package which has configurable timeouts.

## User story

As a developer running passport-etoro in production, I want token exchange and refresh requests to fail fast with a clear timeout error so that my application remains responsive even when eToro's endpoints are slow or down.

## How it was found

Code review of `strategy.js` and `refresh.js` — neither sets `request.setTimeout()` or uses an `AbortController`. Confirmed by reading Node.js `http.request` documentation: without explicit timeout, the request will wait until the OS TCP timeout (which can be minutes).

## Proposed UX

- Add a default 10-second timeout to all HTTP requests made by the library
- When a timeout occurs, destroy the request and surface a clear `Error('Request timed out after 10000ms')` through the standard error path
- Extract the duplicated HTTP POST helper from `strategy.js` and `refresh.js` into a shared `src/http.js` utility to apply the fix in one place
- The timeout should NOT be user-configurable in v1.0.0 (keep the API surface small)

## Acceptance criteria

- [ ] Token exchange request (`strategy.js`) has a 10-second timeout
- [ ] Token refresh request (`refresh.js`) has a 10-second timeout
- [ ] On timeout, a descriptive Error is surfaced (not a hang)
- [ ] HTTP POST logic is extracted to a shared `src/http.js` to eliminate duplication
- [ ] New test: token exchange timeout triggers strategy.error()
- [ ] New test: token refresh timeout rejects with timeout error
- [ ] All existing tests still pass

## Verification

Run `npm test` — all tests must pass including new timeout tests.

## Out of scope

- User-configurable timeout option
- Retry logic
- Circuit breaker pattern

---

## Planning

### Overview

Extract the duplicated HTTP POST logic from `strategy.js` and `refresh.js` into a shared `src/http.js` utility, and add a 10-second request timeout. On timeout, the request socket is destroyed and a descriptive `Error` is surfaced through the existing error path.

### Research notes

- Node.js `http.ClientRequest` supports `request.setTimeout(ms, callback)` which fires the callback after `ms` of inactivity
- After the timeout callback fires, the request must be explicitly destroyed with `request.destroy()`
- The `request.destroy(error)` method emits an `'error'` event with the provided error, which our existing `request.on('error', cb)` handler will catch
- `nock` supports simulating delays via `.delay(ms)` for testing timeouts
- 10 seconds is a reasonable default (passport-oauth2's underlying `oauth` library uses 10s by default too)

### Assumptions

- 10-second timeout is hardcoded (not user-configurable) to keep the API surface small for v1.0.0
- The timeout applies to the entire request lifecycle (connection + response), not just the connection phase

### Architecture diagram

```mermaid
graph TD
    A[src/http.js] -->|postForm| B[strategy.js]
    A -->|postForm| C[refresh.js]
    A --> D[10s timeout]
    A --> E[JSON parsing]
    A --> F[Error handling]
```

### Size estimation

- New pages/routes: 0
- New UI components: 0
- API integrations: 0 (refactoring existing HTTP calls)
- Complex interactions: 0
- New files: 1 (`src/http.js`)
- Modified files: 2 (`strategy.js`, `refresh.js`)
- New test files: 1 (`tests/http.test.js`)
- Estimated lines of new code: ~80 (http.js) + ~50 (tests) = ~130

### One-week decision: YES

This is a focused refactoring + feature task: extract one shared utility, add `setTimeout`, and write 2-3 new tests. Easily completable in 1 day.

### Implementation plan

1. Create `src/http.js` with a `postForm(url, body)` function that returns a Promise, includes a 10-second timeout, and handles JSON parsing and error responses
2. Refactor `strategy.js` to import and use `postForm` from `src/http.js` instead of the inline implementation
3. Refactor `refresh.js` to import and use `postForm` from `src/http.js` instead of the inline implementation
4. Add tests for timeout behavior in a new `tests/http.test.js`
5. Verify all existing tests still pass
