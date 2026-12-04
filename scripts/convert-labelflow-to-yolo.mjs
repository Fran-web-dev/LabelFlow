import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const [sourceArg, outputArg] = process.argv.slice(2);
if (!sourceArg || !outputArg) {
  console.error('Usage: node scripts/convert-labelflow-to-yolo.mjs <labelflow-export-folder> <output-folder>');
  process.exit(2);
}

const source = path.resolve(sourceArg);
const output = path.resolve(outputArg);
const manifest = JSON.parse(await readFile(path.join(source, 'manifest.json'), 'utf8'));
if (manifest.dataset?.dataType !== 'IMAGE' || manifest.dataset?.taskType !== 'OBJECT_DETECTION') {
  throw new Error('This converter accepts LabelFlow image object-detection exports only.');
}
if (!Array.isArray(manifest.classes) || manifest.classes.length === 0) throw new Error('The export has no classes.');

const records = (await readFile(path.join(source, 'items.jsonl'), 'utf8'))
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const classIndex = new Map(manifest.classes.map((cls, index) => [cls.id, index]));
const classImageCounts = new Map(manifest.classes.map((cls) => [cls.id, 0]));
for (const record of records) {
  for (const classId of new Set((record.annotations ?? []).map((annotation) => annotation.classId))) {
    if (!classIndex.has(classId)) throw new Error(`Annotation references unknown class ${classId}.`);
    classImageCounts.set(classId, (classImageCounts.get(classId) ?? 0) + 1);
  }
}

// Hold out about 20%, and include each class in validation when it has at least two images.
const repeatedClasses = [...classImageCounts].filter(([, count]) => count > 1).map(([id]) => id);
const targetVal = records.length > 1
  ? Math.min(records.length - 1, Math.max(Math.ceil(records.length * 0.2), repeatedClasses.length))
  : 0;
const valIds = new Set();
const valClassCounts = new Map(manifest.classes.map((cls) => [cls.id, 0]));
const sortedRecords = [...records].sort((a, b) => a.id.localeCompare(b.id));
const addToVal = (record) => {
  const labels = new Set((record.annotations ?? []).map((annotation) => annotation.classId));
  if (![...labels].every((id) => (classImageCounts.get(id) ?? 0) > 1)) return false;
  valIds.add(record.id);
  for (const id of labels) valClassCounts.set(id, (valClassCounts.get(id) ?? 0) + 1);
  return true;
};
for (const classId of repeatedClasses) {
  const candidate = sortedRecords.find((record) =>
    !valIds.has(record.id)
    && (record.annotations ?? []).some((annotation) => annotation.classId === classId)
    && [...new Set((record.annotations ?? []).map((annotation) => annotation.classId))]
      .every((id) => (classImageCounts.get(id) ?? 0) - (valClassCounts.get(id) ?? 0) > 1),
  );
  if (candidate && valIds.size < targetVal) addToVal(candidate);
}
for (const record of sortedRecords) {
  if (valIds.size >= targetVal) break;
  if (valIds.has(record.id)) continue;
  const labels = new Set((record.annotations ?? []).map((annotation) => annotation.classId));
  if ([...labels].every((id) => (classImageCounts.get(id) ?? 0) - (valClassCounts.get(id) ?? 0) > 1)) addToVal(record);
}

for (const split of ['train', 'val']) {
  await mkdir(path.join(output, 'images', split), { recursive: true });
  await mkdir(path.join(output, 'labels', split), { recursive: true });
}

for (const record of records) {
  const split = valIds.has(record.id) ? 'val' : 'train';
  const relativeImage = record.image;
  if (typeof relativeImage !== 'string' || path.isAbsolute(relativeImage)) throw new Error(`Invalid image path in item ${record.id}.`);
  const imagePath = path.resolve(source, relativeImage);
  if (!imagePath.startsWith(`${source}${path.sep}`)) throw new Error(`Image path escapes the export folder: ${relativeImage}`);
  const extension = path.extname(relativeImage).toLowerCase() || '.jpg';
  const basename = `${record.id}${extension}`;
  await copyFile(imagePath, path.join(output, 'images', split, basename));

  const rows = (record.annotations ?? []).map((annotation) => {
    const index = classIndex.get(annotation.classId);
    const [x, y, width, height] = annotation.bbox ?? [];
    if (index === undefined || ![x, y, width, height].every(Number.isFinite)) {
      throw new Error(`Invalid object-detection label in item ${record.id}.`);
    }
    const cx = x + width / 2;
    const cy = y + height / 2;
    return `${index} ${cx.toFixed(6)} ${cy.toFixed(6)} ${width.toFixed(6)} ${height.toFixed(6)}`;
  });
  await writeFile(path.join(output, 'labels', split, `${record.id}.txt`), `${rows.join('\n')}${rows.length ? '\n' : ''}`);
}

const yamlNames = manifest.classes.map((cls, index) => `  ${index}: ${JSON.stringify(cls.name)}`).join('\n');
await writeFile(path.join(output, 'data.yaml'), `path: .\ntrain: images/train\nval: images/val\nnames:\n${yamlNames}\n`);
await writeFile(
  path.join(output, 'README.txt'),
  [
    'Ultralytics YOLO object-detection dataset converted from LabelFlow.',
    'Labels are zero-indexed class IDs followed by normalized x_center y_center width height.',
    `Images: ${records.length}; train: ${records.length - valIds.size}; validation: ${valIds.size}.`,
    valIds.size < targetVal ? 'Some classes have only one image, so the split was reduced to keep them in training.' : '',
    'This sample is too small for a useful model; add many varied, reviewed images before evaluating real-world performance.',
  ].filter(Boolean).join('\n') + '\n',
);
console.log(`Converted ${records.length} images to YOLO format at ${output}`);
