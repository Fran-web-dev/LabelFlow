import { beforeAll, describe, expect, it } from 'vitest';
import { addMember, as, resetDb, signup, tinyPng, type TestUser } from './helpers';

describe('annotation workflow', () => {
  let admin: TestUser;
  let annA: TestUser;
  let annB: TestUser;
  let reviewer: TestUser;
  let datasetId: string;
  let carId: string;

  beforeAll(async () => {
    await resetDb();
    admin = await signup('Admin', 'Workflow Org');
    annA = await addMember(admin, 'ANNOTATOR', 'Annotator A');
    annB = await addMember(admin, 'ANNOTATOR', 'Annotator B');
    reviewer = await addMember(admin, 'REVIEWER', 'Reviewer');
    const project = await as(admin).post('/api/projects').send({ name: 'Detection' });
    const ds = await as(admin)
      .post('/api/datasets')
      .send({ projectId: project.body.id, name: 'Streets', dataType: 'IMAGE', taskType: 'OBJECT_DETECTION', classes: [{ name: 'car', color: '#22d3ee' }] });
    datasetId = ds.body.id;
    carId = ds.body.classes[0].id;
  });

  it('validates uploads by content, not just extension', async () => {
    const res = await as(admin)
      .post(`/api/datasets/${datasetId}/upload`)
      .attach('files', tinyPng(), 'ok.png')
      .attach('files', Buffer.from('not an image'), 'fake.png')
      .attach('files', tinyPng(), 'wrong.jpg');
    expect(res.status).toBe(201);
    expect(res.body.created).toBe(1);
    const rejected = res.body.files.filter((f: { status: string }) => f.status === 'rejected');
    expect(rejected).toHaveLength(2);
    const items = await as(admin).get(`/api/datasets/${datasetId}/items`);
    expect(items.body.data[0]).toMatchObject({ width: 8, height: 6, status: 'UNLABELED' });
  });

  it('runs lock → save → submit → reject → resubmit → approve → export', async () => {
    const created = await as(admin).post('/api/tasks').send({ datasetId, assigneeId: annA.userId, priority: 'HIGH' });
    expect(created.body.created).toBe(1);
    const tasks = await as(annA).get('/api/tasks?mine=true');
    const taskId = tasks.body.data[0].id as string;

    expect((await as(annB).post(`/api/tasks/${taskId}/lock`)).status).toBe(403);
    expect((await as(annA).post(`/api/tasks/${taskId}/lock`)).status).toBe(200);
    expect((await as(admin).post(`/api/tasks/${taskId}/lock`)).status).toBe(409);

    const bad = await as(annA).put(`/api/tasks/${taskId}/annotations`).send({ annotations: [{ kind: 'BBOX', classId: carId, bbox: { x: 0.8, y: 0, width: 0.5, height: 0.2 } }] });
    expect(bad.status).toBe(400);
    const box = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };
    const saved = await as(annA).put(`/api/tasks/${taskId}/annotations`).send({ annotations: [{ kind: 'BBOX', classId: carId, bbox: box }] });
    expect(saved.status).toBe(200);
    expect(saved.body.annotations[0].bbox).toEqual(box);

    expect((await as(annA).post(`/api/tasks/${taskId}/submit`)).status).toBe(200);
    expect((await as(annA).put(`/api/tasks/${taskId}/annotations`).send({ annotations: [] })).status).toBe(409);

    expect((await as(reviewer).post(`/api/reviews/${taskId}/reject`).send({})).status).toBe(400);
    const rejected = await as(reviewer).post(`/api/reviews/${taskId}/reject`).send({ comment: 'Box is too loose' });
    expect(rejected.body.status).toBe('REJECTED');

    await as(annA).post(`/api/tasks/${taskId}/lock`);
    await as(annA).post(`/api/tasks/${taskId}/submit`);
    const approved = await as(reviewer).post(`/api/reviews/${taskId}/approve`).send({});
    expect(approved.body.status).toBe('APPROVED');
    expect((await as(reviewer).post(`/api/reviews/${taskId}/approve`).send({})).status).toBe(409);

    const exp = await as(admin).post(`/api/datasets/${datasetId}/export`).send({ format: 'JSONL', approvedOnly: true });
    expect(exp.status).toBe(201);
    const file = await as(admin).get(`/api/exports/${exp.body.id}/download`).buffer(true).parse((res, cb) => {
      let data = '';
      res.on('data', (c: Buffer) => (data += c.toString()));
      res.on('end', () => cb(null, data));
    });
    const lines = String(file.body).trim().split('\n').map((l) => JSON.parse(l));
    expect(lines).toEqual([{ image: 'ok.png', width: 8, height: 6, status: 'APPROVED', annotations: [{ class: 'car', bbox: [0.1, 0.2, 0.3, 0.4] }] }]);

    const analytics = await as(admin).get('/api/analytics/overview');
    expect(analytics.body.totals).toMatchObject({ items: 1, annotatedItems: 1, completedTasks: 1, annotations: 1 });
    expect(analytics.body.quality).toMatchObject({ approvalRate: 50, rejectionRate: 50, reviewedCount: 2, completionRate: 100 });
  });

  it('stores text spans with exact offsets', async () => {
    const project = await as(admin).post('/api/projects').send({ name: 'NLP' });
    const ds = await as(admin)
      .post('/api/datasets')
      .send({ projectId: project.body.id, name: 'NER', dataType: 'TEXT', taskType: 'NER', classes: [{ name: 'ORGANIZATION', color: '#22d3ee' }] });
    const up = await as(admin)
      .post(`/api/datasets/${ds.body.id}/upload`)
      .attach('files', Buffer.from('{"text":"OpenAI develops AI."}\n{"text":"Second line"}\n'), 'news.jsonl');
    expect(up.body.created).toBe(2);
    await as(admin).post('/api/tasks').send({ datasetId: ds.body.id, assigneeId: annB.userId });
    const tasks = await as(annB).get(`/api/tasks?mine=true&datasetId=${ds.body.id}&sort=createdAt&order=asc`);
    const detail = await as(annB).get(`/api/tasks/${tasks.body.data[0].id}`);
    const text: string = detail.body.itemDetail.text;
    const taskId = detail.body.id;
    await as(annB).post(`/api/tasks/${taskId}/lock`);
    const wrong = await as(annB).put(`/api/tasks/${taskId}/annotations`).send({ annotations: [{ kind: 'SPAN', classId: ds.body.classes[0].id, span: { start: 1, end: 7, text: 'OpenAI' } }] });
    expect(wrong.status).toBe(400);
    const start = text.indexOf('OpenAI');
    if (start >= 0) {
      const ok = await as(annB).put(`/api/tasks/${taskId}/annotations`).send({ annotations: [{ kind: 'SPAN', classId: ds.body.classes[0].id, span: { start, end: start + 6, text: 'OpenAI' } }] });
      expect(ok.status).toBe(200);
      expect(ok.body.annotations[0].span).toEqual({ start, end: start + 6, text: 'OpenAI' });
    }
  });
});
