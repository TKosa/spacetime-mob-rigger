import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, loadImage } from 'canvas';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDir = path.resolve(__dirname, '..');
const publicDir = path.join(frontendDir, 'public');
const outputDir = path.join(publicDir, 'visual-assets', 'world2d-atlas', 'default');
const objectManifestPath = path.join(publicDir, 'visual-assets', 'objects', 'object-assets.json');

const DEFAULT_PAGE_SIZE = 2048;
const DEFAULT_PADDING = 2;

const TERRAIN_BIOMES = [
  ['grass', '/visual-assets/terrain/grass.png'],
  ['sand', '/visual-assets/terrain/sand.png'],
  ['water', '/visual-assets/terrain/water.png'],
  ['soft_grass', '/visual-assets/terrain/soft_grass.svg'],
  ['brick', '/visual-assets/terrain/brick_road_square.svg'],
  ['brick2', '/visual-assets/terrain/brick2.png'],
];

const manifest = JSON.parse(await fs.readFile(objectManifestPath, 'utf8'));
const objectAssets = Array.isArray(manifest.assets) ? manifest.assets : [];

const sources = [
  ...TERRAIN_BIOMES.map(([id, previewPath]) => ({
    id,
    kind: 'terrain',
    sourcePath: previewPath,
    drawWidth: 1,
    drawHeight: 1,
    pivotX: 0,
    pivotY: 0,
  })),
  ...objectAssets.flatMap((record) => {
    const id = typeof record.id === 'string'
      ? record.id
      : typeof record.name === 'string'
        ? record.name
        : null;
    const sourcePath = typeof record.publicPath === 'string' ? record.publicPath : null;
    if (!id || !sourcePath) {
      return [];
    }
    const width = typeof record.width === 'number' && Number.isFinite(record.width) ? record.width : undefined;
    const height = typeof record.height === 'number' && Number.isFinite(record.height) ? record.height : undefined;
    return [{
      id,
      kind: 'object',
      sourcePath,
      sourceWidth: width,
      sourceHeight: height,
      drawWidth: (width ?? 64) / 64,
      drawHeight: (height ?? 64) / 64,
      pivotX: 0.5,
      pivotY: 1,
      offsetY: typeof record.yOffsetTiles === 'number' && Number.isFinite(record.yOffsetTiles) ? record.yOffsetTiles : 0,
      animated: record.animated === true,
      animationGroupId: record.animated === true ? id : undefined,
      animationDurationMs: record.animated === true ? 1000 : undefined,
    }];
  }),
];

const loadedSources = await Promise.all(sources.map(loadAtlasSource));
const pages = [];
const frames = [];
const animationGroups = new Map();

for (const source of loadedSources) {
  const placement = placeSource(pages, source, DEFAULT_PAGE_SIZE, DEFAULT_PADDING);
  placement.ctx.drawImage(source.image, placement.rect.x, placement.rect.y, placement.rect.width, placement.rect.height);

  const frameId = `${source.descriptor.kind}:${source.descriptor.id}`;
  frames.push({
    id: frameId,
    sourceId: source.descriptor.id,
    kind: source.descriptor.kind,
    pageId: placement.id,
    pixelRect: placement.rect,
    uvRect: createAtlasUvRect(placement.rect, DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE),
    drawWidth: source.descriptor.drawWidth,
    drawHeight: source.descriptor.drawHeight,
    pivot: {
      x: source.descriptor.pivotX ?? 0.5,
      y: source.descriptor.pivotY ?? 0.5,
    },
    offset: {
      x: source.descriptor.offsetX ?? 0,
      y: source.descriptor.offsetY ?? 0,
    },
    animated: source.descriptor.animated === true,
    animationGroupId: source.descriptor.animationGroupId,
    sourcePath: source.descriptor.sourcePath,
  });

  if (source.descriptor.animationGroupId) {
    animationGroups.set(source.descriptor.animationGroupId, {
      id: source.descriptor.animationGroupId,
      loop: true,
      frames: [{
        frameId,
        durationMs: source.descriptor.animationDurationMs ?? 1000,
      }],
    });
  }
}

await fs.mkdir(outputDir, { recursive: true });

const pageRecords = [];
for (let index = 0; index < pages.length; index += 1) {
  const page = pages[index];
  const fileName = `page-${index}.png`;
  const filePath = path.join(outputDir, fileName);
  await fs.writeFile(filePath, page.canvas.toBuffer('image/png'));
  pageRecords.push({
    id: page.id,
    width: DEFAULT_PAGE_SIZE,
    height: DEFAULT_PAGE_SIZE,
    imagePath: `/visual-assets/world2d-atlas/default/${fileName}`,
  });
}

const outputManifest = {
  source: 'prebuilt',
  builtAtMs: Date.now(),
  pages: pageRecords,
  frames,
  animationGroups: [...animationGroups.values()],
};

await fs.writeFile(
  path.join(outputDir, 'manifest.json'),
  `${JSON.stringify(outputManifest, null, 2)}\n`,
  'utf8',
);

console.log(`Built world2d atlas with ${pageRecords.length} page(s) and ${frames.length} frame(s).`);
console.log(`Output: ${outputDir}`);

