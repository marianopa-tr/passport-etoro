---
id: passport-etoro-fix-readme-and-add-input-validation
title: "Fix README code bug and add input validation to exported functions"
parent: passport-etoro
deps:
  - passport-etoro-remove-unused-passport-oauth2-dep
split: false
depth: 1
planned: true
executed: false
---

# Fix README code bug and add input validation to exported functions

## Problem statement

Two related edge-case issues hurt developer experience:

1. **README proactive refresh example has a ReferenceError bug**: The `scheduleRefresh(user)` function references `tokens.expires_in` on line 139, but `tokens` is not defined in that scope. A developer who copies this example verbatim will get `ReferenceError: tokens is not defined` at runtime.

2. **Exported functions give cryptic errors with invalid inputs**: When called with null/undefined/empty arguments:
   - `refreshAccessToken(null, null, null)` makes a real network request to eToro before failing with "Token refresh failed (400)"
   - `validateIdToken(null, null)` throws "Compact JWS must be a string or Uint8Array"
   - `generateChallenge(undefined)` throws Node.js internal "The 'data' argument must be of type string..."
   - `generateChallenge('')` silently returns a SHA-256 of empty string (should reject)
   
   A well-designed library should validate inputs early and give clear error messages.

## User story

As a developer integrating passport-etoro, I want copy-paste examples that work and clear error messages when I pass wrong arguments, so that I can integrate quickly without debugging cryptic internal errors.

## How it was found

Edge-case testing: Manually called each exported function with null, undefined, and empty string arguments. Also read README line-by-line and identified the undefined variable reference.

## Proposed UX

1. Fix README: Change `tokens.expires_in` to reference a value that's actually in scope (e.g., accept `expiresIn` parameter or use a constant like `600`).

2. Add input guards to all exported functions:
   - `refreshAccessToken`: throw TypeError if clientID, clientSecret, or refreshToken are falsy
   - `validateIdToken`: throw TypeError if idToken is not a string or clientID is falsy
   - `generateChallenge`: throw TypeError if verifier is not a non-empty string

## Acceptance criteria

- [ ] README proactive refresh example has no undefined variable references
- [ ] `refreshAccessToken(null, null, null)` throws a TypeError with clear message (no network request)
- [ ] `validateIdToken(null, null)` throws a TypeError with clear message
- [ ] `generateChallenge(undefined)` throws a TypeError with clear message
- [ ] `generateChallenge('')` throws a TypeError with clear message
- [ ] All existing 23 tests still pass
- [ ] New tests cover the input validation cases

## Verification

Run `npm test`. Manually test each function with invalid inputs.

## Out of scope

- Rewriting the README entirely
- Adding TypeScript types
- Input validation for internal (non-exported) functions

---

## Planning — Research Notes

### Key domain constraints

1. **README bug**: Line 139 `const refreshIn = (tokens.expires_in * 1000) - REFRESH_MARGIN_MS;` — `tokens` is undefined. The function receives `user` as its parameter. Should either accept `expiresIn` as a parameter or use the constant `600` since eToro access tokens always expire in 10 minutes.

2. **Input validation patterns**: For an npm library, `TypeError` is the standard error type for bad arguments (same convention as Node.js core and popular packages like Express, passport). Guard clauses should be at the top of each exported function.

3. **Functions to add guards**:
   - `refreshAccessToken(clientID, clientSecret, refreshToken)` — all 3 params required strings
   - `validateIdToken(idToken, clientID)` — both params required strings
   - `generateChallenge(verifier)` — required non-empty string

### Hard parts

None. Straightforward parameter checks and a documentation fix.

## Architecture

No architecture changes. Adds validation guards at function entry points.

```mermaid
graph TD
    A[Caller] -->|invalid args| B[TypeError thrown immediately]
    A -->|valid args| C[Existing function logic]
```

## Size Estimation

- **New pages/routes**: 0
- **New UI components**: 0
- **API integrations**: 0
- **Complex interactions**: 0
- **Estimated lines of new code**: ~80 (validation guards ~30, tests ~40, README fix ~10)

## One-Week Decision: **YES**

**Rationale**: Zero pages, zero components, zero API integrations. ~80 LOC of simple guard clauses and their tests plus a small README fix. Trivially fits in one week.

## Implementation Plan

### Phase 1: Fix README
- Fix `scheduleRefresh` example to use correct variable scoping
- Verify example is copy-pasteable

### Phase 2: Add input validation
- Add guards to `refreshAccessToken` in `src/refresh.js`
- Add guards to `validateIdToken` in `src/token-validator.js`
- Add guards to `generateChallenge` in `src/pkce.js`

### Phase 3: Add tests
- Add tests for each validation case in respective test files
- Run full suite, verify all pass

### Acceptance Criteria

1. README proactive refresh example uses correctly-scoped variables
2. Each exported function throws TypeError with descriptive message for invalid inputs
3. All existing 23 tests + new validation tests pass
