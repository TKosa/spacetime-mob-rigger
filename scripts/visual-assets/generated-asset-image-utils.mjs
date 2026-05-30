import { createCanvas, loadImage } from 'canvas';

export async function buildProcessedAssetCanvas(asset, sourcePath) {
  if (asset.copyMode === 'passthrough') {
    const source = await loadImage(sourcePath);
    const outputCanvas = createCanvas(source.width, source.height);
    const passthroughCtx = outputCanvas.getContext('2d');
    passthroughCtx.imageSmoothingEnabled = false;
    passthroughCtx.drawImage(source, 0, 0);
    return outputCanvas;
  }

  const source = await loadImage(sourcePath);
  const sourceCanvas = createCanvas(source.width, source.height);
  const sourceCtx = sourceCanvas.getContext('2d');
  sourceCtx.imageSmoothingEnabled = true;
  sourceCtx.drawImage(source, 0, 0);

  if (typeof asset.transparentKey === 'string' && asset.transparentKey.length > 0) {
    applyChromaKey(sourceCanvas, parseHexColor(asset.transparentKey));
  }

  const crop = findAlphaBounds(sourceCanvas) ?? { x: 0, y: 0, width: source.width, height: source.height };
  const outputCanvas = createCanvas(asset.width, asset.height);
  const outputCtx = outputCanvas.getContext('2d');
  outputCtx.imageSmoothingEnabled = true;
  outputCtx.imageSmoothingQuality = 'high';

  const fit = asset.fit ?? (asset.category === 'terrain' ? 'cover' : 'contain');
  const placement = computePlacement(crop.width, crop.height, asset.width, asset.height, fit);
  outputCtx.drawImage(
    sourceCanvas,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    placement.x,
    placement.y,
    placement.width,
    placement.height,
  );
  return outputCanvas;
}

function applyChromaKey(canvas, keyColor) {
  const ctx = canvas.getContext('2d');
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  const hard = 42;
  const soft = 110;
  for (let i = 0; i < data.length; i += 4) {
    const dist = colorDistance(data[i], data[i + 1], data[i + 2], keyColor);
    if (dist <= hard) {
      data[i + 3] = 0;
      continue;
    }
    if (dist <= soft) {
      const a = Math.round(((dist - hard) / (soft - hard)) * 255);
      data[i + 3] = Math.min(data[i + 3], a);
    }
  }
  ctx.putImageData(image, 0, 0);
}

function findAlphaBounds(canvas) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = data[(y * canvas.width + x) * 4 + 3];
      if (alpha <= 8) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return maxX < minX ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function computePlacement(sw, sh, tw, th, fit) {
  const scale = fit === 'cover' ? Math.max(tw / sw, th / sh) : Math.min(tw / sw, th / sh) * 0.9;
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));
  return { x: Math.round((tw - w) / 2), y: Math.round((th - h) / 2), width: w, height: h };
}

function parseHexColor(hex) {
  const normalized = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) {
    throw new Error(`Invalid hex color '${hex}'`);
  }
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
}

function colorDistance(r, g, b, key) {
  const dr = r - key.r;
  const dg = g - key.g;
  const db = b - key.b;
  return Math.sqrt((dr * dr) + (dg * dg) + (db * db));
}
