import { copyFile, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const [sourceArg, outputArg] = process.argv.slice(2);
if (!sourceArg || !outputArg) {
  console.error('Usage: node scripts/convert-yolo-to-pytorch.mjs <yolo-dataset-folder> <output-folder>');
  process.exit(2);
}
const source = path.resolve(sourceArg);
const output = path.resolve(outputArg);
try {
  await stat(output);
  throw new Error(`Output already exists; choose a new folder: ${output}`);
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const yaml = await readFile(path.join(source, 'data.yaml'), 'utf8');
const namesBlock = yaml.match(/^names:\s*\r?\n((?:\s+\d+:.*\r?\n?)*)/m)?.[1];
if (!namesBlock) throw new Error('Could not read YOLO class names from data.yaml.');
const classes = namesBlock.split(/\r?\n/).filter(Boolean).map((line) => {
  const match = line.match(/^\s*(\d+):\s*(.+?)\s*$/);
  if (!match) throw new Error(`Invalid YOLO class line: ${line}`);
  const value = match[2];
  return { sourceId: Number(match[1]), id: Number(match[1]) + 1, name: value.startsWith('"') ? JSON.parse(value) : value };
}).sort((a, b) => a.sourceId - b.sourceId);
if (classes.some((cls, index) => cls.sourceId !== index)) throw new Error('YOLO class IDs must be contiguous and start at 0.');

const imageDimensions = (buffer, file) => {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) { offset += 1; continue; }
      while (buffer[offset] === 0xff) offset += 1;
      const marker = buffer[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if ([0xd8, 0x01, ...Array.from({ length: 8 }, (_, i) => 0xd0 + i)].includes(marker)) continue;
      const length = buffer.readUInt16BE(offset);
      if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
        return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
      }
      offset += length;
    }
  }
  if (buffer.toString('ascii', 1, 4) === 'PNG') return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
  throw new Error(`Unsupported or invalid image: ${file}`);
};

await mkdir(path.join(output, 'images', 'train'), { recursive: true });
await mkdir(path.join(output, 'images', 'val'), { recursive: true });
await mkdir(path.join(output, 'annotations'), { recursive: true });
let nextImageId = 1;
for (const split of ['train', 'val']) {
  const imageDir = path.join(source, 'images', split);
  const labelDir = path.join(source, 'labels', split);
  const names = (await readdir(imageDir)).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort();
  const images = [];
  const annotations = [];
  for (const name of names) {
    const bytes = await readFile(path.join(imageDir, name));
    const { width, height } = imageDimensions(bytes, name);
    const imageId = nextImageId++;
    images.push({ id: imageId, file_name: name, width, height });
    const labelPath = path.join(labelDir, `${path.parse(name).name}.txt`);
    let labelText = '';
    try { labelText = await readFile(labelPath, 'utf8'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    for (const line of labelText.split(/\r?\n/).filter(Boolean)) {
      const values = line.trim().split(/\s+/).map(Number);
      if (values.length !== 5 || values.some((value) => !Number.isFinite(value))) throw new Error(`Invalid YOLO label in ${labelPath}: ${line}`);
      const [sourceId, centerX, centerY, boxWidth, boxHeight] = values;
      const category = classes.find((cls) => cls.sourceId === sourceId);
      if (!category || [centerX, centerY, boxWidth, boxHeight].some((value) => value < 0 || value > 1)) {
        throw new Error(`Invalid class or normalized box in ${labelPath}: ${line}`);
      }
      const x = (centerX - boxWidth / 2) * width;
      const y = (centerY - boxHeight / 2) * height;
      const pixelWidth = boxWidth * width;
      const pixelHeight = boxHeight * height;
      annotations.push({
        id: annotations.length + 1,
        image_id: imageId,
        category_id: category.id,
        bbox: [x, y, pixelWidth, pixelHeight],
        area: pixelWidth * pixelHeight,
        iscrowd: 0,
      });
    }
    await copyFile(path.join(imageDir, name), path.join(output, 'images', split, name));
  }
  await writeFile(path.join(output, 'annotations', `instances_${split}.json`), JSON.stringify({
    info: { description: `Converted YOLO ${split} split for PyTorch` },
    images,
    annotations,
    categories: classes.map(({ id, name }) => ({ id, name, supercategory: 'object' })),
  }, null, 2));
}
await writeFile(path.join(output, 'categories.json'), JSON.stringify(classes.map(({ id, name }) => ({ id, name })), null, 2));
console.log(`Converted YOLO dataset to PyTorch COCO format at ${output}`);
