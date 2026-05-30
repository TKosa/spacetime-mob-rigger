import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const frontendRoot = path.resolve(scriptRoot, '..', '..');
const visualRoot = path.join(frontendRoot, 'public', 'visual-assets');
const sourceRoot = path.join(frontendRoot, 'asset-source', 'visual-assets', 'source', 'generated');
const planPath = path.join(visualRoot, 'generation-manifest.json');
const manifestPath = path.join(visualRoot, 'manifests', 'visual-assets.json');
const objectManifestPath = path.join(visualRoot, 'objects', 'object-assets.json');
const runtimeDirs = ['atlases', 'terrain', 'objects', 'items', 'mobs', 'paths'];
const REQUIRED_OBJECT_IDS = ['object.signpost', 'object.chest', 'object.statue'];
const ALLOWED_CATEGORIES = new Set(['terrain', 'object', 'item', 'character', 'vfx', 'ui']);
const PNG_SIGNATURE = '89504e470d0a1a0a';

const MAX_PNG_BYTES = 2 * 1024 * 1024;
const WARN_PNG_BYTES = 1024 * 1024;
const MAX_DIMENSION = 4096;
const WARN_DIMENSION = 2048;

async function main() {
  const errors = [];
  const warnings = [];

  const plan = await readJsonIfExists(planPath);
  const manifest = await readJsonIfExists(manifestPath);
  const objectManifest = await readJsonIfExists(objectManifestPath);
  const atlasManifests = await readAtlasManifests(errors);

  if (plan) {
    validatePlan(plan, errors);
    if (await pathExists(sourceRoot)) {
      await validatePlannedOutputs(plan, errors, warnings);
    }
  }
  if (manifest) {
    validateManifest(manifest, errors);
  }
  if (objectManifest && atlasManifests.length === 0) {
    await validateObjectManifest(objectManifest, errors, warnings);
  } else if (objectManifest) {
    validateObjectManifestSchema(objectManifest, errors);
  }
  await validateAtlasManifests(atlasManifests, errors, warnings);
  await validateRuntimeFolders(errors, warnings);

  report(errors, warnings);
}

function validatePlan(plan, errors) {
  if (plan.schema !== 'mmo-generated-asset-build-manifest-v1') {
    errors.push(`Unexpected generated asset plan schema: ${plan.schema}`);
  }
  if (!Array.isArray(plan.assets)) {
    errors.push('Generated asset plan must contain an assets array.');
    return;
  }

  const ids = new Set();
  for (const asset of plan.assets) {
    if (typeof asset.id !== 'string' || asset.id.length === 0) {
      errors.push('Generated asset has missing id.');
      continue;
    }
    if (ids.has(asset.id)) {
      errors.push(`Duplicate generated asset id: ${asset.id}`);
    }
    ids.add(asset.id);
    if (path.extname(asset.output ?? '').toLowerCase() !== '.png') {
      errors.push(`Generated runtime asset must output PNG: ${asset.id}`);
    }
    if (path.extname(asset.source ?? '').toLowerCase() !== '.png') {
      errors.push(`Generated source asset must be PNG: ${asset.id}`);
    }
    if (typeof asset.category !== 'string' || !ALLOWED_CATEGORIES.has(asset.category)) {
      errors.push(`Generated asset has invalid category '${asset.category}': ${asset.id}`);
    }
    resolveInside(sourceRoot, asset.source ?? '', `source path for ${asset.id}`, errors);
    resolveInside(visualRoot, asset.output ?? '', `output path for ${asset.id}`, errors);
  }
}

function validateManifest(manifest, errors) {
  if (manifest.schema !== 'mmo-generated-runtime-assets-v1') {
    errors.push(`Unexpected runtime asset manifest schema: ${manifest.schema}`);
  }
  if (!Array.isArray(manifest.assets)) {
    errors.push('Runtime asset manifest must contain an assets array.');
    return;
  }

  const ids = new Set();
  for (const asset of manifest.assets) {
    if (typeof asset.id !== 'string' || asset.id.length === 0) {
      errors.push('Runtime manifest asset has missing id.');
      continue;
    }
    if (ids.has(asset.id)) {
      errors.push(`Duplicate runtime manifest asset id: ${asset.id}`);
    }
    ids.add(asset.id);
    if (typeof asset.publicPath !== 'string' || !asset.publicPath.endsWith('.png')) {
      errors.push(`Runtime manifest asset must point at PNG: ${asset.id}`);
    }
  }
}

