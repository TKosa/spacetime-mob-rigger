import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from 'canvas';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../..');
const tileSourceDir = path.join(frontendRoot, 'asset-source/visual-assets/paths/cliff_autotile/tiles');
const outputPaths = [
  path.join(frontendRoot, 'asset-source/visual-assets/paths/cliff_autotile.png'),
  path.join(frontendRoot, 'public/visual-assets/paths/cliff_autotile.png'),
];

const tileSize = 256;
const columns = 3;
// Source tile naming uses two mask systems:
// - edge-mask-XX: exposed cardinal edges, bits N=1 E=2 S=4 W=8.
// - inner-mask-XX: missing diagonal corners, bits NW=1 NE=2 SW=4 SE=8.
// Oversized source files are context templates. Replace the same filename with
// a 256x256 PNG and this builder will use it as final atlas art.
const manualTileRecipes = [
  { fileName: 'inner-mask-01-missing-north-west.png' },
  { fileName: 'inner-mask-04-missing-south-west.png' },
];
const innerCornerTileOffset = 9 + manualTileRecipes.length;
const innerCornerTileCount = 16;
const tJunctionTileOffset = innerCornerTileOffset + innerCornerTileCount;
const tJunctionTileRecipes = [
  { fileName: 'inner-mask-05-missing-west-diagonals.png', fallbackTileIndex: 9 },
  { fileName: 'inner-mask-05-missing-west-diagonals.png', flipHorizontal: true, fallbackTileIndex: 9 },
];
const edgeExtensionTileOffset = tJunctionTileOffset + tJunctionTileRecipes.length;
const edgeExtensionTileRecipes = [
  { mask: 11, fileName: 'edge-mask-11-north-east-west.png', fallbackTileIndex: 0 },
  { mask: 14, fileName: 'edge-mask-14-east-south-west.png', fallbackTileIndex: 6 },
  { mask: 15, fileName: 'edge-mask-15-all-sides-standalone.png', fallbackTileIndex: 4 },
  { mask: 10, fileName: 'edge-mask-10-east-west.png', fallbackTileIndex: 3 },
];
const rows = Math.ceil((edgeExtensionTileOffset + edgeExtensionTileRecipes.length) / columns);
const tileRecipes = [
  { fileName: 'edge-mask-09-north-west.png' },
  { fileName: 'edge-mask-01-north.png' },
  { fileName: 'edge-mask-09-north-west.png', flipHorizontal: true },
  { fileName: 'edge-mask-08-west.png' },
  { transparent: true },
  { fileName: 'edge-mask-08-west.png', flipHorizontal: true },
  { fileName: 'edge-mask-12-south-west.png' },
  { fileName: 'edge-mask-04-south.png' },
  { fileName: 'edge-mask-12-south-west.png', flipHorizontal: true },
  ...manualTileRecipes,
];
const specificInnerTileFiles = new Map([
  [1, 'inner-mask-01-missing-north-west.png'],
  [2, 'inner-mask-02-missing-north-east.png'],
  [3, 'inner-mask-03-missing-north-diagonals.png'],
  [4, 'inner-mask-04-missing-south-west.png'],
  [7, 'inner-mask-07-missing-north-west-north-east-south-west.png'],
  [8, 'inner-mask-08-missing-south-east.png'],
  [10, 'inner-mask-10-missing-east-diagonals.png'],
  [11, 'inner-mask-11-missing-north-west-north-east-south-east.png'],
  [12, 'inner-mask-12-missing-south-diagonals.png'],
  [13, 'inner-mask-13-missing-north-west-south-west-south-east.png'],
  [14, 'inner-mask-14-missing-north-east-south-west-south-east.png'],
  [15, 'inner-mask-15-missing-all-diagonals-cross-center.png'],
]);

const canvas = createCanvas(tileSize * columns, tileSize * rows);
const context = canvas.getContext('2d');
context.clearRect(0, 0, canvas.width, canvas.height);
context.imageSmoothingEnabled = false;

async function loadSourceTile(fileName) {
  const tilePath = path.join(tileSourceDir, fileName);
  const image = await loadImage(tilePath);
  if (image.width !== tileSize || image.height !== tileSize) {
    throw new Error(`${path.relative(frontendRoot, tilePath)} must be ${tileSize}x${tileSize}; got ${image.width}x${image.height}`);
  }
  return image;
}

