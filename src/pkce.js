'use strict';

const { randomBytes, createHash } = require('node:crypto');

/**
 * Generate a PKCE code_verifier (RFC 7636 §4.1).
 * 32 random bytes → base64url (no padding) → 43 characters.
 * @returns {string}
 */
function generateVerifier() {
  return randomBytes(32).toString('base64url');
}

/**
 * Derive a PKCE code_challenge from a code_verifier (RFC 7636 §4.2, S256).
 * SHA-256(verifier) → base64url (no padding).
 * @param {string} verifier
 * @returns {string}
 */
function generateChallenge(verifier) {
  if (typeof verifier !== 'string' || verifier.length === 0) {
    throw new TypeError('verifier must be a non-empty string');
  }
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

module.exports = { generateVerifier, generateChallenge };
