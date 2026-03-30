---
id: passport-etoro
title: "Build passport-etoro npm library"
planned: true
executed: false
depends_on: []
split: false
depth: 0
---

# passport-etoro

Build the full `passport-etoro` npm library from scratch.

## Deliverables

### Package structure

```
passport-etoro/
  src/
    strategy.js        # EToroStrategy — main Passport.js strategy
    pkce.js            # PKCE helpers: generateVerifier(), generateChallenge()
    token-validator.js # ID token validation: JWKS fetch+cache, sig verify, claims
  index.js             # Entry point: module.exports = { EToroStrategy, ... }
  package.json
  README.md
  .gitignore
```

### strategy.js

Extend `passport-oauth2` (or implement a custom strategy).

Constructor options:
```js
new EToroStrategy({
  clientID: string,
  clientSecret: string,
  callbackURL: string,
  // optional:
  scope: 'openid',           // default
  sessionKey: string,        // session key for state+verifier storage
}, verifyCallback)
```

`verifyCallback(idToken, accessToken, refreshToken, profile, done)`:
- `profile.id` = `sub` claim from validated ID token
- `profile.provider` = `'etoro'`

Routes:
```js
app.get('/auth/etoro', passport.authenticate('etoro'));
app.get('/auth/etoro/callback', passport.authenticate('etoro', { failureRedirect: '/login' }), handler);
```

### pkce.js

- `generateVerifier()` — 32 random bytes, base64url-encoded (no padding) → 43 chars
- `generateChallenge(verifier)` — SHA-256 of verifier, base64url-encoded (no padding)
- Use `node:crypto` only

### token-validator.js

- `validateIdToken(idToken, clientID)` — full validation pipeline:
  1. Fetch JWKS from `https://www.etoro.com/.well-known/jwks.json` (cache 1 hour)
  2. Verify JWT signature using key matched by `kid`
  3. Validate `iss === 'https://www.etoro.com'`
  4. Validate `aud === clientID`
  5. Validate `exp` is in the future
  6. Validate `iat` is not in the future
  7. Return decoded payload (including `sub`)
- Use `jose` library for JWKS + JWT ops

### refreshAccessToken(clientID, clientSecret, refreshToken)

Static/exported helper that calls `POST https://www.etoro.com/api/sso/v1/token` with `grant_type=refresh_token`.

Returns the full response with ALL three tokens:
```json
{
  "id_token": "eyJ...",
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "https://etoro.com/auth/access_token",
  "expires_in": 600
}
```

**Critical:** Old refresh token is invalidated after use (rotating refresh tokens). Caller must atomically store all three new tokens.

### Tests (Jest)

- `tests/pkce.test.js` — verifier charset/length, challenge format/reproducibility
- `tests/token-validator.test.js` — valid token, invalid sig, wrong iss, wrong aud, expired
- `tests/strategy.test.js` — full flow with nocked/mocked eToro endpoints
- `tests/refresh.test.js` — refresh flow asserting all 3 tokens are returned and stored

### README.md

Include:
- Install: `npm install passport-etoro`
- Quick start (copy-paste Express example)
- Full options API
- Security notes
- Token storage recommendations (SSO-only vs eToro API calls)
- Refresh token section with full response shape and update-all-three pattern
- Proactive refresh example (~1 min before expiry)

---

## Planning — Research Notes

### Key domain constraints

1. **passport-oauth2**: Base class provides `authenticate()` and `userProfile()` hooks. We override `authenticate()` to inject PKCE params (code_challenge, code_challenge_method) and state. Override `_createOAuthError` and token exchange to handle eToro's specific response format.

2. **PKCE (RFC 7636)**: Generate 32 random bytes → base64url (43 chars) for `code_verifier`. SHA-256 hash → base64url for `code_challenge`. Native `node:crypto` — `randomBytes()` + `createHash('sha256')`. No external dep needed.

3. **jose library**: `createRemoteJWKSet()` fetches and caches JWKS automatically with customizable TTL. `jwtVerify()` validates signature + standard claims. This handles the heavy lifting for ID token validation.

4. **eToro SSO specifics**:
   - Authorization URL: `https://www.etoro.com/sso`
   - Token URL: `https://www.etoro.com/api/sso/v1/token`
   - JWKS: `https://www.etoro.com/.well-known/jwks.json`
   - Issuer: `https://www.etoro.com`
   - Scope: `openid`
   - Token response includes `id_token`, `access_token`, `refresh_token`

5. **Rotating refresh tokens** (from user feedback): The refresh endpoint returns a NEW refresh_token each time. Old one is immediately invalid. All three tokens must be stored atomically after refresh.

