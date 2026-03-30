# passport-etoro

Passport.js strategy for **eToro SSO** — OAuth 2.0 Authorization Code Flow with PKCE.

Add "Login with eToro" to any Node.js/Express app in minutes.

## Install

```bash
npm install passport-etoro passport express-session
```

## Quick Start

```js
const express = require('express');
const session = require('express-session');
const passport = require('passport');
const { EToroStrategy } = require('passport-etoro');

const app = express();

app.use(session({
  secret: 'your-session-secret',
  resave: false,
  saveUninitialized: false,
}));
app.use(passport.initialize());
app.use(passport.session());

passport.use(new EToroStrategy(
  {
    clientID: process.env.ETORO_CLIENT_ID,
    clientSecret: process.env.ETORO_CLIENT_SECRET,
    callbackURL: 'http://localhost:3000/auth/etoro/callback',
  },
  (idToken, accessToken, refreshToken, profile, done) => {
    // Store all three tokens — you'll need them for refresh.
    // profile.id   = eToro user ID (sub claim)
    // profile.provider = 'etoro'
    const user = {
      id: profile.id,
      provider: profile.provider,
      idToken,
      accessToken,
      refreshToken,
    };
    return done(null, user);
  }
));

passport.serializeUser((user, done) => done(null, user));
passport.deserializeUser((user, done) => done(null, user));

// Redirect to eToro login
app.get('/auth/etoro', passport.authenticate('etoro'));

// Handle callback
app.get('/auth/etoro/callback',
  passport.authenticate('etoro', { failureRedirect: '/login' }),
  (req, res) => res.redirect('/dashboard')
);

app.listen(3000);
```

## Options

| Option | Type | Default | Description |
|---|---|---|---|
| `clientID` | `string` | *required* | Your eToro application client ID |
| `clientSecret` | `string` | *required* | Your eToro application client secret |
| `callbackURL` | `string` | *required* | OAuth callback URL (must match eToro config) |
| `scope` | `string` | `'openid'` | OAuth scope |

## Verify Callback

```js
function verify(idToken, accessToken, refreshToken, profile, done) { ... }
```

| Parameter | Description |
|---|---|
| `idToken` | Raw JWT ID token from eToro |
| `accessToken` | Access token (expires in 10 minutes) |
| `refreshToken` | Refresh token (expires in 30 days) |
| `profile` | `{ id: string, provider: 'etoro' }` |
| `done` | Passport callback — `done(err, user)` |

## Refresh Tokens

eToro uses **rotating refresh tokens**. Each refresh request returns ALL THREE new tokens — the old refresh token is immediately invalidated.

### Response shape

```json
{
  "id_token": "eyJ...",
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "https://etoro.com/auth/access_token",
  "expires_in": 600
}
```

### Usage

```js
const { refreshAccessToken } = require('passport-etoro');

async function refresh(user) {
  const tokens = await refreshAccessToken(
    process.env.ETORO_CLIENT_ID,
    process.env.ETORO_CLIENT_SECRET,
    user.refreshToken  // current refresh token
  );

  // CRITICAL: Update ALL THREE tokens atomically.
  // The old refresh token is now invalid.
  user.idToken      = tokens.id_token;
  user.accessToken  = tokens.access_token;
  user.refreshToken = tokens.refresh_token;

  // Persist to your database / session store
  await saveUser(user);

  return tokens;
}
```

### Proactive Refresh

Avoid 401s by refreshing before the access token expires. With a 10-minute (600s) lifetime, refresh at ~9 minutes:

```js
const REFRESH_MARGIN_MS = 60 * 1000; // 1 minute before expiry
const ACCESS_TOKEN_LIFETIME_MS = 600 * 1000; // 10 minutes

function scheduleRefresh(user) {
  const refreshIn = ACCESS_TOKEN_LIFETIME_MS - REFRESH_MARGIN_MS;

  setTimeout(async () => {
    try {
      const newTokens = await refreshAccessToken(
        process.env.ETORO_CLIENT_ID,
        process.env.ETORO_CLIENT_SECRET,
        user.refreshToken
      );

      user.idToken      = newTokens.id_token;
      user.accessToken  = newTokens.access_token;
      user.refreshToken = newTokens.refresh_token;

      await saveUser(user);
      scheduleRefresh(user); // schedule next refresh
    } catch (err) {
      // Refresh token expired or revoked — redirect to login
      console.error('Token refresh failed:', err.message);
    }
  }, Math.max(refreshIn, 0));
}
```

### Token Storage

Whichever store you use (database, Redis, session), always update all three tokens in a single atomic operation after refresh. Never reuse an old refresh token — it will be rejected.

## Exported API

```js
const { EToroStrategy, refreshAccessToken, validateIdToken } = require('passport-etoro');
```

| Export | Description |
|---|---|
| `EToroStrategy` | Passport.js strategy class |
| `refreshAccessToken(clientID, clientSecret, refreshToken)` | Exchange a refresh token for new tokens |
| `validateIdToken(idToken, clientID)` | Validate an eToro ID token (JWKS, signature, claims) |

## Security

- **PKCE (S256)** is always used — code challenges are generated automatically
- **State/CSRF** tokens are generated and validated on every flow
- **ID tokens** are verified against eToro's JWKS with full claim validation (`iss`, `aud`, `exp`, `iat`)
- **JWKS** is cached for 1 hour to reduce latency
- Token exchange happens **server-side only** — never expose `clientSecret` to the frontend
- Requires `express-session` or equivalent for state + PKCE verifier storage

## eToro SSO Endpoints

| Endpoint | URL |
|---|---|
| Authorization | `https://www.etoro.com/sso` |
| Token | `POST https://www.etoro.com/api/sso/v1/token` |
| JWKS | `GET https://www.etoro.com/.well-known/jwks.json` |

## Requirements

- Node.js 18+
- `passport` (peer dependency)
- Session middleware (`express-session` or similar)

## License

MIT