async function validateObjectManifest(manifest, errors, warnings) {
  validateObjectManifestSchema(manifest, errors);
  if (!Array.isArray(manifest.assets)) {
    return;
  }

  const ids = new Set();
  const atlasSizeCache = new Map();
  for (const asset of manifest.assets) {
    if (typeof asset.id !== 'string' || asset.id.length === 0) {
      errors.push('Object manifest asset has missing id.');
      continue;
    }
    if (ids.has(asset.id)) {
      errors.push(`Duplicate object manifest asset id: ${asset.id}`);
    }
    ids.add(asset.id);
    if (typeof asset.publicPath !== 'string' || !asset.publicPath.endsWith('.png')) {
      errors.push(`Object manifest asset must point at PNG: ${asset.id}`);
      continue;
    }
    const publicPath = path.join(visualRoot, asset.publicPath.replace(/^\/visual-assets\//, ''));
    if (!isInside(visualRoot, publicPath)) {
      errors.push(`Object manifest publicPath escapes visual root: ${asset.id}`);
      continue;
    }
    await validatePngFile(publicPath, errors, warnings, `${asset.id} publicPath`);
    await validateAtlasSourceRect(asset, publicPath, atlasSizeCache, errors);
  }

  for (const requiredId of REQUIRED_OBJECT_IDS) {
    if (!ids.has(requiredId)) {
      errors.push(`Object manifest is missing required backend object id: ${requiredId}`);
    }
  }
}

function validateObjectManifestSchema(manifest, errors) {
  if (manifest.schema !== 'mmo-map-object-assets-v1') {
    errors.push(`Unexpected object asset manifest schema: ${manifest.schema}`);
  }
  if (!Array.isArray(manifest.assets)) {
    errors.push('Object asset manifest must contain an assets array.');
    return;
  }

  const ids = new Set();
  for (const asset of manifest.assets) {
    if (typeof asset.id !== 'string' || asset.id.length === 0) {
      errors.push('Object manifest asset has missing id.');
      continue;
    }
    if (ids.has(asset.id)) {
      errors.push(`Duplicate object manifest asset id: ${asset.id}`);
    }
    ids.add(asset.id);
  }
}

async function readAtlasManifests(errors) {
  const atlasDir = path.join(visualRoot, 'atlases');
  let entries;
  try {
    entries = await fs.readdir(atlasDir, { withFileTypes: true });
  } catch {
    return [];
  }
  const manifests = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    const filePath = path.join(atlasDir, entry.name);
    try {
      manifests.push({ filePath, manifest: JSON.parse(await fs.readFile(filePath, 'utf8')) });
    } catch (error) {
      errors.push(`Could not read ${path.relative(frontendRoot, filePath)}: ${error instanceof Error ? error.message : error}`);
    }
  }
  return manifests;
}

async function validateAtlasManifests(atlasManifests, errors, warnings) {
  const objectIds = new Set();
  for (const { filePath, manifest } of atlasManifests) {
    if (manifest.schema !== 'mmo-visual-atlas-v1') {
      errors.push(`Unexpected atlas manifest schema in ${path.relative(frontendRoot, filePath)}: ${manifest.schema}`);
      continue;
    }
    if (typeof manifest.publicPath !== 'string' || !manifest.publicPath.endsWith('.png')) {
      errors.push(`Atlas manifest has invalid publicPath: ${path.relative(frontendRoot, filePath)}`);
      continue;
    }
    if (!Array.isArray(manifest.assets)) {
      errors.push(`Atlas manifest must contain assets array: ${path.relative(frontendRoot, filePath)}`);
      continue;
    }
    const atlasPath = path.join(visualRoot, manifest.publicPath.replace(/^\/visual-assets\//, ''));
    await validatePngFile(atlasPath, errors, warnings, `${manifest.id} atlas`);
    const atlasSize = await readPngDimensions(atlasPath, errors, manifest.id);
    const atlasSizeCache = atlasSize ? new Map([[atlasPath, atlasSize]]) : new Map();
    const ids = new Set();
    for (const asset of manifest.assets) {
      if (typeof asset.id !== 'string' || asset.id.length === 0) {
        errors.push(`Atlas asset has missing id: ${path.relative(frontendRoot, filePath)}`);
        continue;
      }
      if (ids.has(asset.id)) {
        errors.push(`Duplicate atlas asset id '${asset.id}' in ${path.relative(frontendRoot, filePath)}`);
      }
      ids.add(asset.id);
      if (manifest.category === 'object') {
        objectIds.add(asset.id);
      }
      if (atlasSize) {
        await validateAtlasSourceRect(asset, atlasPath, atlasSizeCache, errors);
      }
    }
  }
  if (objectIds.size > 0) {
    for (const requiredId of REQUIRED_OBJECT_IDS) {
      if (!objectIds.has(requiredId)) {
        errors.push(`Object atlas is missing required backend object id: ${requiredId}`);
      }
    }
  }
}

async function validateAtlasSourceRect(asset, publicPath, atlasSizeCache, errors) {
  const hasRect = asset.sourceX !== undefined
    || asset.sourceY !== undefined
    || asset.sourceWidth !== undefined
    || asset.sourceHeight !== undefined;
  if (!hasRect) return;

  if (![asset.sourceX, asset.sourceY, asset.sourceWidth, asset.sourceHeight].every((v) => typeof v === 'number' && Number.isFinite(v))) {
    errors.push(`Atlas-backed asset has incomplete/non-numeric source rect: ${asset.id}`);
    return;
  }

  const sourceX = asset.sourceX;
  const sourceY = asset.sourceY;
  const sourceWidth = asset.sourceWidth;
  const sourceHeight = asset.sourceHeight;
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    errors.push(`Atlas-backed asset has non-positive source rect size: ${asset.id}`);
    return;
  }
  if (sourceX < 0 || sourceY < 0) {
    errors.push(`Atlas-backed asset has negative source rect origin: ${asset.id}`);
    return;
  }

  const cacheKey = publicPath;
  let atlasSize = atlasSizeCache.get(cacheKey);
  if (!atlasSize) {
    atlasSize = await readPngDimensions(publicPath, errors, `atlas for ${asset.id}`);
    if (!atlasSize) return;
    atlasSizeCache.set(cacheKey, atlasSize);
  }

  if (sourceX + sourceWidth > atlasSize.width || sourceY + sourceHeight > atlasSize.height) {
    errors.push(
      `Atlas source rect out of bounds for ${asset.id}: rect=(${sourceX},${sourceY},${sourceWidth},${sourceHeight}) atlas=${atlasSize.width}x${atlasSize.height}`,
    );
  }
}

async function validatePlannedOutputs(plan, errors, warnings) {
  if (!Array.isArray(plan.assets)) return;
  for (const asset of plan.assets) {
    const outputPath = resolveInside(visualRoot, asset.output ?? '', 'planned output', errors);
    const sourcePath = resolveInside(sourceRoot, asset.source ?? '', 'source', errors);
    if (sourcePath) {
      await validatePngFile(sourcePath, errors, warnings, `${asset.id} source`, { checkBudget: false });
    }
    if (!outputPath) continue;
    await validatePngFile(outputPath, errors, warnings, asset.id);
  }
}

async function validateRuntimeFolders(errors, warnings) {
  for (const dir of runtimeDirs) {
    const dirPath = path.join(visualRoot, dir);
    const files = await listFiles(dirPath);
    for (const filePath of files) {
      const basename = path.basename(filePath);
      const extension = path.extname(filePath).toLowerCase();
      if (basename.includes(':Zone.Identifier') || basename.includes('\uf03aZone.Identifier')) {
        errors.push(`Remove OS metadata file: ${path.relative(visualRoot, filePath)}`);
        continue;
      }
      if (extension === '.svg' || extension === '.gif' || extension === '.aseprite') {
        errors.push(`Runtime asset folder contains non-PNG art: ${path.relative(visualRoot, filePath)}`);
      }
      if (extension === '.png') {
        await validatePngFile(filePath, errors, warnings, path.relative(visualRoot, filePath));
      }
    }
  }
}

async function validatePngFile(filePath, errors, warnings, label, options = {}) {
  let buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    errors.push(`Missing PNG asset for ${label}: ${path.relative(visualRoot, filePath)}`);
    return;
  }
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) {
    errors.push(`Invalid PNG asset for ${label}: ${path.relative(visualRoot, filePath)}`);
    return;
  }

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (options.checkBudget === false) {
    return;
  }
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    errors.push(`PNG exceeds max dimensions (${width}x${height}): ${path.relative(visualRoot, filePath)}`);
  } else if (width > WARN_DIMENSION || height > WARN_DIMENSION) {
    warnings.push(`PNG exceeds warning dimensions (${width}x${height}): ${path.relative(visualRoot, filePath)}`);
  }

  if (buffer.length > MAX_PNG_BYTES) {
    errors.push(`PNG exceeds max size (${formatBytes(buffer.length)}): ${path.relative(visualRoot, filePath)}`);
  } else if (buffer.length > WARN_PNG_BYTES) {
    warnings.push(`PNG exceeds warning size (${formatBytes(buffer.length)}): ${path.relative(visualRoot, filePath)}`);
  }
}

