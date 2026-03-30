'use strict';

const https = require('node:https');
const http = require('node:http');
const { URL } = require('node:url');

const DEFAULT_TIMEOUT_MS = 10_000;

/**
 * POST form-encoded data to a URL and parse the JSON response.
 *
 * @param {string} url - Absolute URL to POST to
 * @param {string} body - URL-encoded form body
 * @param {number} [timeoutMs] - Request timeout in ms (default: 10 000)
 * @returns {Promise<object>} Parsed JSON response
 */
function postForm(url, body, timeoutMs) {
  const timeout = typeof timeoutMs === 'number' ? timeoutMs : DEFAULT_TIMEOUT_MS;
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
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
              `Token endpoint returned ${res.statusCode}: ${json.error || data}`
            ));
          }
          resolve(json);
        } catch (e) {
          reject(new Error(`Failed to parse token response: ${data}`));
        }
      });
    });

    request.setTimeout(timeout, () => {
      request.destroy(new Error(`Request timed out after ${timeout}ms`));
    });

    request.on('error', reject);
    request.write(body);
    request.end();
  });
}

module.exports = { postForm, DEFAULT_TIMEOUT_MS };
