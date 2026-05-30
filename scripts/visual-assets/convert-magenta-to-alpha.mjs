import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas, loadImage } from 'canvas';

const dir = path.resolve('frontend/asset-source/visual-assets/source/generated');
const entries = (await fs.readdir(dir)).filter((f) => f.endsWith('.png'));

function isMagenta(r, g, b) {
  return r >= 230 && g <= 35 && b >= 230;
}

let changed = 0;
for (const name of entries) {
  const file = path.join(dir, name);
  const img = await loadImage(file);
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;

  let localChanged = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (isMagenta(r, g, b)) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 0;
      localChanged += 1;
    }
  }

  if (localChanged > 0) {
    ctx.putImageData(image, 0, 0);
    await fs.writeFile(file, canvas.toBuffer('image/png'));
    changed += 1;
  }
}

console.log(`converted magenta->alpha in ${changed} files`);
