'use strict';

const { createRemoteJWKSet, jwtVerify } = require('jose');

const JWKS_URL = 'https://www.etoro.com/.well-known/jwks.json';
const ISSUER = 'https://www.etoro.com';
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

let _jwks = null;
let _jwksCreatedAt = 0;

function getJWKS() {
  const now = Date.now();
  if (!_jwks || now - _jwksCreatedAt > CACHE_TTL_MS) {
    _jwks = createRemoteJWKSet(new URL(JWKS_URL));
    _jwksCreatedAt = now;
  }
  return _jwks;
}

/**
 * Validate an eToro ID token.
 *
 * 1. Fetch JWKS (cached for 1 hour)
 * 2. Verify JWT signature by kid
 * 3. Validate iss, aud, exp, iat
 * 4. Return decoded payload
 *
 * @param {string} idToken - Raw JWT string
 * @param {string} clientID - Expected audience (your client_id)
 * @returns {Promise<object>} Decoded JWT payload
 */
async function validateIdToken(idToken, clientID) {
  if (typeof idToken !== 'string' || idToken.length === 0) {
    throw new TypeError('idToken must be a non-empty string');
  }
  if (!clientID) {
    throw new TypeError('clientID is required');
  }
  const jwks = getJWKS();

  const { payload } = await jwtVerify(idToken, jwks, {
    issuer: ISSUER,
    audience: clientID,
  });

  const now = Math.floor(Date.now() / 1000);
  if (payload.iat && payload.iat > now + 60) {
    throw new Error(`iat claim is in the future: ${payload.iat}`);
  }

  return payload;
}

/** @internal Reset JWKS cache — for testing only. */
function _resetCache() {
  _jwks = null;
  _jwksCreatedAt = 0;
}

module.exports = { validateIdToken, _resetCache, ISSUER, JWKS_URL };
