import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas, loadImage } from 'canvas';

const files = ['terrain-sand.png', 'terrain-water.png'];
const dir = path.resolve('frontend/asset-source/visual-assets/source/generated');

function isMagenta(r,g,b){ return r > 220 && g < 70 && b > 220; }

for (const name of files) {
  const file = path.join(dir, name);
  const img = await loadImage(file);
  const src = createCanvas(img.width, img.height);
  const sctx = src.getContext('2d');
  sctx.drawImage(img, 0, 0);
  const id = sctx.getImageData(0,0,src.width,src.height);
  const d = id.data;

  let minX=src.width, minY=src.height, maxX=-1, maxY=-1;
  for (let y=0;y<src.height;y++) {
    for (let x=0;x<src.width;x++) {
      const i=(y*src.width+x)*4;
      const r=d[i], g=d[i+1], b=d[i+2], a=d[i+3];
      if (a < 16 || isMagenta(r,g,b)) continue;
      if (x<minX) minX=x; if (y<minY) minY=y; if (x>maxX) maxX=x; if (y>maxY) maxY=y;
    }
  }
  if (maxX < minX || maxY < minY) continue;

  const out = createCanvas(64,64);
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';

  // Slight inset to aggressively exclude border fringe.
  const inset = 2;
  const sx = Math.min(maxX, minX + inset);
  const sy = Math.min(maxY, minY + inset);
  const sw = Math.max(1, (maxX - minX + 1) - inset * 2);
  const sh = Math.max(1, (maxY - minY + 1) - inset * 2);
  octx.drawImage(src, sx, sy, sw, sh, 0, 0, 64, 64);

  const outId = octx.getImageData(0,0,64,64);
  const od = outId.data;
  for (let i=0;i<od.length;i+=4){
    if (isMagenta(od[i],od[i+1],od[i+2])) {
      const j = i >= 4 ? i-4 : i+4;
      od[i] = od[j]; od[i+1]=od[j+1]; od[i+2]=od[j+2]; od[i+3]=255;
    }
  }
  octx.putImageData(outId,0,0);
  await fs.writeFile(file, out.toBuffer('image/png'));
}
console.log('fixed sand/water edges');
