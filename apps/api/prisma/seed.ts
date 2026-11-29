/* Demo data for local development. WARNING: wipes every table in DATABASE_URL first. */
import { PrismaClient, type Prisma, type Role, type TaskStatus } from '@prisma/client';
import { hashPassword } from '../src/lib/password';
import { storage } from '../src/storage';
import { rng } from './seed/raster';
import { streetScene, vehicleShot } from './seed/scenes';

const prisma = new PrismaClient();
const PASSWORD = 'labelflow123';
const DAY = 86_400_000;
const rand = rng(2026);
const ago = (days: number, hours = 0) => new Date(Date.now() - days * DAY - hours * 3_600_000);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)] as T;

const wipe = async () => {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
};

type Plan = { status: TaskStatus; assignee: string | null; day: number };

const planStatuses = (n: number, annotators: string[], mix: [TaskStatus, number][]): Plan[] => {
  const statuses: TaskStatus[] = mix.flatMap(([s, k]) => Array<TaskStatus>(k).fill(s));
  while (statuses.length < n) statuses.push('PENDING');
  return statuses.slice(0, n).map((status, i) => ({
    status,
    assignee: status === 'PENDING' && i % 2 === 0 ? null : (annotators[i % annotators.length] as string),
    day: Math.floor(1 + rand() * 27),
  }));
};

