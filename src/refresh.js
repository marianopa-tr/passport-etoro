'use strict';

const https = require('node:https');
const http = require('node:http');
const { URL, URLSearchParams } = require('node:url');

const TOKEN_URL = 'https://www.etoro.com/api/sso/v1/token';

/**
 * Refresh all tokens using a refresh_token grant.
 *
 * eToro uses rotating refresh tokens — the old refresh_token is invalidated
 * after each use. The response contains ALL THREE new tokens:
 *   { id_token, access_token, refresh_token, token_type, expires_in }
 *
 * Callers MUST atomically store all three returned tokens.
 *
 * @param {string} clientID
 * @param {string} clientSecret
 * @param {string} refreshToken - Current (soon-to-be-invalid) refresh token
 * @returns {Promise<{id_token: string, access_token: string, refresh_token: string, token_type: string, expires_in: number}>}
 */
function refreshAccessToken(clientID, clientSecret, refreshToken) {
  if (!clientID) return Promise.reject(new TypeError('clientID is required'));
  if (!clientSecret) return Promise.reject(new TypeError('clientSecret is required'));
  if (!refreshToken) return Promise.reject(new TypeError('refreshToken is required'));

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: clientID,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  }).toString();

  return new Promise((resolve, reject) => {
    const parsed = new URL(TOKEN_URL);
    const transport = parsed.protocol === 'https:' ? https : http;

    const opts = {
      method: 'POST',
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const request = transport.request(opts, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (res.statusCode >= 400) {
            return reject(new Error(
              `Token refresh failed (${res.statusCode}): ${json.error || data}`
            ));
          }
          resolve(json);
        } catch (e) {
          reject(new Error(`Failed to parse refresh response: ${data}`));
        }
      });
    });

    request.on('error', reject);
    request.write(body);
    request.end();
  });
}

module.exports = { refreshAccessToken };
