# passport-etoro

A production-ready npm library — a Passport.js strategy for eToro SSO.

## Goal

Implement OAuth 2.0 Authorization Code Flow with PKCE for eToro's SSO so that any Node.js application can add "Login with eToro" with a few lines of code.

## Target users

Node.js / Express developers building eToro partner applications.

## Platform

npm library (Node.js, CJS + ESM)

## Must-haves

- `EToroStrategy` class that extends Passport.js (follow passport-oauth2 conventions)
- PKCE support: generate `code_verifier` and `code_challenge` using native Node.js crypto (no extra deps)
- State (CSRF) generation and validation
- ID token validation: fetch JWKS from `https://www.etoro.com/.well-known/jwks.json`, verify signature by `kid`, validate `iss`, `aud`, `exp`, `iat`
- JWKS caching with TTL (1 hour) to avoid fetching on every login
- User profile object: `{ id: sub, provider: 'etoro' }`
- Refresh token documented and working
- Jest test suite: PKCE helpers, state, token validation, full strategy flow (mock eToro endpoints)
- README with copy-paste quickstart

## eToro SSO endpoints (use exactly)

- Authorization: `https://www.etoro.com/sso`
- Token: `POST https://www.etoro.com/api/sso/v1/token`
- JWKS: `GET https://www.etoro.com/.well-known/jwks.json`
- Expected issuer: `https://www.etoro.com`
- Scope: `openid`

## Token lifetimes

- access_token: 10 minutes
- refresh_token: 30 days

## Security requirements (mandatory, do not skip)

- Always use PKCE (S256 method)
- Always validate state on callback
- Token exchange on backend only (never expose client_secret to frontend)
- Always verify ID token signature with JWKS
- Validate `iss`, `aud`, `exp`, `iat`
- Never trust frontend-decoded JWTs

## Non-goals

- No frontend SDK
- No deployment / hosting
- No eToro API calls beyond auth (portfolio, trading, etc.)
