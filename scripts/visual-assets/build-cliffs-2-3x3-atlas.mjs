import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from 'canvas';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../..');
const sourceDir = path.join(frontendRoot, 'asset-source/visual-assets/paths/cliffs_2_3x3');
const outputPaths = [
  path.join(frontendRoot, 'asset-source/visual-assets/paths/cliffs_2_3x3.png'),
  path.join(frontendRoot, 'public/visual-assets/paths/cliffs_2_3x3.png'),
];

const tiles = [
  'top-left.png',
  'top-center.png',
  'top-right.png',
  'middle-left.png',
  'middle-center.png',
  'middle-right.png',
  'bottom-left.png',
  'bottom-center.png',
  'bottom-right.png',
];

const tileSize = 256;
const columns = 3;
const rows = 3;
const canvas = createCanvas(tileSize * columns, tileSize * rows);
const context = canvas.getContext('2d');
context.imageSmoothingEnabled = false;

for (const [index, fileName] of tiles.entries()) {
  const image = await loadImage(path.join(sourceDir, fileName));
  context.drawImage(
    image,
    (index % columns) * tileSize,
    Math.floor(index / columns) * tileSize,
    tileSize,
    tileSize,
  );
}

const buffer = canvas.toBuffer('image/png');
for (const outputPath of outputPaths) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, buffer);
  console.log(`wrote ${path.relative(frontendRoot, outputPath)}`);
}