async function readPngDimensions(filePath, errors, label) {
  let buffer;
  try {
    buffer = await fs.readFile(filePath);
  } catch {
    errors.push(`Missing PNG asset for ${label}: ${path.relative(visualRoot, filePath)}`);
    return null;
  }
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== PNG_SIGNATURE) {
    errors.push(`Invalid PNG asset for ${label}: ${path.relative(visualRoot, filePath)}`);
    return null;
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function readJsonIfExists(filePath) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

async function pathExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(dirPath) {
  let entries;
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const filePath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFiles(filePath));
    } else if (entry.isFile()) {
      files.push(filePath);
    }
  }
  return files;
}

function report(errors, warnings) {
  for (const warning of warnings) {
    process.stderr.write(`warning: ${warning}\n`);
  }
  for (const error of errors) {
    process.stderr.write(`error: ${error}\n`);
  }
  if (errors.length > 0) {
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`Validated visual assets with ${warnings.length} warning(s).\n`);
}

function formatBytes(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function resolveInside(root, relativePath, label, errors) {
  if (typeof relativePath !== 'string' || path.isAbsolute(relativePath)) {
    errors.push(`Invalid ${label} path: ${relativePath}`);
    return null;
  }
  const resolved = path.resolve(root, relativePath);
  if (!isInside(root, resolved)) {
    errors.push(`${label} path escapes ${root}: ${relativePath}`);
    return null;
  }
  return resolved;
}

function isInside(root, targetPath) {
  const relative = path.relative(root, targetPath);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
