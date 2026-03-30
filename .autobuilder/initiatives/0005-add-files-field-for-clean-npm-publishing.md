---
id: passport-etoro-add-files-field-for-clean-npm-publishing
title: "Add files field to package.json for clean npm publishing"
parent: passport-etoro
deps: []
split: false
depth: 1
planned: true
executed: true
---

# Add files field to package.json for clean npm publishing

## Problem statement

Running `npm pack --dry-run` reveals the published package includes 18 files totalling 62.6kB unpacked, but only ~10kB is actual library code. The rest is:

- `.autobuilder/` directory (scope.md, constraints.md, 4 initiative files) — 24kB of internal build metadata
- `tests/` directory (4 test files) — 20kB of test files

There is no `files` field in package.json and no `.npmignore` file. npm falls back to `.gitignore` for exclusion, which doesn't exclude tests or build metadata.

Every mature passport strategy ships only library source. passport-google-oauth20's package.json has `"files": ["lib"]`. This wastes disk space per install, exposes internal build metadata to consumers, and looks unprofessional.

## User story

As a developer installing passport-etoro, I want the npm package to contain only the library source files, so that my node_modules isn't bloated with test files and internal build metadata.

## How it was found

Ran `npm pack --dry-run` during product review. Output showed .autobuilder/ and tests/ directories included in the tarball.

## Proposed UX

Add a `files` field to package.json that whitelists only the files consumers need:
- `src/` — library source
- `index.js` — CJS entry point
- `index.mjs` — ESM entry point
- `README.md` — documentation
- `LICENSE` — license file (if present, or create one)

## Acceptance criteria

- [ ] `package.json` has a `files` field listing only library source files
- [ ] `npm pack --dry-run` shows only src/, index.js, index.mjs, README.md, package.json
- [ ] `.autobuilder/` is NOT in the tarball
- [ ] `tests/` is NOT in the tarball
- [ ] All tests still pass (`npm test`)
- [ ] Package unpacked size is under 15kB

## Verification

Run `npm pack --dry-run` and verify only library files are included.

## Out of scope

- Publishing to npm
- Changing the library source code
- Adding TypeScript declarations

---

## Planning — Research Notes

### Key domain constraints

- npm's `files` field in package.json is a whitelist of files/directories to include in the published tarball. It always includes `package.json`, `README.md`, `LICENSE`, and the `main`/`exports` entry points regardless.
- This is the standard approach used by passport-google-oauth20 (`"files": ["lib"]`), passport-github2, and most mature npm packages.
- Alternative: `.npmignore` file. But `files` whitelist is preferred because it's explicit — new files added to the repo are excluded by default.

### Hard parts

None. Single field addition in package.json.

### Assumptions

- The MIT license should have a LICENSE file at the root (package.json says `"license": "MIT"` but no LICENSE file exists). We should create one since npm auto-includes it.

## Architecture

No architecture changes. Configuration-only.

```mermaid
graph LR
    A[package.json] -->|add files field| B["src/, index.js, index.mjs, README.md"]
    C[npm pack] -->|reads files field| D[Clean tarball ~10kB]
```

## Size Estimation

- **New pages/routes**: 0
- **New UI components**: 0
- **API integrations**: 0
- **Complex interactions**: 0
- **Estimated lines of new code**: ~5 (files field in package.json + optional LICENSE file)

## One-Week Decision: **YES**

**Rationale**: Zero pages, zero components, zero APIs. ~5 lines of JSON changes. This is a 10-minute task.

## Implementation Plan

1. Add `"files": ["src", "index.js", "index.mjs"]` to package.json
2. Create LICENSE file (MIT) since package.json declares MIT license
3. Run `npm pack --dry-run` to verify only library files are included
4. Run `npm test` to verify nothing is broken
5. Verify package unpacked size is under 15kB