6. **Proactive refresh**: Access tokens expire in 10 minutes (600s). Strategy should document refreshing ~1 minute before expiry to avoid 401s.

### Hard parts

- Correctly integrating PKCE into passport-oauth2's flow (it doesn't natively support PKCE — we need to inject params into the authorization URL and token exchange)
- Storing `code_verifier` in session between authorize and callback
- JWKS caching with proper TTL (jose handles this well)
- Token rotation safety — documenting that old refresh tokens are dead

### Assumptions

- eToro's token endpoint accepts standard OAuth2 `application/x-www-form-urlencoded` body
- JWKS endpoint returns standard JWK Set format
- ID token is a standard JWT with `sub`, `iss`, `aud`, `exp`, `iat` claims
- Express session (or equivalent) is available for storing state + code_verifier

## Architecture

```mermaid
graph TD
    A[Express App] -->|passport.authenticate| B[EToroStrategy]
    B -->|generates| C[PKCE: code_verifier + code_challenge]
    B -->|generates| D[State / CSRF token]
    B -->|stores in session| E[Session: state + code_verifier]
    B -->|redirects to| F[eToro SSO /sso]
    F -->|callback with code + state| B
    B -->|validates| D
    B -->|exchanges code + code_verifier| G[eToro Token Endpoint]
    G -->|returns id_token, access_token, refresh_token| B
    B -->|validates id_token| H[Token Validator]
    H -->|fetches/caches JWKS| I[eToro JWKS Endpoint]
    H -->|verifies sig, iss, aud, exp, iat| J[Validated Claims]
    J -->|extracts sub| K[User Profile]
    K -->|calls| L[verifyCallback]
    
    M[refreshAccessToken] -->|POST grant_type=refresh_token| G
    G -->|returns ALL 3 new tokens| M
```

## Size Estimation

- **New pages/routes**: 0 (library, not a web app)
- **New UI components**: 0
- **API integrations**: 3 (Authorization redirect, Token exchange, JWKS fetch)
- **Complex interactions**: 1 (PKCE flow with session state + JWKS caching with TTL)
- **Estimated lines of new code**: ~800 (src ~300, tests ~350, README ~150)

## One-Week Decision: **YES**

**Rationale**: This is a focused Node.js library with zero pages, zero UI, 3 API integrations (all standard OAuth2/OIDC), and 1 complex interaction (PKCE + JWKS). Estimated ~800 LOC. Well under the 2000 LOC threshold. No automatic-NO triggers apply. The `passport-oauth2` base class and `jose` library handle the heaviest parts. A single developer can comfortably implement, test, and document this in 3-4 days.

## Implementation Plan

### Day 1: Package scaffolding + PKCE helpers
- `npm init` with correct name/version/license
- Install deps: `passport-oauth2`, `jose`, dev: `jest`, `nock`
- Create `.gitignore`
- Implement `src/pkce.js` (generateVerifier, generateChallenge)
- Write + pass `tests/pkce.test.js`

### Day 2: Token validator + refresh helper
- Implement `src/token-validator.js` (createJWKSFetcher, validateIdToken with full claim checks)
- Implement `refreshAccessToken()` in `src/strategy.js` or separate module
- Write + pass `tests/token-validator.test.js` (valid, invalid sig, wrong iss/aud, expired)
- Write + pass `tests/refresh.test.js` (all 3 tokens returned, old token invalidated)

### Day 3: Strategy implementation
- Implement `src/strategy.js` (EToroStrategy extends passport-oauth2)
- Override authenticate() to inject PKCE + state
- Override token exchange to include code_verifier
- Parse id_token from token response, validate, build profile
- Write + pass `tests/strategy.test.js` (full flow with nock)

### Day 4: Entry point + README + polish
- Create `index.js` entry (CJS exports)
- Write comprehensive README with quickstart, options, security, refresh pattern
- Add proactive refresh example and all-three-tokens documentation
- Final test run, edge cases, error handling review

### Acceptance Criteria

1. `npm test` passes all tests
2. PKCE: verifier is 43 chars base64url, challenge is deterministic SHA-256
3. Token validator: rejects invalid sig, wrong iss, wrong aud, expired tokens
4. Strategy: full OAuth2 + PKCE flow works with mocked eToro endpoints
5. Refresh: returns and documents all 3 tokens (id_token, access_token, refresh_token)
6. README: copy-paste quickstart works, refresh section shows full response shape
7. Zero external crypto deps (native `node:crypto` only for PKCE)
8. Package exports `EToroStrategy` and `refreshAccessToken`
