import { Strategy } from 'passport';

export interface EToroStrategyOptions {
  clientID: string;
  clientSecret: string;
  callbackURL: string;
  scope?: string;
}

export interface EToroProfile {
  id: string;
  provider: 'etoro';
}

export type VerifyCallback = (
  err: any,
  user?: Express.User | false,
  info?: object
) => void;

export type VerifyFunction = (
  idToken: string,
  accessToken: string,
  refreshToken: string,
  profile: EToroProfile,
  done: VerifyCallback
) => void;

export class EToroStrategy extends Strategy {
  name: 'etoro';

  constructor(options: EToroStrategyOptions, verify: VerifyFunction);

  authenticate(req: any, options?: object): void;
}

export interface TokenResponse {
  id_token: string;
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

export function refreshAccessToken(
  clientID: string,
  clientSecret: string,
  refreshToken: string
): Promise<TokenResponse>;

export interface IdTokenPayload {
  sub: string;
  iss: string;
  aud: string;
  exp: number;
  iat: number;
  [key: string]: unknown;
}

export function validateIdToken(
  idToken: string,
  clientID: string
): Promise<IdTokenPayload>;