const main = async () => {
  await wipe();
  const passwordHash = await hashPassword(PASSWORD);
  const mk = (email: string, name: string) => prisma.user.create({ data: { email, name, passwordHash, createdAt: ago(40) } });
  const [admin, pm, priya, lucas, amara, sofia, outsider] = await Promise.all([
    mk('admin@labelflow.dev', 'Maya Chen'),
    mk('pm@labelflow.dev', 'Daniel Ortiz'),
    mk('annotator@labelflow.dev', 'Priya Nair'),
    mk('lucas@labelflow.dev', 'Lucas Silva'),
    mk('amara@labelflow.dev', 'Amara Okafor'),
    mk('reviewer@labelflow.dev', 'Sofia Rossi'),
    mk('outsider@acme.dev', 'Oliver Grant'),
  ]);
  const org = await prisma.organization.create({ data: { name: 'Northwind AI', slug: 'northwind-ai', createdAt: ago(40) } });
  const other = await prisma.organization.create({ data: { name: 'Acme Robotics', slug: 'acme-robotics', createdAt: ago(30) } });
  const members: [string, Role][] = [
    [admin.id, 'ADMIN'],
    [pm.id, 'PROJECT_MANAGER'],
    [priya.id, 'ANNOTATOR'],
    [lucas.id, 'ANNOTATOR'],
    [amara.id, 'ANNOTATOR'],
    [sofia.id, 'REVIEWER'],
  ];
  await prisma.organizationMember.createMany({ data: members.map(([userId, role]) => ({ organizationId: org.id, userId, role, createdAt: ago(39) })) });
  await prisma.organizationMember.create({ data: { organizationId: other.id, userId: outsider.id, role: 'ADMIN' } });
  await prisma.project.create({ data: { organizationId: other.id, name: 'Warehouse Robots', createdById: outsider.id } });

  const log = (action: string, entityType: string, entityId: string | null, actorId: string, createdAt: Date, meta: Prisma.InputJsonValue = {}) =>
    prisma.activityLog.create({ data: { organizationId: org.id, action, entityType, entityId, actorId, createdAt, meta } });

  const mobility = await prisma.project.create({
    data: { organizationId: org.id, name: 'Urban Mobility Perception', description: 'Perception datasets for street-level driver assistance models.', createdById: pm.id, createdAt: ago(35) },
  });
  const nlp = await prisma.project.create({
    data: { organizationId: org.id, name: 'Customer Insights NLP', description: 'Entity extraction and sentiment models for support and news feeds.', createdById: pm.id, createdAt: ago(33) },
  });
  await log('project.created', 'project', mobility.id, pm.id, ago(35), { name: mobility.name });
  await log('project.created', 'project', nlp.id, pm.id, ago(33), { name: nlp.name });

  const annotators = [priya.id, lucas.id, amara.id];

  /** Creates the task, annotations, reviews and activity for one item according to its planned status. */
  const workItem = async (
    datasetId: string,
    itemId: string,
    plan: Plan,
    annotations: { classId: string; kind: 'BBOX' | 'SPAN' | 'CLASSIFICATION'; data: Prisma.InputJsonValue }[],
  ) => {
    const created = ago(plan.day + 2);
    const worked = ago(plan.day, 3);
    const submitted = ago(plan.day, 1);
    const reviewed = new Date(submitted.getTime() + (20 + rand() * 300) * 60_000);
    const task = await prisma.annotationTask.create({
      data: {
        organizationId: org.id,
        datasetId,
        itemId,
        status: plan.status,
        priority: pick(['LOW', 'MEDIUM', 'MEDIUM', 'HIGH', 'URGENT'] as const),
        dueDate: ago(-(3 + Math.floor(rand() * 10))),
        assigneeId: plan.assignee,
        submittedAt: ['SUBMITTED', 'APPROVED', 'REJECTED'].includes(plan.status) ? submitted : null,
        createdById: pm.id,
        createdAt: created,
      },
    });
    if (plan.assignee) await prisma.taskAssignment.create({ data: { taskId: task.id, userId: plan.assignee, assignedById: pm.id, createdAt: created } });
    if (plan.status === 'PENDING' || !plan.assignee) return;
    const keep = plan.status === 'IN_PROGRESS' ? annotations.slice(0, Math.max(1, Math.ceil(annotations.length / 2))) : plan.status === 'REJECTED' ? annotations.slice(0, -1) : annotations;
    if (keep.length) {
      await prisma.annotation.createMany({
        data: keep.map((a) => ({ organizationId: org.id, itemId, taskId: task.id, classId: a.classId, kind: a.kind, data: a.data, createdById: plan.assignee as string, updatedById: plan.assignee as string, createdAt: worked, updatedAt: worked })),
      });
    }
    await prisma.datasetItem.update({ where: { id: itemId }, data: { status: plan.status === 'IN_PROGRESS' ? 'IN_PROGRESS' : plan.status } });
    if (plan.status === 'IN_PROGRESS') return;
    await log('task.submitted', 'task', task.id, plan.assignee, submitted, { annotations: keep.length });
    if (plan.status === 'APPROVED' || plan.status === 'REJECTED') {
      const reviewer = rand() > 0.3 ? sofia.id : pm.id;
      const comment = plan.status === 'REJECTED' ? 'One object is missing a label. Please annotate every visible instance.' : '';
      await prisma.review.create({ data: { taskId: task.id, reviewerId: reviewer, decision: plan.status, comment, reviewSeconds: Math.round((reviewed.getTime() - submitted.getTime()) / 1000), createdAt: reviewed } });
      await log(plan.status === 'APPROVED' ? 'review.approved' : 'review.rejected', 'task', task.id, reviewer, reviewed, { comment });
    }
  };

  // Street scenes: object detection
  const street = await prisma.dataset.create({
    data: {
      organizationId: org.id,
      projectId: mobility.id,
      ownerId: pm.id,
      name: 'Street Scenes — Object Detection',
      description: 'Urban street frames with cars, pedestrians, cyclists, buses and traffic signs.',
      dataType: 'IMAGE',
      taskType: 'OBJECT_DETECTION',
      createdAt: ago(34),
      classes: {
        create: [
          { name: 'car', color: '#22D3EE' },
          { name: 'pedestrian', color: '#A855F7' },
          { name: 'cyclist', color: '#F59E0B' },
          { name: 'traffic sign', color: '#22C55E' },
          { name: 'bus', color: '#EF4444' },
        ],
      },
    },
    include: { classes: true },
  });
  await log('dataset.created', 'dataset', street.id, pm.id, ago(34), { name: street.name });
  const streetClass = new Map(street.classes.map((k) => [k.name, k.id]));
  const streetPlans = planStatuses(28, annotators, [['APPROVED', 12], ['SUBMITTED', 5], ['REJECTED', 2], ['IN_PROGRESS', 3]]);
  for (let i = 0; i < streetPlans.length; i++) {
    const scene = streetScene(1000 + i * 17, { forceBus: i % 9 === 4 });
    const key = `${org.id}/${street.id}/seed-street-${i}.png`;
    await storage.put(key, scene.png, 'image/png');
    const item = await prisma.datasetItem.create({
      data: { organizationId: org.id, datasetId: street.id, fileName: `street_${String(i + 1).padStart(3, '0')}.png`, storageKey: key, mimeType: 'image/png', sizeBytes: scene.png.length, width: scene.width, height: scene.height, createdAt: new Date(ago(33).getTime() + i * 60_000) },
    });
    await workItem(street.id, item.id, streetPlans[i] as Plan, scene.objects.map((o) => ({ classId: streetClass.get(o.label) as string, kind: 'BBOX', data: { bbox: o.box } })));
  }
  await log('dataset.uploaded', 'dataset', street.id, pm.id, ago(33), { items: streetPlans.length });

  // Vehicle classification
  const vehicles = await prisma.dataset.create({
    data: {
      organizationId: org.id,
      projectId: mobility.id,
      ownerId: pm.id,
      name: 'Vehicle Type Classification',
      description: 'Single-vehicle shots labeled by body type.',
      dataType: 'IMAGE',
      taskType: 'IMAGE_CLASSIFICATION',
      createdAt: ago(25),
      classes: { create: [{ name: 'sedan', color: '#38BDF8' }, { name: 'suv', color: '#818CF8' }, { name: 'truck', color: '#F97316' }, { name: 'bus', color: '#FACC15' }] },
    },
    include: { classes: true },
  });
  const vehicleTypes = ['sedan', 'suv', 'truck', 'bus'] as const;
  const vehiclePlans = planStatuses(12, annotators, [['APPROVED', 6], ['SUBMITTED', 2], ['IN_PROGRESS', 1]]);
  for (let i = 0; i < vehiclePlans.length; i++) {
    const type = vehicleTypes[i % 4] as (typeof vehicleTypes)[number];
    const png = vehicleShot(5000 + i * 31, type);
    const key = `${org.id}/${vehicles.id}/seed-vehicle-${i}.png`;
    await storage.put(key, png, 'image/png');
    const item = await prisma.datasetItem.create({
      data: { organizationId: org.id, datasetId: vehicles.id, fileName: `vehicle_${String(i + 1).padStart(3, '0')}.png`, storageKey: key, mimeType: 'image/png', sizeBytes: png.length, width: 640, height: 400, createdAt: new Date(ago(25).getTime() + i * 60_000) },
    });
    const cls = vehicles.classes.find((k) => k.name === type)?.id as string;
    await workItem(vehicles.id, item.id, vehiclePlans[i] as Plan, [{ classId: cls, kind: 'CLASSIFICATION', data: {} }]);
  }

  // News NER
  const ner = await prisma.dataset.create({
    data: {
      organizationId: org.id,
      projectId: nlp.id,
      ownerId: pm.id,
      name: 'News Entities — NER',
      description: 'Technology news sentences annotated with named entities.',
      dataType: 'TEXT',
      taskType: 'NER',
      createdAt: ago(30),
      classes: {
        create: [
          { name: 'ORGANIZATION', color: '#22D3EE' },
          { name: 'PERSON', color: '#F472B6' },
          { name: 'LOCATION', color: '#34D399' },
          { name: 'TECHNOLOGY', color: '#A78BFA' },
          { name: 'DATE', color: '#FBBF24' },
        ],
      },
    },
    include: { classes: true },
  });
  const nerClass = new Map(ner.classes.map((k) => [k.name, k.id]));
  const sentences: [string, [string, string][]][] = [
    ['OpenAI develops artificial intelligence technologies.', [['OpenAI', 'ORGANIZATION'], ['artificial intelligence', 'TECHNOLOGY']]],
    ['Satya Nadella announced new Azure regions in Madrid on Tuesday.', [['Satya Nadella', 'PERSON'], ['Azure', 'TECHNOLOGY'], ['Madrid', 'LOCATION'], ['Tuesday', 'DATE']]],
    ['NVIDIA shipped its Blackwell GPUs to data centers across Texas.', [['NVIDIA', 'ORGANIZATION'], ['Blackwell GPUs', 'TECHNOLOGY'], ['Texas', 'LOCATION']]],
    ['In March 2024, Mistral AI raised new funding in Paris.', [['March 2024', 'DATE'], ['Mistral AI', 'ORGANIZATION'], ['Paris', 'LOCATION']]],
    ['Lisa Su said AMD will expand chip production in Taiwan.', [['Lisa Su', 'PERSON'], ['AMD', 'ORGANIZATION'], ['Taiwan', 'LOCATION']]],
    ['Researchers at DeepMind published a paper on reinforcement learning.', [['DeepMind', 'ORGANIZATION'], ['reinforcement learning', 'TECHNOLOGY']]],
    ['Tesla opened a new Gigafactory near Berlin last summer.', [['Tesla', 'ORGANIZATION'], ['Berlin', 'LOCATION'], ['last summer', 'DATE']]],
    ['Sundar Pichai presented Gemini at the Google I/O conference in Mountain View.', [['Sundar Pichai', 'PERSON'], ['Gemini', 'TECHNOLOGY'], ['Google', 'ORGANIZATION'], ['Mountain View', 'LOCATION']]],
    ['Anthropic released a new Claude model on Monday.', [['Anthropic', 'ORGANIZATION'], ['Claude', 'TECHNOLOGY'], ['Monday', 'DATE']]],
    ['The European Commission met with Meta in Brussels about large language models.', [['European Commission', 'ORGANIZATION'], ['Meta', 'ORGANIZATION'], ['Brussels', 'LOCATION'], ['large language models', 'TECHNOLOGY']]],
    ['Jensen Huang visited Tokyo to discuss robotics partnerships.', [['Jensen Huang', 'PERSON'], ['Tokyo', 'LOCATION'], ['robotics', 'TECHNOLOGY']]],
    ['Samsung unveiled foldable displays in Seoul in January.', [['Samsung', 'ORGANIZATION'], ['foldable displays', 'TECHNOLOGY'], ['Seoul', 'LOCATION'], ['January', 'DATE']]],
    ['IBM and Red Hat are investing in quantum computing research.', [['IBM', 'ORGANIZATION'], ['Red Hat', 'ORGANIZATION'], ['quantum computing', 'TECHNOLOGY']]],
    ['Fei-Fei Li spoke at Stanford about computer vision.', [['Fei-Fei Li', 'PERSON'], ['Stanford', 'ORGANIZATION'], ['computer vision', 'TECHNOLOGY']]],
    ['Amazon Web Services launched a new region in Mexico City this week.', [['Amazon Web Services', 'ORGANIZATION'], ['Mexico City', 'LOCATION'], ['this week', 'DATE']]],
    ['Hugging Face hosts thousands of open-source transformers.', [['Hugging Face', 'ORGANIZATION'], ['transformers', 'TECHNOLOGY']]],
  ];
  const nerPlans = planStatuses(sentences.length, annotators, [['APPROVED', 7], ['SUBMITTED', 3], ['REJECTED', 1], ['IN_PROGRESS', 2]]);
  for (let i = 0; i < sentences.length; i++) {
    const [text, ents] = sentences[i] as [string, [string, string][]];
    const item = await prisma.datasetItem.create({
      data: { organizationId: org.id, datasetId: ner.id, fileName: `news-${String(i + 1).padStart(2, '0')}.jsonl`, mimeType: 'application/x-ndjson', sizeBytes: Buffer.byteLength(text), textContent: text, createdAt: new Date(ago(29).getTime() + i * 60_000) },
    });
    await workItem(
      ner.id,
      item.id,
      nerPlans[i] as Plan,
      ents.map(([span, label]) => {
        const start = text.indexOf(span);
        return { classId: nerClass.get(label) as string, kind: 'SPAN', data: { span: { start, end: start + span.length, text: span } } };
      }),
    );
  }

  // Sentiment
  const sentiment = await prisma.dataset.create({
    data: {
      organizationId: org.id,
      projectId: nlp.id,
      ownerId: pm.id,
      name: 'Product Review Sentiment',
      description: 'Customer product reviews labeled positive, neutral or negative.',
      dataType: 'TEXT',
      taskType: 'SENTIMENT',
      createdAt: ago(20),
      classes: { create: [{ name: 'POSITIVE', color: '#22C55E' }, { name: 'NEUTRAL', color: '#94A3B8' }, { name: 'NEGATIVE', color: '#EF4444' }] },
    },
    include: { classes: true },
  });
  const reviews: [string, 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'][] = [
    ['Battery easily lasts two days. Best purchase this year.', 'POSITIVE'],
    ['The headphones stopped charging after a week.', 'NEGATIVE'],
    ['Arrived on time. Works as described.', 'NEUTRAL'],
    ['Setup took five minutes and the app is intuitive.', 'POSITIVE'],
    ['Customer support never answered my emails.', 'NEGATIVE'],
    ['The color is slightly different from the photos.', 'NEUTRAL'],
    ['Sound quality is incredible for the price.', 'POSITIVE'],
    ['Screen cracked the first time it fell from the desk.', 'NEGATIVE'],
    ['It is fine, nothing special.', 'NEUTRAL'],
    ['My kids love it and use it every day.', 'POSITIVE'],
    ['Way too loud and the fan never stops.', 'NEGATIVE'],
    ['Packaging was minimal, which I appreciate.', 'POSITIVE'],
    ['Does what it says. Average build quality.', 'NEUTRAL'],
    ['Returned it; the size chart is wrong.', 'NEGATIVE'],
    ['Fast shipping and great quality fabric.', 'POSITIVE'],
    ['The manual is confusing but the product works.', 'NEUTRAL'],
    ['Stopped working after the latest firmware update.', 'NEGATIVE'],
    ['Exceeded my expectations in every way.', 'POSITIVE'],
  ];
  const sentPlans = planStatuses(reviews.length, annotators, [['APPROVED', 8], ['SUBMITTED', 3], ['IN_PROGRESS', 1]]);
  for (let i = 0; i < reviews.length; i++) {
    const [text, label] = reviews[i] as [string, 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'];
    const item = await prisma.datasetItem.create({
      data: { organizationId: org.id, datasetId: sentiment.id, fileName: `reviews-${String(i + 1).padStart(2, '0')}.csv`, mimeType: 'text/csv', sizeBytes: Buffer.byteLength(text), textContent: text, createdAt: new Date(ago(19).getTime() + i * 60_000) },
    });
    await workItem(sentiment.id, item.id, sentPlans[i] as Plan, [{ classId: sentiment.classes.find((k) => k.name === label)?.id as string, kind: 'CLASSIFICATION', data: {} }]);
  }

  // A frozen version of the street dataset
  const { buildSnapshot } = await import('../src/modules/datasets/versions.service');
  const snapshot = await buildSnapshot(street.id);
  await prisma.datasetVersion.create({
    data: {
      datasetId: street.id,
      version: 1,
      note: 'Initial release for the baseline detector',
      snapshot: snapshot as unknown as Prisma.InputJsonValue,
      itemCount: snapshot.length,
      annotationCount: snapshot.reduce((s, i) => s + i.annotations.length, 0),
      createdById: pm.id,
      createdAt: ago(6),
    },
  });
  await prisma.dataset.update({ where: { id: street.id }, data: { currentVersion: 1 } });
  await log('dataset.versioned', 'dataset', street.id, pm.id, ago(6), { version: 1 });

  console.log('Seed complete. Sign in with any of these (password: %s):', PASSWORD);
  const logins: [string, Role][] = [
    ['admin@labelflow.dev', 'ADMIN'],
    ['pm@labelflow.dev', 'PROJECT_MANAGER'],
    ['annotator@labelflow.dev', 'ANNOTATOR'],
    ['reviewer@labelflow.dev', 'REVIEWER'],
  ];
  for (const [email, role] of logins) console.log(`  ${email.padEnd(26)} ${role}`);
};

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