async function loadAtlasSource(descriptor) {
  const absolutePath = path.join(publicDir, descriptor.sourcePath.replace(/^\//, ''));
  const image = await loadAtlasImage(absolutePath, descriptor);
  const width = normalizePixelSize(descriptor.sourceWidth, image.width);
  const height = normalizePixelSize(descriptor.sourceHeight, image.height);
  if (width <= 0 || height <= 0) {
    throw new Error(`Atlas source '${descriptor.id}' resolved to an empty image.`);
  }
  return {
    descriptor,
    image,
    width,
    height,
  };
}

async function loadAtlasImage(absolutePath, descriptor) {
  if (path.extname(absolutePath).toLowerCase() !== '.svg') {
    return loadImage(absolutePath);
  }

  const source = await fs.readFile(absolutePath, 'utf8');
  const sizedSource = ensureSvgIntrinsicSize(
    source,
    normalizePixelSize(descriptor.sourceWidth, undefined),
    normalizePixelSize(descriptor.sourceHeight, undefined),
  );
  return loadImage(Buffer.from(sizedSource, 'utf8'));
}

function normalizePixelSize(preferred, fallback) {
  if (typeof preferred === 'number' && Number.isFinite(preferred) && preferred > 0) {
    return Math.round(preferred);
  }
  if (typeof fallback === 'number' && Number.isFinite(fallback) && fallback > 0) {
    return Math.max(1, Math.round(fallback));
  }
  return 0;
}

function ensureSvgIntrinsicSize(source, preferredWidth, preferredHeight) {
  const svgTagMatch = source.match(/<svg\b[^>]*>/i);
  if (!svgTagMatch) {
    return source;
  }
  const svgTag = svgTagMatch[0];
  const existingWidth = parseSvgLength(svgTag.match(/\bwidth="([^"]+)"/i)?.[1] ?? null);
  const existingHeight = parseSvgLength(svgTag.match(/\bheight="([^"]+)"/i)?.[1] ?? null);
  if (existingWidth !== null && existingHeight !== null) {
    return source;
  }

  const viewBox = svgTag.match(/\bviewBox="([^"]+)"/i)?.[1] ?? null;
  const viewBoxSize = parseSvgViewBoxSize(viewBox);
  const width = preferredWidth > 0 ? preferredWidth : viewBoxSize.width;
  const height = preferredHeight > 0 ? preferredHeight : viewBoxSize.height;
  if (width <= 0 || height <= 0) {
    return source;
  }

  const nextSvgTag = svgTag
    .replace(/>$/, ` width="${width}" height="${height}">`);
  return source.replace(svgTag, nextSvgTag);
}

function parseSvgLength(value) {
  if (!value) {
    return null;
  }
  const match = value.trim().match(/^([0-9]*\.?[0-9]+)(px)?$/i);
  if (!match) {
    return null;
  }
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? Math.round(parsed) : null;
}

function parseSvgViewBoxSize(viewBox) {
  if (!viewBox) {
    return { width: 0, height: 0 };
  }
  const parts = viewBox.trim().split(/[\s,]+/).map(Number);
  if (parts.length !== 4 || parts.some((value) => !Number.isFinite(value))) {
    return { width: 0, height: 0 };
  }
  return {
    width: Math.max(0, Math.round(parts[2])),
    height: Math.max(0, Math.round(parts[3])),
  };
}

function placeSource(pages, source, pageSize, padding) {
  const requiredWidth = source.width + padding;
  const requiredHeight = source.height + padding;
  if (requiredWidth > pageSize || requiredHeight > pageSize) {
    throw new Error(`Atlas source '${source.descriptor.id}' is larger than the atlas page size.`);
  }

  let page = pages[pages.length - 1];
  if (!page) {
    page = createMutableAtlasPage(pages.length, pageSize);
    pages.push(page);
  }

  if (page.cursorX + requiredWidth > pageSize) {
    page.cursorX = 0;
    page.cursorY += page.rowHeight;
    page.rowHeight = 0;
  }

  if (page.cursorY + requiredHeight > pageSize) {
    page = createMutableAtlasPage(pages.length, pageSize);
    pages.push(page);
  }

  const rect = {
    x: page.cursorX,
    y: page.cursorY,
    width: source.width,
    height: source.height,
  };

  page.cursorX += requiredWidth;
  page.rowHeight = Math.max(page.rowHeight, requiredHeight);
  return { ...page, rect };
}

function createMutableAtlasPage(pageIndex, pageSize) {
  const canvas = createCanvas(pageSize, pageSize);
  const ctx = canvas.getContext('2d');
  return {
    id: `world2d-page-${pageIndex}`,
    canvas,
    ctx,
    cursorX: 0,
    cursorY: 0,
    rowHeight: 0,
  };
}

function createAtlasUvRect(rect, pageWidth, pageHeight) {
  return {
    u0: rect.x / pageWidth,
    v0: rect.y / pageHeight,
    u1: (rect.x + rect.width) / pageWidth,
    v1: (rect.y + rect.height) / pageHeight,
  };
}
