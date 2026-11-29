import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodType, ZodTypeDef } from 'zod';
import { badRequest } from './errors';

export const handler =
  (fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res)
      .then((result) => {
        if (!res.headersSent && result !== undefined) res.json(result);
      })
      .catch(next);
  };

export const parse = <T>(schema: ZodType<T, ZodTypeDef, unknown>, value: unknown): T => {
  const result = schema.safeParse(value);
  if (!result.success) throw badRequest('Validation failed', result.error.flatten());
  return result.data;
};

export const param = (req: Request, name: string): string => {
  const value = req.params[name];
  if (!value || !/^[0-9a-f-]{36}$/i.test(value)) throw badRequest(`Invalid ${name}`);
  return value;
};

export const paginate = <T>(data: T[], total: number, page: number, pageSize: number) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
});
