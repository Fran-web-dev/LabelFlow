import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AccessPayload {
  sub: string;
  type: 'access';
}

export const signAccessToken = (userId: string): string =>
  jwt.sign({ sub: userId, type: 'access' } satisfies AccessPayload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL,
    issuer: 'labelflow',
    audience: 'labelflow-api',
  } as jwt.SignOptions);

export const verifyAccessToken = (token: string): AccessPayload => {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { issuer: 'labelflow', audience: 'labelflow-api' });
  if (typeof payload === 'string' || payload.type !== 'access' || typeof payload.sub !== 'string') {
    throw new Error('Invalid token');
  }
  return { sub: payload.sub, type: 'access' };
};

export const hashToken = (token: string): string =>
  createHash('sha256').update(`${env.JWT_REFRESH_SECRET}:${token}`).digest('hex');

export const newOpaqueToken = (): string => randomBytes(48).toString('base64url');
export const newId = (): string => randomUUID();
