'use strict';

const nock = require('nock');
const { refreshAccessToken } = require('../src/refresh');

const CLIENT_ID = 'test-client-id';
const CLIENT_SECRET = 'test-client-secret';
const OLD_REFRESH_TOKEN = 'old-refresh-token-abc';

afterEach(() => {
  nock.cleanAll();
});

describe('refreshAccessToken()', () => {
  it('throws TypeError when clientID is missing', async () => {
    await expect(refreshAccessToken(null, 'secret', 'token')).rejects.toThrow(TypeError);
    await expect(refreshAccessToken(null, 'secret', 'token')).rejects.toThrow(/clientID/i);
  });

  it('throws TypeError when clientSecret is missing', async () => {
    await expect(refreshAccessToken('id', null, 'token')).rejects.toThrow(TypeError);
    await expect(refreshAccessToken('id', null, 'token')).rejects.toThrow(/clientSecret/i);
  });

  it('throws TypeError when refreshToken is missing', async () => {
    await expect(refreshAccessToken('id', 'secret', null)).rejects.toThrow(TypeError);
    await expect(refreshAccessToken('id', 'secret', null)).rejects.toThrow(/refreshToken/i);
  });

  it('throws TypeError when refreshToken is empty string', async () => {
    await expect(refreshAccessToken('id', 'secret', '')).rejects.toThrow(TypeError);
  });

  it('returns all three tokens from a successful refresh', async () => {
    const mockResponse = {
      id_token: 'new-id-token-jwt',
      access_token: 'new-access-token-jwt',
      refresh_token: 'new-refresh-token-jwt',
      token_type: 'https://etoro.com/auth/access_token',
      expires_in: 600,
    };

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token', (body) => {
        return (
          body.grant_type === 'refresh_token' &&
          body.refresh_token === OLD_REFRESH_TOKEN &&
          body.client_id === CLIENT_ID &&
          body.client_secret === CLIENT_SECRET
        );
      })
      .reply(200, mockResponse);

    const result = await refreshAccessToken(CLIENT_ID, CLIENT_SECRET, OLD_REFRESH_TOKEN);

    expect(result.id_token).toBe('new-id-token-jwt');
    expect(result.access_token).toBe('new-access-token-jwt');
    expect(result.refresh_token).toBe('new-refresh-token-jwt');
    expect(result.expires_in).toBe(600);
    expect(result.token_type).toBe('https://etoro.com/auth/access_token');
  });

  it('sends correct form-encoded body to token endpoint', async () => {
    let capturedBody;

    nock('https://www.etoro.com')
      .post('/api/sso/v1/token', (body) => {
        capturedBody = body;
        return true;
      })
      .reply(200, {
        id_token: 'x',
        access_token: 'y',
        refresh_token: 'z',
        token_type: 'bearer',
        expires_in: 600,
      });

    await refreshAccessToken(CLIENT_ID, CLIENT_SECRET, OLD_REFRESH_TOKEN);

    expect(capturedBody.grant_type).toBe('refresh_token');
    expect(capturedBody.client_id).toBe(CLIENT_ID);
    expect(capturedBody.client_secret).toBe(CLIENT_SECRET);
    expect(capturedBody.refresh_token).toBe(OLD_REFRESH_TOKEN);
  });

  it('throws on HTTP error response', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(400, { error: 'invalid_grant', error_description: 'Refresh token expired' });

    await expect(
      refreshAccessToken(CLIENT_ID, CLIENT_SECRET, OLD_REFRESH_TOKEN)
    ).rejects.toThrow(/400|invalid_grant/);
  });

  it('throws on network error', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .replyWithError('ECONNREFUSED');

    await expect(
      refreshAccessToken(CLIENT_ID, CLIENT_SECRET, OLD_REFRESH_TOKEN)
    ).rejects.toThrow(/ECONNREFUSED/);
  });
});
