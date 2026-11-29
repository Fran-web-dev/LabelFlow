import { PNG } from 'pngjs';
import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';

export const app = createApp();

export const resetDb = async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
};

export interface TestUser {
  token: string;
  orgId: string;
  userId: string;
  cookie: string;
}

let n = 0;
export const signup = async (name = 'Test User', orgName?: string): Promise<TestUser> => {
  n += 1;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email: `user${n}-${Date.now()}@test.dev`, password: 'secret123', organizationName: orgName });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return {
    token: res.body.accessToken,
    orgId: res.body.memberships[0].organizationId,
    userId: res.body.user.id,
    cookie: String(res.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '',
  };
};

export const addMember = async (owner: TestUser, role: 'ADMIN' | 'PROJECT_MANAGER' | 'ANNOTATOR' | 'REVIEWER', name: string = role) => {
  const email = `${role.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@test.dev`;
  const inv = await request(app)
    .post(`/api/organizations/${owner.orgId}/invitations`)
    .set('Authorization', `Bearer ${owner.token}`)
    .send({ email, role });
  if (inv.status !== 201) throw new Error(`invite failed: ${JSON.stringify(inv.body)}`);
  const token = String(inv.body.inviteUrl).split('/invite/')[1];
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'secret123', inviteToken: token });
  if (res.status !== 201) throw new Error(`invite signup failed: ${JSON.stringify(res.body)}`);
  return { token: res.body.accessToken as string, orgId: owner.orgId, userId: res.body.user.id as string, cookie: '' };
};

export const as = (u: TestUser) => ({
  get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${u.token}`).set('X-Organization-Id', u.orgId),
  post: (url: string) => request(app).post(url).set('Authorization', `Bearer ${u.token}`).set('X-Organization-Id', u.orgId),
  put: (url: string) => request(app).put(url).set('Authorization', `Bearer ${u.token}`).set('X-Organization-Id', u.orgId),
  patch: (url: string) => request(app).patch(url).set('Authorization', `Bearer ${u.token}`).set('X-Organization-Id', u.orgId),
  delete: (url: string) => request(app).delete(url).set('Authorization', `Bearer ${u.token}`).set('X-Organization-Id', u.orgId),
});

export const tinyPng = (w = 8, h = 6): Buffer => {
  const png = new PNG({ width: w, height: h });
  png.data.fill(200);
  return PNG.sync.write(png);
};
