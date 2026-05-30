import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from 'canvas';
import { buildProcessedAssetCanvas } from './generated-asset-image-utils.mjs';

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const frontendRoot = path.resolve(scriptRoot, '..', '..');
const visualRoot = path.join(frontendRoot, 'public', 'visual-assets');
const atlasesRoot = path.join(visualRoot, 'atlases');
const configRoot = path.join(frontendRoot, 'config', 'visual-assets');
const defaultPlanPath = path.join(configRoot, 'generated-asset-plan.json');
const fallbackPlanPath = path.join(visualRoot, 'generation-manifest.json');
const defaultRenderMetadataPath = path.join(configRoot, 'object-render-metadata.json');
const ATLAS_CATEGORY_CONFIGS = Object.freeze({
  terrain: {
    id: 'terrain.core.v1',
    category: 'terrain',
    fileName: 'terrain.core.v1.png',
    size: 1024,
    padding: 2,
  },
  item: {
    id: 'items.core.v1',
    category: 'item',
    fileName: 'items.core.v1.png',
    size: 1024,
    padding: 2,
  },
  object: {
    id: 'objects.overworld.v1',
    category: 'object',
    fileName: 'objects.overworld.v1.png',
    size: 1024,
    padding: 2,
  },
});

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1];
}

const sourceRootArg = readArg('--source-root');
const assetRoot = path.resolve(
  readArg('--asset-root')
    ?? path.join(frontendRoot, 'asset-source', 'visual-assets'),
);
const planPath = path.resolve(readArg('--manifest') ?? defaultPlanPath);
let activePlan = null;
const renderMetadataPath = path.resolve(readArg('--render-metadata') ?? defaultRenderMetadataPath);
const categoryFilter = readArg('--category')?.trim() || null;

async function main() {
  const plan = await loadPlan();
  activePlan = plan;
  if (!Array.isArray(plan.assets)) {
    throw new Error(`Invalid generated asset build manifest: ${planPath}`);
  }

  let renderMetadata = { schema: 'mmo-object-render-metadata-v1', objects: {} };
  try {
    const parsed = JSON.parse(await fs.readFile(renderMetadataPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.objects && typeof parsed.objects === 'object') {
      renderMetadata = parsed;
    }
  } catch {}

  const assetsToBuild = categoryFilter
    ? plan.assets.filter((asset) => asset.category === categoryFilter)
    : plan.assets;
  if (categoryFilter && assetsToBuild.length === 0) {
    throw new Error(`No generated assets found for category '${categoryFilter}'.`);
  }

  const builtAssets = [];
  for (const asset of assetsToBuild) {
    builtAssets.push(await buildAsset(asset, renderMetadata));
  }

  const atlasRecords = await buildAtlases(builtAssets);
  await removeGeneratedPublicFolders();
  process.stdout.write(`Built ${builtAssets.length} generated assets into ${atlasRecords.length} atlas(es).\n`);
}

async function buildAsset(asset, renderMetadata) {
  validateAsset(asset);

  const sourcePath = resolveSourcePath(asset.source, asset.output);
  const shouldEmitLooseOutput = !isAtlasedCategory(asset.category);
  const outputPath = shouldEmitLooseOutput ? resolveInside(visualRoot, asset.output, 'output') : null;
  if (outputPath) {
    await fs.mkdir(path.dirname(outputPath), { recursive: true });
  }

  const outputCanvas = await buildProcessedAssetCanvas(asset, sourcePath);

  const imageBuffer = outputCanvas.toBuffer('image/png');
  if (outputPath) {
    await fs.writeFile(outputPath, imageBuffer);
  }

  const dimensions = { width: outputCanvas.width, height: outputCanvas.height };
  const objectMeta = renderMetadata.objects?.[asset.id] ?? {};

  return {
    id: asset.id,
    category: asset.category,
    label: asset.label ?? humanizeId(asset.id),
    publicPath: outputPath ? `/visual-assets/${asset.output.split(path.sep).join('/')}` : null,
    width: dimensions.width,
    height: dimensions.height,
    drawScale: readFiniteNumber(objectMeta.drawScale, readFiniteNumber(asset.drawScale, 1)),
    yOffsetTiles: readFiniteNumber(objectMeta.yOffsetTiles, readFiniteNumber(asset.yOffsetTiles, 0)),
    anchorX: typeof objectMeta.anchorX === 'number' ? objectMeta.anchorX : Math.round(dimensions.width / 2),
    anchorY: typeof objectMeta.anchorY === 'number' ? objectMeta.anchorY : dimensions.height,
    source: asset.source,
    output: asset.output,
    __atlasBuffer: imageBuffer,
  };
}

async function loadPlan() {
  try {
    const parsed = JSON.parse(await fs.readFile(planPath, 'utf8'));
    if (parsed?.schema === 'mmo-generated-asset-plan-v1' || parsed?.schema === 'mmo-generated-asset-build-manifest-v1') {
      return parsed;
    }
  } catch {}

  if (planPath !== fallbackPlanPath) {
    const parsed = JSON.parse(await fs.readFile(fallbackPlanPath, 'utf8'));
    if (parsed?.schema === 'mmo-generated-asset-build-manifest-v1' && Array.isArray(parsed.assets)) {
      process.stdout.write(`Using fallback manifest: ${fallbackPlanPath}\n`);
      return parsed;
    }
  }

  throw new Error(`Invalid generated asset build manifest: ${planPath}`);
}

async function buildAtlases(assets) {
  const atlasRecords = [];
  for (const config of Object.values(ATLAS_CATEGORY_CONFIGS)) {
    const categoryAssets = assets.filter((asset) => asset.category === config.category);
    if (categoryAssets.length === 0) {
      continue;
    }
    atlasRecords.push(await buildAtlas({ ...config, assets: categoryAssets }));
  }
  return atlasRecords;
}

async function buildAtlas(config) {
  await fs.mkdir(atlasesRoot, { recursive: true });
  const placements = packAtlas(config.assets, config.size, config.padding);
  const canvas = createCanvas(config.size, config.size);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (const placement of placements) {
    const image = await loadImage(placement.asset.__atlasBuffer);
    ctx.drawImage(image, placement.x, placement.y, placement.width, placement.height);
    placement.asset.publicPath = `/visual-assets/atlases/${config.fileName}`;
    placement.asset.atlas = config.id;
    placement.asset.atlasWidth = config.size;
    placement.asset.atlasHeight = config.size;
    placement.asset.sourceX = placement.x;
    placement.asset.sourceY = placement.y;
    placement.asset.sourceWidth = placement.width;
    placement.asset.sourceHeight = placement.height;
  }

  const outputPath = path.join(atlasesRoot, config.fileName);
  await fs.writeFile(outputPath, canvas.toBuffer('image/png'));
  await writeJson(path.join(atlasesRoot, config.fileName.replace(/\.png$/, '.json')), {
    schema: 'mmo-visual-atlas-v1',
    id: config.id,
    category: config.category,
    publicPath: `/visual-assets/atlases/${config.fileName}`,
    width: config.size,
    height: config.size,
    assets: placements.map((p) => serializeAssetRecord(p.asset)),
  });

  return {
    id: config.id,
    publicPath: `/visual-assets/atlases/${config.fileName}`,
    width: config.size,
    height: config.size,
  };
}

function packAtlas(assets, atlasSize, padding) {
  const sorted = [...assets].sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height));
  const placements = [];
  let cursorX = padding;
  let cursorY = padding;
  let rowHeight = 0;
  for (const asset of sorted) {
    if (asset.width + padding * 2 > atlasSize || asset.height + padding * 2 > atlasSize) {
      throw new Error(`Asset ${asset.id} is too large for ${atlasSize}x${atlasSize} atlas.`);
    }
    if (cursorX + asset.width + padding > atlasSize) {
      cursorX = padding;
      cursorY += rowHeight + padding;
      rowHeight = 0;
    }
    if (cursorY + asset.height + padding > atlasSize) {
      throw new Error(`Generated ${atlasSize}x${atlasSize} atlas is too small for ${assets.length} assets.`);
    }
    placements.push({ asset, x: cursorX, y: cursorY, width: asset.width, height: asset.height });
    cursorX += asset.width + padding;
    rowHeight = Math.max(rowHeight, asset.height);
  }
  return placements;
}

