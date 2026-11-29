import { Router, type Response } from 'express';
import { changePasswordSchema, loginSchema, registerSchema, updateProfileSchema } from '@labelflow/shared';
import { isProd } from '../../config/env';
import { handler, parse } from '../../lib/http';
import { requireAuth, userId } from '../../middleware/auth';
import { authLimiter } from '../../middleware/rate-limit';
import * as auth from './auth.service';

export const REFRESH_COOKIE = 'lf_refresh';

const setRefreshCookie = (res: Response, s: auth.Session) => {
  res.cookie(REFRESH_COOKIE, s.refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'strict',
    path: '/api/auth',
    expires: s.refreshExpiresAt,
  });
};

const body = (s: auth.Session) => ({ accessToken: s.accessToken, user: s.user, memberships: s.memberships });

export const authRouter = Router();

authRouter.post(
  '/register',
  authLimiter,
  handler(async (req, res) => {
    const s = await auth.register(parse(registerSchema, req.body));
    setRefreshCookie(res, s);
    res.status(201).json(body(s));
  }),
);

authRouter.post(
  '/login',
  authLimiter,
  handler(async (req, res) => {
    const s = await auth.login(parse(loginSchema, req.body));
    setRefreshCookie(res, s);
    return body(s);
  }),
);

authRouter.post(
  '/refresh',
  authLimiter,
  handler(async (req, res) => {
    try {
      const s = await auth.refresh(req.cookies?.[REFRESH_COOKIE] as string | undefined);
      setRefreshCookie(res, s);
      return body(s);
    } catch (e) {
      res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
      throw e;
    }
  }),
);

authRouter.post(
  '/logout',
  handler(async (req, res) => {
    await auth.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    res.status(204).end();
  }),
);

authRouter.get('/me', requireAuth, handler((req) => auth.me(userId(req))));
authRouter.patch(
  '/me',
  requireAuth,
  handler((req) => auth.updateProfile(userId(req), parse(updateProfileSchema, req.body).name)),
);
authRouter.post(
  '/password',
  requireAuth,
  handler(async (req, res) => {
    const input = parse(changePasswordSchema, req.body);
    await auth.changePassword(userId(req), input.currentPassword, input.newPassword);
    res.status(204).end();
  }),
);