async function loadImplementedSourceTile(fileName) {
  const tilePath = path.join(tileSourceDir, fileName);
  try {
    const image = await loadImage(tilePath);
    return image.width === tileSize && image.height === tileSize ? image : null;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '');
    const isMissing =
      (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
      || message.includes('No such file or directory');
    if (isMissing) {
      return null;
    }
    throw error;
  }
}

async function loadOptionalSourceImage(fileName) {
  const tilePath = path.join(tileSourceDir, fileName);
  try {
    return await loadImage(tilePath);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error ?? '');
    const isMissing =
      (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
      || message.includes('No such file or directory');
    if (isMissing) {
      return null;
    }
    throw error;
  }
}

function clearAtlasTile(index) {
  context.clearRect((index % columns) * tileSize, Math.floor(index / columns) * tileSize, tileSize, tileSize);
}

function copyAtlasTile(sourceIndex, targetIndex) {
  context.drawImage(
    canvas,
    (sourceIndex % columns) * tileSize,
    Math.floor(sourceIndex / columns) * tileSize,
    tileSize,
    tileSize,
    (targetIndex % columns) * tileSize,
    Math.floor(targetIndex / columns) * tileSize,
    tileSize,
    tileSize,
  );
}

function drawTemplateFallback(image, index) {
  const x = (index % columns) * tileSize;
  const y = Math.floor(index / columns) * tileSize;
  context.save();
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, x, y, tileSize, tileSize);
  context.restore();
  context.imageSmoothingEnabled = false;
}

function drawImageRecipe(image, index, recipe = {}) {
  const x = (index % columns) * tileSize;
  const y = Math.floor(index / columns) * tileSize;
  context.save();
  if (recipe.flipHorizontal === true) {
    context.translate(x + tileSize, y);
    context.scale(-1, 1);
    context.drawImage(image, 0, 0, tileSize, tileSize);
  } else {
    context.translate(x, y);
    context.drawImage(image, 0, 0, tileSize, tileSize);
  }
  context.restore();
}

for (const [index, recipe] of tileRecipes.entries()) {
  if (recipe.transparent === true) {
    continue;
  }
  drawImageRecipe(await loadSourceTile(recipe.fileName), index, recipe);
}

const innerTopLeft = await loadSourceTile('inner-mask-01-missing-north-west.png');
const innerBottomLeft = await loadSourceTile('inner-mask-04-missing-south-west.png');

for (let mask = 1; mask < innerCornerTileCount; mask += 1) {
  const index = innerCornerTileOffset + mask;
  if ((mask & 1) !== 0) {
    drawImageRecipe(innerTopLeft, index);
  }
  if ((mask & 2) !== 0) {
    drawImageRecipe(innerTopLeft, index, { flipHorizontal: true });
  }
  if ((mask & 4) !== 0) {
    drawImageRecipe(innerBottomLeft, index);
  }
  if ((mask & 8) !== 0) {
    drawImageRecipe(innerBottomLeft, index, { flipHorizontal: true });
  }
}

for (const [mask, fileName] of specificInnerTileFiles.entries()) {
  const image = await loadImplementedSourceTile(fileName);
  if (image) {
    const index = innerCornerTileOffset + mask;
    clearAtlasTile(index);
    drawImageRecipe(image, index);
  }
}

for (const [offset, recipe] of tJunctionTileRecipes.entries()) {
  const index = tJunctionTileOffset + offset;
  const image = await loadImplementedSourceTile(recipe.fileName);
  if (image) {
    drawImageRecipe(image, index, recipe);
  } else {
    copyAtlasTile(recipe.fallbackTileIndex, index);
  }
}

for (const [offset, recipe] of edgeExtensionTileRecipes.entries()) {
  const index = edgeExtensionTileOffset + offset;
  const image = await loadImplementedSourceTile(recipe.fileName);
  if (image) {
    drawImageRecipe(image, index);
  } else {
    const templateImage = await loadOptionalSourceImage(recipe.fileName);
    if (templateImage) {
      drawTemplateFallback(templateImage, index);
    } else {
      copyAtlasTile(recipe.fallbackTileIndex, index);
    }
  }
}

const buffer = canvas.toBuffer('image/png');
for (const outputPath of outputPaths) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, buffer);
  console.log(`wrote ${path.relative(frontendRoot, outputPath)}`);
}
