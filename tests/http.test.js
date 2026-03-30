'use strict';

const nock = require('nock');
const { postForm, DEFAULT_TIMEOUT_MS } = require('../src/http');

afterEach(() => {
  nock.cleanAll();
});

describe('postForm()', () => {
  it('posts form-encoded data and returns parsed JSON', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token', 'grant_type=authorization_code&code=abc')
      .reply(200, { access_token: 'at', id_token: 'it' });

    const result = await postForm(
      'https://www.etoro.com/api/sso/v1/token',
      'grant_type=authorization_code&code=abc'
    );

    expect(result.access_token).toBe('at');
    expect(result.id_token).toBe('it');
  });

  it('rejects on HTTP 4xx with error message', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(401, { error: 'invalid_client' });

    await expect(
      postForm('https://www.etoro.com/api/sso/v1/token', 'body=x')
    ).rejects.toThrow(/401/);
  });

  it('rejects on non-JSON response', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .reply(200, 'not json');

    await expect(
      postForm('https://www.etoro.com/api/sso/v1/token', 'body=x')
    ).rejects.toThrow(/parse/i);
  });

  it('rejects on network error', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .replyWithError('ECONNREFUSED');

    await expect(
      postForm('https://www.etoro.com/api/sso/v1/token', 'body=x')
    ).rejects.toThrow(/ECONNREFUSED/);
  });

  it('rejects with timeout error when server does not respond in time', async () => {
    nock('https://www.etoro.com')
      .post('/api/sso/v1/token')
      .delay(500)
      .reply(200, { ok: true });

    await expect(
      postForm('https://www.etoro.com/api/sso/v1/token', 'body=x', 50)
    ).rejects.toThrow(/timed out/i);
  }, 5000);

  it('has a default timeout of 10 seconds', () => {
    expect(DEFAULT_TIMEOUT_MS).toBe(10_000);
  });
});
