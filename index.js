'use strict';

const EToroStrategy = require('./src/strategy');
const { refreshAccessToken } = require('./src/refresh');
const { validateIdToken } = require('./src/token-validator');

module.exports = { EToroStrategy, refreshAccessToken, validateIdToken };
