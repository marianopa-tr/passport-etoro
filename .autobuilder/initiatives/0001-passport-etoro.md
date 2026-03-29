---
id: passport-etoro
title: "Build passport-etoro npm library"
planned: false
executed: false
depends_on: []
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

### Tests (Jest)

- `tests/pkce.test.js` — verifier charset/length, challenge format/reproducibility
- `tests/token-validator.test.js` — valid token, invalid sig, wrong iss, wrong aud, expired
- `tests/strategy.test.js` — full flow with nocked/mocked eToro endpoints

### README.md

Include:
- Install: `npm install passport-etoro`
- Quick start (copy-paste Express example)
- Full options API
- Security notes
- Token storage recommendations (SSO-only vs eToro API calls)
- Refresh token example
