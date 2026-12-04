/** Adds a small, openly licensed real-photo dataset to the current dev database.
 * This is intentionally separate from seed.ts: it never wipes or replaces data.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { imageSize } from 'image-size';
import { PrismaClient } from '@prisma/client';
import { COCO_OBJECT_LABELS, LABEL_COLORS } from '@labelflow/shared';
import { storage } from '../src/storage';

const prisma = new PrismaClient();
const photos = [
  { file: 'street-car-lion.jpg', name: 'Google Street View car — Lyon, France' },
  { file: 'street-sao-paulo.jpg', name: 'Traffic with a yellow car — São Paulo, Brazil' },
  { file: 'street-new-jersey.jpg', name: 'Street with cars and buildings — Elizabeth, New Jersey' },
];

const ensureCocoClasses = async (datasetId: string) => {
  let added = 0;
  for (const [index, name] of COCO_OBJECT_LABELS.entries()) {
    const color = LABEL_COLORS[index % LABEL_COLORS.length] as string;
    const existing = await prisma.annotationClass.findUnique({ where: { datasetId_name: { datasetId, name } } });
    if (!existing) {
      await prisma.annotationClass.create({ data: { datasetId, name, color } });
      added++;
    } else if (existing.deletedAt) {
      await prisma.annotationClass.update({ where: { id: existing.id }, data: { deletedAt: null, color } });
    }
  }
  return added;
};

const main = async () => {
  const org = await prisma.organization.findUnique({ where: { slug: 'northwind-ai' } });
  const project = await prisma.project.findFirst({ where: { organizationId: org?.id, name: 'Urban Mobility Perception' } });
  const owner = await prisma.user.findUnique({ where: { email: 'pm@labelflow.dev' } });
  if (!org || !project || !owner) throw new Error('Seed the local development database before adding photo samples.');

  const prior = await prisma.dataset.findFirst({ where: { organizationId: org.id, name: 'Real Street Photographs' } });
  if (prior) {
    const added = await ensureCocoClasses(prior.id);
    console.log(`Real photo dataset already exists (${prior.id}); added ${added} missing COCO categories.`);
    return;
  }

  const dataset = await prisma.dataset.create({
    data: {
      organizationId: org.id,
      projectId: project.id,
      ownerId: owner.id,
      name: 'Real Street Photographs',
      description: 'Three real, openly licensed street photographs ready for human object detection annotation. These samples are intentionally unlabeled.',
      dataType: 'IMAGE',
      taskType: 'OBJECT_DETECTION',
      classes: { create: COCO_OBJECT_LABELS.map((name, index) => ({ name, color: LABEL_COLORS[index % LABEL_COLORS.length] as string })) },
    },
  });

  try {
    for (const [index, photo] of photos.entries()) {
      const buffer = await readFile(path.join(import.meta.dirname, 'seed', 'photos', photo.file));
      const { width, height } = imageSize(buffer);
      if (!width || !height) throw new Error(`Could not read dimensions for ${photo.file}`);
      const key = `${org.id}/${dataset.id}/${photo.file}`;
      await storage.put(key, buffer, 'image/jpeg');
      const item = await prisma.datasetItem.create({
        data: {
          organizationId: org.id,
          datasetId: dataset.id,
          fileName: photo.file,
          storageKey: key,
          mimeType: 'image/jpeg',
          sizeBytes: buffer.length,
          width,
          height,
          createdAt: new Date(Date.now() + index),
        },
      });
      await prisma.annotationTask.create({
        data: {
          organizationId: org.id,
          datasetId: dataset.id,
          itemId: item.id,
          status: 'PENDING',
          priority: 'MEDIUM',
          createdById: owner.id,
        },
      });
    }
  } catch (error) {
    await prisma.dataset.delete({ where: { id: dataset.id } });
    throw error;
  }
  console.log(`Added ${photos.length} real photos as unlabeled annotation tasks in dataset ${dataset.id}.`);
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
