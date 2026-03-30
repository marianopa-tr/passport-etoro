'use strict';

const { SignJWT, exportJWK, generateKeyPair } = require('jose');
const nock = require('nock');
const { validateIdToken, _resetCache } = require('../src/token-validator');

const ISSUER = 'https://www.etoro.com';
const JWKS_URL = 'https://www.etoro.com/.well-known/jwks.json';
const CLIENT_ID = 'test-client-id';

let privateKey, publicJwk, kid;

beforeAll(async () => {
  const kp = await generateKeyPair('RS256');
  privateKey = kp.privateKey;
  publicJwk = await exportJWK(kp.publicKey);
  kid = 'test-kid-1';
  publicJwk.kid = kid;
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';
});

afterEach(() => {
  nock.cleanAll();
  _resetCache();
});

function mockJWKS(keys) {
  nock('https://www.etoro.com')
    .get('/.well-known/jwks.json')
    .reply(200, { keys: keys || [publicJwk] });
}

async function createToken(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const builder = new SignJWT({ sub: 'user-123', ...overrides.claims })
    .setProtectedHeader({ alg: 'RS256', kid: overrides.kid || kid })
    .setIssuedAt(overrides.iat || now)
    .setExpirationTime(overrides.exp || now + 600)
    .setIssuer(overrides.iss || ISSUER)
    .setAudience(overrides.aud || CLIENT_ID);

  return builder.sign(privateKey);
}

describe('validateIdToken()', () => {
  it('throws TypeError when idToken is not a string', async () => {
    await expect(validateIdToken(null, CLIENT_ID)).rejects.toThrow(TypeError);
    await expect(validateIdToken(null, CLIENT_ID)).rejects.toThrow(/idToken/i);
  });

  it('throws TypeError when idToken is empty string', async () => {
    await expect(validateIdToken('', CLIENT_ID)).rejects.toThrow(TypeError);
    await expect(validateIdToken('', CLIENT_ID)).rejects.toThrow(/idToken/i);
  });

  it('throws TypeError when clientID is missing', async () => {
    await expect(validateIdToken('some.jwt.token', null)).rejects.toThrow(TypeError);
    await expect(validateIdToken('some.jwt.token', null)).rejects.toThrow(/clientID/i);
  });

  it('validates a well-formed token and returns the payload', async () => {
    mockJWKS();
    const token = await createToken();
    const payload = await validateIdToken(token, CLIENT_ID);

    expect(payload.sub).toBe('user-123');
    expect(payload.iss).toBe(ISSUER);
    expect(payload.aud).toBe(CLIENT_ID);
  });

  it('rejects a token signed with an unknown key', async () => {
    const other = await generateKeyPair('RS256');
    const otherJwk = await exportJWK(other.publicKey);
    otherJwk.kid = 'wrong-kid';
    otherJwk.alg = 'RS256';
    otherJwk.use = 'sig';

    mockJWKS([otherJwk]);
    const token = await createToken();

    await expect(validateIdToken(token, CLIENT_ID)).rejects.toThrow();
  });

  it('rejects a token with wrong issuer', async () => {
    mockJWKS();
    const token = await createToken({ iss: 'https://evil.com' });

    await expect(validateIdToken(token, CLIENT_ID)).rejects.toThrow(/iss/i);
  });

  it('rejects a token with wrong audience', async () => {
    mockJWKS();
    const token = await createToken({ aud: 'wrong-client' });

    await expect(validateIdToken(token, CLIENT_ID)).rejects.toThrow(/aud/i);
  });

  it('rejects an expired token', async () => {
    mockJWKS();
    const past = Math.floor(Date.now() / 1000) - 3600;
    const token = await createToken({ iat: past - 600, exp: past });

    await expect(validateIdToken(token, CLIENT_ID)).rejects.toThrow(/expired|exp/i);
  });

  it('rejects a token with iat in the future', async () => {
    mockJWKS();
    const future = Math.floor(Date.now() / 1000) + 3600;
    const token = await createToken({ iat: future, exp: future + 600 });

    await expect(validateIdToken(token, CLIENT_ID)).rejects.toThrow(/iat/i);
  });

  it('caches JWKS and does not re-fetch within TTL', async () => {
    const scope = nock('https://www.etoro.com')
      .get('/.well-known/jwks.json')
      .once()
      .reply(200, { keys: [publicJwk] });

    const t1 = await createToken();
    await validateIdToken(t1, CLIENT_ID);

    const t2 = await createToken({ claims: { sub: 'user-456' } });
    const payload = await validateIdToken(t2, CLIENT_ID);

    expect(payload.sub).toBe('user-456');
    expect(scope.isDone()).toBe(true);
  });
});
