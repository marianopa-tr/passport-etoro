'use strict';

const { randomBytes } = require('node:crypto');
const https = require('node:https');
const http = require('node:http');
const { URL, URLSearchParams } = require('node:url');
const passport = require('passport');
const { generateVerifier, generateChallenge } = require('./pkce');
const { validateIdToken } = require('./token-validator');

const AUTHORIZATION_URL = 'https://www.etoro.com/sso';
const TOKEN_URL = 'https://www.etoro.com/api/sso/v1/token';

/**
 * Passport.js strategy for eToro SSO (OAuth 2.0 + PKCE).
 *
 * @param {object} options
 * @param {string} options.clientID
 * @param {string} options.clientSecret
 * @param {string} options.callbackURL
 * @param {string} [options.scope='openid']
 * @param {function} verify - (idToken, accessToken, refreshToken, profile, done)
 */
function EToroStrategy(options, verify) {
  if (!options || !options.clientID) throw new TypeError('clientID is required');
  if (!options.clientSecret) throw new TypeError('clientSecret is required');
  if (!options.callbackURL) throw new TypeError('callbackURL is required');
  if (typeof verify !== 'function') throw new TypeError('verify callback is required');

  passport.Strategy.call(this);

  this.name = 'etoro';
  this._clientID = options.clientID;
  this._clientSecret = options.clientSecret;
  this._callbackURL = options.callbackURL;
  this._scope = options.scope || 'openid';
  this._verify = verify;
}

Object.setPrototypeOf(EToroStrategy.prototype, passport.Strategy.prototype);

/**
 * Authenticate request.
 * If no `code` query param → redirect to eToro SSO with PKCE.
 * If `code` present → exchange for tokens, validate id_token, build profile.
 */
EToroStrategy.prototype.authenticate = function authenticate(req) {
  const query = req.query || {};

  if (query.error) {
    return this.fail({ message: `${query.error}: ${query.error_description || 'unknown'}` });
  }

  if (!query.code) {
    return this._redirectToAuthorize(req);
  }

  this._handleCallback(req);
};

EToroStrategy.prototype._redirectToAuthorize = function _redirectToAuthorize(req) {
  const state = randomBytes(32).toString('hex');
  const codeVerifier = generateVerifier();
  const codeChallenge = generateChallenge(codeVerifier);

  if (!req.session) {
    return this.error(new Error('passport-etoro requires session support. Use express-session or similar.'));
  }
  req.session['etoro:state'] = state;
  req.session['etoro:code_verifier'] = codeVerifier;

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: this._clientID,
    redirect_uri: this._callbackURL,
    scope: this._scope,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });

  this.redirect(`${AUTHORIZATION_URL}?${params.toString()}`);
};

EToroStrategy.prototype._handleCallback = function _handleCallback(req) {
  const { code, state } = req.query;
  const session = req.session || {};
  const expectedState = session['etoro:state'];
  const codeVerifier = session['etoro:code_verifier'];

  delete session['etoro:state'];
  delete session['etoro:code_verifier'];

  if (!state || state !== expectedState) {
    return this.fail({ message: 'State mismatch — possible CSRF attack' });
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: this._callbackURL,
    client_id: this._clientID,
    client_secret: this._clientSecret,
    code_verifier: codeVerifier,
  });

  const self = this;

  postForm(TOKEN_URL, body.toString(), (err, data) => {
    if (err) return self.error(err);

    const { id_token: rawIdToken, access_token: accessToken, refresh_token: refreshToken } = data;

    if (!rawIdToken) {
      return self.error(new Error('Token response missing id_token'));
    }

    validateIdToken(rawIdToken, self._clientID)
      .then((payload) => {
        const profile = {
          id: payload.sub,
          provider: 'etoro',
        };

        self._verify(rawIdToken, accessToken, refreshToken, profile, (verifyErr, user, info) => {
          if (verifyErr) return self.error(verifyErr);
          if (!user) return self.fail(info);
          self.success(user, info);
        });
      })
      .catch((validationErr) => self.error(validationErr));
  });
};

/**
 * POST form-encoded data to a URL. Works for both http and https.
 * @param {string} url
 * @param {string} body - URL-encoded form body
 * @param {function} cb - (err, parsedJSON)
 */
function postForm(url, body, cb) {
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
          return cb(new Error(`Token endpoint returned ${res.statusCode}: ${data}`));
        }
        cb(null, json);
      } catch (e) {
        cb(new Error(`Failed to parse token response: ${data}`));
      }
    });
  });

  request.on('error', cb);
  request.write(body);
  request.end();
}

module.exports = EToroStrategy;
