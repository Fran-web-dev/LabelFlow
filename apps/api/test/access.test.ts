import { beforeAll, describe, expect, it } from 'vitest';
import { addMember, as, resetDb, signup, type TestUser } from './helpers';

describe('organization isolation and RBAC', () => {
  let a: TestUser;
  let b: TestUser;
  let datasetId: string;

  beforeAll(async () => {
    await resetDb();
    a = await signup('Alice', 'Org A');
    b = await signup('Bob', 'Org B');
    const project = await as(a).post('/api/projects').send({ name: 'Secret project' });
    const ds = await as(a)
      .post('/api/datasets')
      .send({ projectId: project.body.id, name: 'Private set', dataType: 'IMAGE', taskType: 'OBJECT_DETECTION', classes: [{ name: 'cat', color: '#ff0000' }] });
    datasetId = ds.body.id;
  });

  it('blocks access to another organization even with a forged header', async () => {
    const forged = await as({ ...b, orgId: a.orgId }).get('/api/projects');
    expect(forged.status).toBe(403);
    const direct = await as(b).get(`/api/datasets/${datasetId}`);
    expect(direct.status).toBe(404);
    const list = await as(b).get('/api/datasets');
    expect(list.body.data).toHaveLength(0);
  });

  it('enforces roles on the backend', async () => {
    const annotator = await addMember(a, 'ANNOTATOR', 'Ann');
    const reviewer = await addMember(a, 'REVIEWER', 'Rev');
    expect((await as(annotator).post('/api/projects').send({ name: 'Nope' })).status).toBe(403);
    expect((await as(annotator).delete(`/api/datasets/${datasetId}`)).status).toBe(403);
    expect((await as(annotator).get('/api/reviews')).status).toBe(403);
    expect((await as(reviewer).get('/api/reviews')).status).toBe(200);
    expect((await as(annotator).get('/api/datasets')).status).toBe(200);
  });

  it('keeps at least one admin', async () => {
    const members = await as(a).get(`/api/organizations/${a.orgId}/members`);
    const self = members.body.find((m: { userId: string }) => m.userId === a.userId);
    const res = await as(a).patch(`/api/organizations/${a.orgId}/members/${self.id}`).send({ role: 'ANNOTATOR' });
    expect(res.status).toBe(400);
  });
});
