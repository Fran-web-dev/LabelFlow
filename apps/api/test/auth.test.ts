import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { app, resetDb, signup } from './helpers';

describe('auth', () => {
  beforeAll(resetDb);

  it('registers, returns an access token and a refresh cookie', async () => {
    const u = await signup('Ada Lovelace', 'Analytical Engines');
    expect(u.token).toBeTruthy();
    expect(u.cookie).toMatch(/^lf_refresh=/);
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${u.token}`);
    expect(me.status).toBe(200);
    expect(me.body.memberships[0]).toMatchObject({ organizationName: 'Analytical Engines', role: 'ADMIN' });
  });

  it('rejects bad credentials and weak passwords', async () => {
    const bad = await request(app).post('/api/auth/login').send({ email: 'nobody@test.dev', password: 'whatever1' });
    expect(bad.status).toBe(401);
    const weak = await request(app).post('/api/auth/register').send({ name: 'X Y', email: 'w@test.dev', password: 'short' });
    expect(weak.status).toBe(400);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const u = await signup();
    const first = await request(app).post('/api/auth/refresh').set('Cookie', u.cookie);
    expect(first.status).toBe(200);
    const rotated = String(first.headers['set-cookie']?.[0] ?? '').split(';')[0] ?? '';
    expect(rotated).not.toBe(u.cookie);

    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', u.cookie);
    expect(reuse.status).toBe(401);
    const afterReuse = await request(app).post('/api/auth/refresh').set('Cookie', rotated);
    expect(afterReuse.status).toBe(401);
  });

  it('requires a token on protected routes', async () => {
    expect((await request(app).get('/api/projects')).status).toBe(401);
    expect((await request(app).get('/api/projects').set('Authorization', 'Bearer nope')).status).toBe(401);
  });
});
