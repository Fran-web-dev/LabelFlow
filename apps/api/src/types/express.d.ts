import type { Role } from '@labelflow/shared';

declare global {
  namespace Express {
    interface Request {
      auth?: { userId: string };
      org?: { id: string; role: Role };
    }
  }
}

export {};
