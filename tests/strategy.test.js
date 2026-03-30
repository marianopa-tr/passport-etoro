'use strict';

const nock = require('nock');
const { SignJWT, exportJWK, generateKeyPair } = require('jose');
const EToroStrategy = require('../src/strategy');

const CLIENT_ID = 'my-client-id';
const CLIENT_SECRET = 'my-client-secret';
const CALLBACK_URL = 'http://localhost:3000/auth/etoro/callback';

let privateKey, publicJwk, kid;

beforeAll(async () => {
  const kp = await generateKeyPair('RS256');
  privateKey = kp.privateKey;
  publicJwk = await exportJWK(kp.publicKey);
  kid = 'test-kid-strategy';
  publicJwk.kid = kid;
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';
});

afterEach(() => {
  nock.cleanAll();
  const { _resetCache } = require('../src/token-validator');
  _resetCache();
});

async function createIdToken(claims = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ sub: 'etoro-user-42', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid })
    .setIssuedAt(now)
    .setExpirationTime(now + 600)
    .setIssuer('https://www.etoro.com')
    .setAudience(CLIENT_ID)
    .sign(privateKey);
}

describe('EToroStrategy', () => {
  it('has the correct name', () => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );
    expect(strategy.name).toBe('etoro');
  });

  it('generates authorization URL with PKCE and state params', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      session: {},
      query: {},
      url: '/auth/etoro',
    };

    strategy.redirect = (url) => {
      const parsed = new URL(url);
      expect(parsed.origin).toBe('https://www.etoro.com');
      expect(parsed.pathname).toBe('/sso');
      expect(parsed.searchParams.get('response_type')).toBe('code');
      expect(parsed.searchParams.get('client_id')).toBe(CLIENT_ID);
      expect(parsed.searchParams.get('redirect_uri')).toBe(CALLBACK_URL);
      expect(parsed.searchParams.get('scope')).toBe('openid');
      expect(parsed.searchParams.get('code_challenge_method')).toBe('S256');
      expect(parsed.searchParams.get('code_challenge')).toBeTruthy();
      expect(parsed.searchParams.get('state')).toBeTruthy();

      expect(req.session['etoro:state']).toBeTruthy();
      expect(req.session['etoro:code_verifier']).toBeTruthy();
      done();
    };

    strategy.authenticate(req);
  });

  it('exchanges code for tokens and validates id_token on callback', (done) => {
    const verify = (idToken, accessToken, refreshToken, profile, cb) => {
      expect(accessToken).toBe('access-token-xyz');
      expect(refreshToken).toBe('refresh-token-xyz');
      expect(profile.id).toBe('etoro-user-42');
      expect(profile.provider).toBe('etoro');
      expect(idToken).toBeTruthy();
      cb(null, profile);
    };

    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      verify
    );

    const state = 'test-state-abc';
    const codeVerifier = 'test-verifier-12345678901234567890123';

    const req = {
      query: { code: 'auth-code-123', state },
      session: {
        'etoro:state': state,
        'etoro:code_verifier': codeVerifier,
      },
      url: `/auth/etoro/callback?code=auth-code-123&state=${state}`,
    };

    createIdToken().then((idToken) => {
      nock('https://www.etoro.com')
        .post('/api/sso/v1/token')
        .reply(200, {
          id_token: idToken,
          access_token: 'access-token-xyz',
          refresh_token: 'refresh-token-xyz',
          token_type: 'https://etoro.com/auth/access_token',
          expires_in: 600,
        });

      nock('https://www.etoro.com')
        .get('/.well-known/jwks.json')
        .reply(200, { keys: [publicJwk] });

      strategy.success = (user) => {
        expect(user.id).toBe('etoro-user-42');
        done();
      };

      strategy.fail = (info) => done(new Error(`Strategy failed: ${JSON.stringify(info)}`));
      strategy.error = (err) => done(err);

      strategy.authenticate(req);
    });
  });

  it('fails when state does not match', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      query: { code: 'auth-code-123', state: 'bad-state' },
      session: {
        'etoro:state': 'expected-state',
        'etoro:code_verifier': 'some-verifier',
      },
      url: '/auth/etoro/callback?code=auth-code-123&state=bad-state',
    };

    strategy.fail = (info) => {
      expect(info.message).toMatch(/state/i);
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  it('fails when callback has no code', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      query: { error: 'access_denied', error_description: 'User denied' },
      session: {},
      url: '/auth/etoro/callback?error=access_denied',
    };

    strategy.fail = (info) => {
      expect(info.message).toMatch(/access_denied|denied/i);
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  it('errors when req.session is undefined during authorize', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = { query: {}, url: '/auth/etoro' };

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/session/i);
      done();
    };

    strategy.authenticate(req);
  });

  it('errors when token response is missing id_token', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const state = 'state-no-idtoken';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(200, {
        access_token: 'at',
        refresh_token: 'rt',
        token_type: 'bearer',
        expires_in: 600,
      });

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/id_token/i);
      done();
    };

    strategy.authenticate(req);
  });

  it('errors when token endpoint returns non-JSON response', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const state = 'state-bad-json';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(200, 'this is not json', { 'Content-Type': 'text/plain' });

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/parse/i);
      done();
    };

    strategy.authenticate(req);
  });

  it('errors on network failure during token exchange', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const state = 'state-net-error';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .replyWithError('ECONNRESET');

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/ECONNRESET/i);
      done();
    };

    strategy.authenticate(req);
  });

  it('fails when session has no stored state on callback', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      query: { code: 'auth-code', state: 'some-state' },
      session: {},
    };

    strategy.fail = (info) => {
      expect(info.message).toMatch(/state/i);
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  it('errors when token endpoint returns HTTP 4xx', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const state = 'state-http-error';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(401, { error: 'invalid_client' });

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/401/);
      done();
    };

    strategy.authenticate(req);
  });

  it('errors when id_token validation fails during callback', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const state = 'state-bad-token';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(200, {
        id_token: 'invalid.jwt.token',
        access_token: 'at',
        refresh_token: 'rt',
        expires_in: 600,
      });

    strategy.error = (err) => {
      expect(err).toBeInstanceOf(Error);
      done();
    };

    strategy.authenticate(req);
  });

  // ── req.query undefined → falls back to {} ───────────────────────────────

  it('handles req with no query property by redirecting to authorize', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = { session: {} }; // no query property at all

    strategy.redirect = (url) => {
      expect(url).toMatch(/etoro\.com\/sso/);
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  // ── Constructor validation branches ──────────────────────────────────────

  it('throws when options is null', () => {
    expect(() => new EToroStrategy(null, () => {}))
      .toThrow(/clientID/i);
  });

  it('throws when clientSecret is missing', () => {
    expect(() => new EToroStrategy(
      { clientID: CLIENT_ID, callbackURL: CALLBACK_URL },
      () => {}
    )).toThrow(/clientSecret/i);
  });

  it('throws when callbackURL is missing', () => {
    expect(() => new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET },
      () => {}
    )).toThrow(/callbackURL/i);
  });

  it('throws when verify is not a function', () => {
    expect(() => new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      'not-a-function'
    )).toThrow(/verify/i);
  });

  // ── error_description absent → falls back to 'unknown' ───────────────────

  it('uses "unknown" when error_description is absent on callback error', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      query: { error: 'server_error' }, // no error_description
      session: {},
    };

    strategy.fail = (info) => {
      expect(info.message).toBe('server_error: unknown');
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  // ── _handleCallback with req.session undefined (|| {} fallback) ───────────

  it('fails with state mismatch when req.session is undefined in callback', (done) => {
    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      () => {}
    );

    const req = {
      query: { code: 'auth-code', state: 'any-state' },
      // req.session deliberately absent
    };

    strategy.fail = (info) => {
      expect(info.message).toMatch(/state/i);
      done();
    };

    strategy.error = (err) => done(err);
    strategy.authenticate(req);
  });

  // ── verify callback error paths (lines 124-125) ───────────────────────────

  it('calls strategy.error when verify passes an error', (done) => {
    const verifyError = new Error('DB connection failed');
    const verify = (_idToken, _at, _rt, _profile, cb) => cb(verifyError);

    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      verify
    );

    const state = 'state-verify-err';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    createIdToken().then((idToken) => {
      nock('https://www.etoro.com')
        .post('/api/sso/v1/token')
        .reply(200, { id_token: idToken, access_token: 'at', refresh_token: 'rt', expires_in: 600 });

      nock('https://www.etoro.com')
        .get('/.well-known/jwks.json')
        .reply(200, { keys: [publicJwk] });

      strategy.error = (err) => {
        expect(err).toBe(verifyError);
        done();
      };

      strategy.fail = (info) => done(new Error(`Expected error, got fail: ${JSON.stringify(info)}`));
      strategy.authenticate(req);
    });
  });

  it('calls strategy.fail when verify returns no user', (done) => {
    const verify = (_idToken, _at, _rt, _profile, cb) => cb(null, false, { message: 'user not allowed' });

    const strategy = new EToroStrategy(
      { clientID: CLIENT_ID, clientSecret: CLIENT_SECRET, callbackURL: CALLBACK_URL },
      verify
    );

    const state = 'state-no-user';
    const req = {
      query: { code: 'auth-code', state },
      session: { 'etoro:state': state, 'etoro:code_verifier': 'test-verifier' },
    };

    createIdToken().then((idToken) => {
      nock('https://www.etoro.com')
        .post('/api/sso/v1/token')
        .reply(200, { id_token: idToken, access_token: 'at', refresh_token: 'rt', expires_in: 600 });

      nock('https://www.etoro.com')
        .get('/.well-known/jwks.json')
        .reply(200, { keys: [publicJwk] });

      strategy.fail = (info) => {
        expect(info.message).toBe('user not allowed');
        done();
      };

      strategy.error = (err) => done(err);
      strategy.authenticate(req);
    });
  });
});
