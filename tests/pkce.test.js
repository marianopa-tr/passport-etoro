'use strict';

const crypto = require('node:crypto');
const { generateVerifier, generateChallenge } = require('../src/pkce');

describe('PKCE helpers', () => {
  describe('generateVerifier()', () => {
    it('returns a 43-character base64url string', () => {
      const verifier = generateVerifier();
      expect(verifier).toHaveLength(43);
    });

    it('uses only base64url characters (no padding)', () => {
      const verifier = generateVerifier();
      expect(verifier).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it('produces unique values on successive calls', () => {
      const a = generateVerifier();
      const b = generateVerifier();
      expect(a).not.toBe(b);
    });
  });

  describe('generateChallenge()', () => {
    it('throws TypeError when verifier is undefined', () => {
      expect(() => generateChallenge(undefined)).toThrow(TypeError);
      expect(() => generateChallenge(undefined)).toThrow(/verifier/i);
    });

    it('throws TypeError when verifier is null', () => {
      expect(() => generateChallenge(null)).toThrow(TypeError);
    });

    it('throws TypeError when verifier is empty string', () => {
      expect(() => generateChallenge('')).toThrow(TypeError);
      expect(() => generateChallenge('')).toThrow(/verifier/i);
    });

    it('throws TypeError when verifier is not a string', () => {
      expect(() => generateChallenge(123)).toThrow(TypeError);
    });

    it('returns a base64url string without padding', () => {
      const verifier = generateVerifier();
      const challenge = generateChallenge(verifier);
      expect(challenge).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it('is deterministic for the same verifier', () => {
      const verifier = generateVerifier();
      const c1 = generateChallenge(verifier);
      const c2 = generateChallenge(verifier);
      expect(c1).toBe(c2);
    });

    it('produces a valid SHA-256 base64url digest', () => {
      const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
      const expected = crypto
        .createHash('sha256')
        .update(verifier, 'ascii')
        .digest('base64url');
      expect(generateChallenge(verifier)).toBe(expected);
    });

    it('produces different challenges for different verifiers', () => {
      const v1 = generateVerifier();
      const v2 = generateVerifier();
      expect(generateChallenge(v1)).not.toBe(generateChallenge(v2));
    });
  });
});