function validateAsset(asset) {
  if (asset.copyMode !== undefined && asset.copyMode !== 'passthrough') {
    throw new Error(`Unsupported copyMode '${asset.copyMode}' for ${asset.id}`);
  }
  for (const key of ['id', 'category', 'source', 'output', 'width', 'height']) {
    if (!(key in asset)) throw new Error(`Generated asset is missing '${key}': ${JSON.stringify(asset)}`);
  }
  if (!['terrain', 'object', 'item', 'character', 'vfx', 'ui'].includes(asset.category)) {
    throw new Error(`Unsupported asset category '${asset.category}' for ${asset.id}`);
  }
  if (!Number.isInteger(asset.width) || !Number.isInteger(asset.height) || asset.width <= 0 || asset.height <= 0) {
    throw new Error(`Invalid dimensions for ${asset.id}: ${asset.width}x${asset.height}`);
  }
  if (path.extname(asset.output).toLowerCase() !== '.png') {
    throw new Error(`Generated runtime output must be PNG: ${asset.output}`);
  }
  if (path.extname(asset.source).toLowerCase() !== '.png') {
    throw new Error(`Generated source must be PNG: ${asset.source}`);
  }
}

function resolveSourcePath(source, output) {
  const root = sourceRootArg ? path.resolve(sourceRootArg) : assetRoot;
  return resolveInside(root, source, 'source');
}


function serializeAssetRecord(asset) {
  return {
    id: asset.id,
    category: asset.category,
    label: asset.label,
    publicPath: asset.publicPath,
    width: asset.width,
    height: asset.height,
    drawScale: asset.drawScale,
    yOffsetTiles: asset.yOffsetTiles,
    anchorX: asset.anchorX,
    anchorY: asset.anchorY,
    source: asset.source,
    output: asset.output,
    ...(typeof asset.atlas === 'string' ? { atlas: asset.atlas } : {}),
    ...(typeof asset.atlasWidth === 'number' ? { atlasWidth: asset.atlasWidth, atlasHeight: asset.atlasHeight } : {}),
    ...(typeof asset.sourceX === 'number'
      ? {
        sourceX: asset.sourceX,
        sourceY: asset.sourceY,
        sourceWidth: asset.sourceWidth,
        sourceHeight: asset.sourceHeight,
      }
      : {}),
  };
}

function isAtlasedCategory(category) {
  return category === 'terrain' || category === 'item' || category === 'object';
}

async function removeGeneratedPublicFolders() {
  for (const folderName of ['items', 'manifests', 'objects', 'terrain']) {
    await fs.rm(path.join(visualRoot, folderName), { recursive: true, force: true });
  }
}

async function writeJson(filePath, value) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function humanizeId(id) {
  return id
    .replace(/^\w+\./, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function readFiniteNumber(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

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

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
