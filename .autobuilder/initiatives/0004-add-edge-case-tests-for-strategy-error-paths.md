---
id: passport-etoro-add-edge-case-tests-for-strategy-error-paths
title: "Add edge-case tests for uncovered strategy error paths"
parent: passport-etoro
deps:
  - passport-etoro-fix-readme-and-add-input-validation
split: false
depth: 1
planned: true
executed: false
---

# Add edge-case tests for uncovered strategy error paths

## Problem statement

The strategy.js file has 65% branch coverage and 86% statement coverage. Several important error paths are untested (lines 67, 115, 131, 163, 167):

1. **No session middleware** (line 67): When `req.session` is falsy during authorize, the strategy should call `this.error()` with a clear message. Untested.
2. **Missing id_token in token response** (line 115): If eToro returns a token response without `id_token`, strategy should error. Untested.
3. **Token validation failure** (line 131): If ID token validation fails (invalid sig, etc.) during the callback flow. Untested via the strategy (only tested in token-validator directly).
4. **Malformed JSON from token endpoint** (line 163): If the token endpoint returns non-JSON data. Untested.
5. **Network error during token exchange** (line 167): If the request to the token endpoint fails with a network error. Untested.
6. **Callback with missing session data**: What happens when callback fires but session has no stored state/verifier (e.g., session expired between authorize and callback).

These are real-world error scenarios that an npm library must handle gracefully.

## User story

As a developer using passport-etoro, I want the library to handle edge cases gracefully (missing session, broken token responses, network errors), so that my app doesn't crash with unhelpful errors in production.

## How it was found

Edge-case review: analyzed Jest coverage report showing 65% branch coverage in strategy.js. Identified specific untested error branches by line number and manually traced each code path.

## Proposed UX

No UX changes — this is a test coverage initiative. The error handling code already exists; it just needs test coverage to prevent regressions.

## Acceptance criteria

- [ ] Test: strategy errors when `req.session` is undefined during authorize
- [ ] Test: strategy errors when token response is missing `id_token`
- [ ] Test: strategy errors when token response is malformed (non-JSON)
- [ ] Test: strategy errors on network failure during token exchange
- [ ] Test: strategy fails gracefully when session has no stored state/verifier on callback
- [ ] All tests pass (`npm test`)
- [ ] strategy.js branch coverage ≥ 80%

## Verification

Run `npm test -- --coverage` and verify strategy.js coverage improvement.

## Out of scope

- Changing error handling behavior (just testing existing code)
- 100% coverage target (diminishing returns)
- Testing internal functions not on the public API

---

## Planning — Research Notes

### Key domain constraints

1. **Coverage report**: strategy.js has 86% statement / 65% branch coverage. Uncovered lines:
   - Line 67: `req.session` is falsy during authorize → `this.error(new Error(...))`
   - Line 115: Token response missing `id_token` → `this.error(new Error(...))`
   - Line 131: `.catch((validationErr) => self.error(validationErr))` — token validation failure during callback
   - Lines 163, 167: `postForm` error paths — non-JSON response and network error

2. **Testing approach**: Use same pattern as existing tests — create strategy instance, mock request objects, stub `strategy.success`/`strategy.fail`/`strategy.error` methods, use nock for HTTP mocking.

3. **Session edge case**: When callback fires but session data (state, code_verifier) has been cleared (e.g., session expired between authorize and callback).

### Hard parts

- Simulating non-JSON responses with nock requires returning a raw string body with appropriate content-type
- Network error simulation with nock uses `replyWithError()`

## Architecture

No architecture changes. Test-only initiative.

```mermaid
graph TD
    A[strategy.test.js] -->|new test cases| B[strategy.js error paths]
    B -->|line 67| C[No session on authorize]
    B -->|line 115| D[Missing id_token]
    B -->|line 131| E[Token validation failure]
    B -->|lines 163,167| F[postForm error paths]
```

## Size Estimation

- **New pages/routes**: 0
- **New UI components**: 0
- **API integrations**: 0
- **Complex interactions**: 0
- **Estimated lines of new code**: ~120 (6 new test cases, ~20 lines each)

## One-Week Decision: **YES**

**Rationale**: Zero pages, zero components. ~120 LOC of tests using existing patterns and infrastructure. All test setup (nock, jose key generation, helper functions) already exists. Trivially fits in one week.

## Implementation Plan

1. Add test: "errors when req.session is undefined during authorize"
2. Add test: "errors when token response is missing id_token"
3. Add test: "errors when token endpoint returns non-JSON"
4. Add test: "errors on network failure during token exchange"
5. Add test: "fails when session has no stored state on callback"
6. Add test: "errors when id_token validation fails during callback"
7. Run `npm test -- --coverage` and verify strategy.js branch coverage ≥ 80%

### Acceptance Criteria

1. All 6 new test cases pass
2. All existing 23 tests still pass
3. strategy.js branch coverage ≥ 80%
