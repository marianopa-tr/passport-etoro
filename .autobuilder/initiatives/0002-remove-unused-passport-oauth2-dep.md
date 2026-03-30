---
id: passport-etoro-remove-unused-passport-oauth2-dep
title: "Remove unused passport-oauth2 dependency"
parent: passport-etoro
deps: []
split: false
depth: 1
planned: true
executed: true
---

# Remove unused passport-oauth2 dependency

## Problem statement

`passport-oauth2` is listed in `package.json` dependencies but is never imported or used anywhere in the source code. The strategy extends `passport.Strategy` directly (from `passport` peer dep). This dead dependency adds 5 transitive packages (base64url, oauth, passport-strategy, uid2, utils-merge) to every consumer's `node_modules` for zero benefit. This directly violates the project constraint: "Keep dependencies minimal — reviewers will scrutinize the dep tree."

## User story

As a developer evaluating passport-etoro, I want the dependency tree to contain only packages that are actually used, so that I can trust the library is well-maintained and doesn't bloat my project.

## How it was found

Edge-case review: grepped all source files for `passport-oauth2` — zero results. The strategy at `src/strategy.js` line 7 imports `passport` (peer dep) and extends `passport.Strategy` at line 40. `passport-oauth2` is never referenced.

## Proposed UX

Remove `passport-oauth2` from `dependencies` in `package.json`. Production dependencies should be only `jose`. `passport` remains as a peer dependency.

## Acceptance criteria

- [ ] `passport-oauth2` is NOT in `dependencies` in `package.json`
- [ ] `npm test` passes (all 23 tests)
- [ ] `npm ls --prod --all` shows only `jose` as a direct production dependency
- [ ] No source file imports or requires `passport-oauth2`

## Verification

Run `npm test` and `npm ls --prod`.

## Out of scope

- Rewriting strategy to actually use passport-oauth2 (the custom implementation is correct and simpler)
- Changing peer dependency declarations

---

## Planning — Research Notes

### Key domain constraints

- `passport-oauth2` is in `dependencies` but never imported in any `.js` or `.mjs` file
- The strategy extends `passport.Strategy` directly (from the `passport` peer dep)
- `passport-oauth2` brings 5 transitive deps: base64url, oauth, passport-strategy, uid2, utils-merge
- Removing it from `package.json` and running `npm install` will clean `node_modules` and `package-lock.json`

### Hard parts

None. Trivial deletion.

## Architecture

No architecture changes. This is a `package.json` cleanup.

```mermaid
graph LR
    A[package.json] -->|remove| B[passport-oauth2]
    A -->|keep| C[jose]
    A -->|keep peer| D[passport]
```

## Size Estimation

- **New pages/routes**: 0
- **New UI components**: 0
- **API integrations**: 0
- **Complex interactions**: 0
- **Estimated lines of new code**: ~3 (delete dep line, update lock file)

## One-Week Decision: **YES**

**Rationale**: This is a single-line deletion from `package.json` plus regenerating the lock file. Zero code changes required. Trivially fits in one week.

## Implementation Plan

1. Remove `passport-oauth2` from `dependencies` in `package.json`
2. Run `npm install` to regenerate `package-lock.json`
3. Run `npm test` to verify all 23 tests still pass
4. Verify `npm ls --prod --all` shows only `jose`

### Acceptance Criteria

1. `passport-oauth2` is NOT in `dependencies`
2. All 23 tests pass
3. `npm ls --prod` shows only `jose` as direct production dep
