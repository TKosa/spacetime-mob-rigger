import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from 'canvas';
import { buildProcessedAssetCanvas } from './generated-asset-image-utils.mjs';

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const frontendRoot = path.resolve(scriptRoot, '..', '..');
const visualRoot = path.join(frontendRoot, 'public', 'visual-assets');
const assetRoot = path.join(frontendRoot, 'asset-source', 'visual-assets');
const defaultPlanPath = path.join(assetRoot, 'generated-asset-plan.json');
const defaultAtlasJsonPath = path.join(visualRoot, 'atlases', 'objects.overworld.v1.json');
const defaultAtlasPngPath = path.join(visualRoot, 'atlases', 'objects.overworld.v1.png');
const defaultPreviewDir = path.join(frontendRoot, 'tmp', 'asset-previews');

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1];
}

function readAssetId() {
  const positional = process.argv.slice(2).find((arg) => !arg.startsWith('--'));
  return readArg('--id') ?? positional ?? null;
}

const assetId = readAssetId();
const planPath = path.resolve(readArg('--manifest') ?? defaultPlanPath);
const atlasJsonPath = path.resolve(readArg('--atlas-json') ?? defaultAtlasJsonPath);
const atlasPngPath = path.resolve(readArg('--atlas-png') ?? defaultAtlasPngPath);
const previewDir = path.resolve(readArg('--preview-dir') ?? defaultPreviewDir);

if (!assetId) {
  console.error('Usage: node scripts/visual-assets/rebuild-object-asset.mjs object.cave');
  process.exit(1);
}

const plan = JSON.parse(await fs.readFile(planPath, 'utf8'));
const asset = plan.assets?.find((entry) => entry.id === assetId);
if (!asset) {
  throw new Error(`Asset '${assetId}' not found in ${path.relative(frontendRoot, planPath)}`);
}
if (asset.category !== 'object') {
  throw new Error(`Asset '${assetId}' is category '${asset.category}', expected 'object'.`);
}

const atlas = JSON.parse(await fs.readFile(atlasJsonPath, 'utf8'));
const atlasRecord = atlas.assets?.find((entry) => entry.id === assetId);
if (!atlasRecord) {
  throw new Error(`Asset '${assetId}' not found in ${path.relative(frontendRoot, atlasJsonPath)}`);
}
for (const key of ['sourceX', 'sourceY', 'sourceWidth', 'sourceHeight']) {
  if (typeof atlasRecord[key] !== 'number') {
    throw new Error(`Atlas record for '${assetId}' is missing numeric ${key}.`);
  }
}
if (atlasRecord.sourceWidth !== asset.width || atlasRecord.sourceHeight !== asset.height) {
  throw new Error(
    `Atlas slot size ${atlasRecord.sourceWidth}x${atlasRecord.sourceHeight} does not match asset size ${asset.width}x${asset.height}. `
      + 'Run the full atlas builder only for intentional size/layout changes.',
  );
}

const sourcePath = resolveInside(assetRoot, asset.source, 'source');
const processedCanvas = await buildProcessedAssetCanvas(asset, sourcePath);
const buffer = processedCanvas.toBuffer('image/png');

const atlasImage = await loadImage(atlasPngPath);
const atlasCanvas = createCanvas(atlas.width, atlas.height);
const atlasCtx = atlasCanvas.getContext('2d');
atlasCtx.imageSmoothingEnabled = false;
atlasCtx.drawImage(atlasImage, 0, 0);
atlasCtx.clearRect(atlasRecord.sourceX, atlasRecord.sourceY, atlasRecord.sourceWidth, atlasRecord.sourceHeight);
atlasCtx.drawImage(processedCanvas, atlasRecord.sourceX, atlasRecord.sourceY);
await fs.writeFile(atlasPngPath, atlasCanvas.toBuffer('image/png'));

const previewPath = path.join(previewDir, `${assetId.replace(/[^a-z0-9_.-]+/gi, '_')}.png`);
await fs.mkdir(previewDir, { recursive: true });
await fs.writeFile(previewPath, buffer);

console.log(`rebuilt ${assetId}`);
console.log(`source: ${path.relative(frontendRoot, sourcePath)}`);
console.log(`atlas: ${path.relative(frontendRoot, atlasPngPath)} @ ${atlasRecord.sourceX},${atlasRecord.sourceY} ${atlasRecord.sourceWidth}x${atlasRecord.sourceHeight}`);
console.log(`preview: ${path.relative(frontendRoot, previewPath)}`);

function resolveInside(root, relativePath, label) {
  if (typeof relativePath !== 'string' || path.isAbsolute(relativePath)) {
    throw new Error(`Invalid ${label} path: ${relativePath}`);
  }
  const resolved = path.resolve(root, relativePath);
  if (!isInside(root, resolved)) {
    throw new Error(`${label} path escapes ${root}: ${relativePath}`);
  }
  return resolved;
}

function isInside(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}
