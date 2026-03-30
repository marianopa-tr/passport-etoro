---
id: passport-etoro-add-typescript-declarations
title: "Add TypeScript type declarations for all exports"
parent: passport-etoro
deps: []
split: false
depth: 1
planned: true
executed: false
---

## Problem statement

The library exports three public APIs (`EToroStrategy`, `refreshAccessToken`, `validateIdToken`) but ships no TypeScript type declarations (`.d.ts`). TypeScript is used by the majority of Node.js developers, and all comparable Passport strategies (passport-google-oauth20, passport-github2, passport-oauth2) ship with type definitions. Without types, TypeScript users get zero IntelliSense, no autocomplete, and must either use `@ts-ignore` or create their own type declarations.

## User story

As a TypeScript developer integrating eToro SSO, I want the library to ship with type declarations so that I get autocomplete, type checking, and inline documentation without creating my own type stubs.

## How it was found

Compared the library's npm package surface against passport-google-oauth20 and passport-github2. Both ship with TypeScript support. Ran `tsc --noEmit` against a minimal TypeScript consumer — no types available. Confirmed no `.d.ts` files exist in the project.

## Proposed UX

Ship an `index.d.ts` file that types all three exports:
- `EToroStrategy` class with constructor options and verify callback signature
- `refreshAccessToken` function with parameter and return types
- `validateIdToken` function with parameter and return types

Add `"types": "index.d.ts"` to package.json and include `index.d.ts` in the `files` array.

## Acceptance criteria

- [ ] `index.d.ts` exists and types all three public exports
- [ ] `package.json` has `"types": "index.d.ts"` field
- [ ] `index.d.ts` is listed in the `files` array
- [ ] Types accurately reflect the actual function signatures and return types
- [ ] A TypeScript consumer can `import { EToroStrategy } from 'passport-etoro'` without errors
- [ ] All existing tests still pass

## Verification

Run `npm test` — all tests must pass. Verify the `.d.ts` file is syntactically valid.

## Out of scope

- Converting source code to TypeScript
- Adding TypeScript compilation step
- Generating types automatically from JSDoc

---

## Planning

### Overview

Ship a hand-written `index.d.ts` file that provides TypeScript type declarations for all three public exports: `EToroStrategy`, `refreshAccessToken`, and `validateIdToken`. This aligns with how most Passport strategies ship types (e.g. passport-google-oauth20, passport-github2).

### Research notes

- `passport` has `@types/passport` which defines `passport.Strategy` — our type should extend it
- The verify callback signature is `(idToken: string, accessToken: string, refreshToken: string, profile: EToroProfile, done: (err: any, user?: any, info?: any) => void) => void`
- `refreshAccessToken` returns a `Promise<TokenResponse>` with `id_token`, `access_token`, `refresh_token`, `token_type`, `expires_in`
- `validateIdToken` returns `Promise<JWTPayload>` — we can use jose's `JWTPayload` type or define our own
- The `types` field in package.json should point to `index.d.ts`

### Assumptions

- We define our own types rather than depending on `@types/passport` as a devDependency (keep deps minimal)
- Types should be compatible with the `passport` module augmentation pattern

### Architecture diagram

```mermaid
graph LR
    A[index.d.ts] --> B[EToroStrategy class]
    A --> C[refreshAccessToken function]
    A --> D[validateIdToken function]
    A --> E[EToroStrategyOptions interface]
    A --> F[EToroProfile interface]
    A --> G[TokenResponse interface]
```

### Size estimation

- New pages/routes: 0
- New UI components: 0
- API integrations: 0
- Complex interactions: 0
- Estimated lines of new code: ~60

### One-week decision: YES

This is a small, well-scoped task: write ~60 lines of type declarations in a single file and update `package.json`. Easily completable in under a day.

### Implementation plan

1. Create `index.d.ts` with interfaces (`EToroStrategyOptions`, `EToroProfile`, `TokenResponse`) and function/class declarations
2. Add `"types": "index.d.ts"` to `package.json`
3. Add `index.d.ts` to the `files` array in `package.json`
4. Verify all existing tests still pass
