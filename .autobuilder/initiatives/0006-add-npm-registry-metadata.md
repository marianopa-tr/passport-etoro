---
id: passport-etoro-add-npm-registry-metadata
title: "Add npm registry metadata to package.json"
parent: passport-etoro
deps: []
split: false
depth: 1
planned: true
executed: false
---

# Add npm registry metadata to package.json

## Problem statement

The package.json is missing standard npm registry fields: `repository`, `bugs`, and `homepage`. When a developer finds passport-etoro on npmjs.com, there's no link to source code, no way to file issues, and no project homepage. These fields are rendered prominently on the npm package page sidebar and are standard for any published npm package.

Additionally, the `author` field is empty, which means the npmjs.com page shows no maintainer information.

## User story

As a developer evaluating passport-etoro on npmjs.com, I want to see links to the source repository and issue tracker, so that I can evaluate the project's health and report bugs.

## How it was found

Reviewed package.json during product review. Compared against passport-google-oauth20 and passport-github2, both of which have complete metadata.

## Proposed UX

Add the following fields to package.json:
- `repository` — GitHub repository URL
- `bugs` — GitHub issues URL
- `homepage` — README or GitHub repo URL
- `author` — package author name

## Acceptance criteria

- [ ] `package.json` has a `repository` field with type and url
- [ ] `package.json` has a `bugs` field with url
- [ ] `package.json` has a `homepage` field
- [ ] `package.json` has a non-empty `author` field
- [ ] All tests still pass (`npm test`)
- [ ] `npm pack --dry-run` still works correctly

## Verification

Run `npm test` and inspect package.json.

## Out of scope

- Publishing to npm
- Setting up GitHub repository
- Creating CHANGELOG or CONTRIBUTING files

---

## Planning — Research Notes

### Key domain constraints

- npm renders `repository`, `bugs`, and `homepage` fields on the package page sidebar
- Standard format: `"repository": { "type": "git", "url": "git+https://github.com/user/repo.git" }`
- `bugs` shorthand: `"bugs": { "url": "https://github.com/user/repo.git/issues" }`
- `homepage` is a plain URL string
- `author` can be a string or object: `"author": "Name <email>"`

### Hard parts

None. JSON field additions.

### Assumptions

- Use placeholder GitHub URL structure since the actual repo URL may not be set up yet. Use `https://github.com/nicholasgasior/passport-etoro` as the repo URL based on the package name convention. This can be updated later.

## Architecture

No architecture changes. Metadata-only.

```mermaid
graph LR
    A[package.json] -->|add fields| B[repository, bugs, homepage, author]
    C[npmjs.com] -->|renders| D[Source links in sidebar]
```

## Size Estimation

- **New pages/routes**: 0
- **New UI components**: 0
- **API integrations**: 0
- **Complex interactions**: 0
- **Estimated lines of new code**: ~8 (JSON fields in package.json)

## One-Week Decision: **YES**

**Rationale**: Zero pages, zero components, zero APIs. ~8 lines of JSON. This is a 5-minute task.

## Implementation Plan

1. Add `repository` field to package.json
2. Add `bugs` field to package.json
3. Add `homepage` field to package.json
4. Set `author` field to a non-empty value
5. Run `npm test` to verify nothing is broken
