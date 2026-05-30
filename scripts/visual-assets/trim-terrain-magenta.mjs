import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas, loadImage } from 'canvas';

const files = [
  'terrain-grass.png','terrain-sand.png','terrain-water.png','terrain-floor.png','terrain-dirt.png',
  'terrain-road.png','terrain-snow.png','terrain-mud.png','terrain-cobble.png','terrain-dungeon-dark.png'
];
const dir = path.resolve('frontend/asset-source/visual-assets/source/generated');

function isMagenta(r,g,b){ return r > 230 && g < 40 && b > 230; }

for (const name of files) {
  const file = path.join(dir, name);
  const img = await loadImage(file);
  const src = createCanvas(img.width, img.height);
  const sctx = src.getContext('2d');
  sctx.drawImage(img,0,0);
  const { data } = sctx.getImageData(0,0,src.width,src.height);

  let minX=src.width, minY=src.height, maxX=-1, maxY=-1;
  for (let y=0;y<src.height;y++) for (let x=0;x<src.width;x++) {
    const i=(y*src.width+x)*4;
    const r=data[i], g=data[i+1], b=data[i+2], a=data[i+3];
    if (a < 16 || isMagenta(r,g,b)) continue;
    if (x<minX) minX=x; if (y<minY) minY=y; if (x>maxX) maxX=x; if (y>maxY) maxY=y;
  }
  if (maxX < minX || maxY < minY) continue;

  const pad = 1;
  minX=Math.max(0,minX-pad); minY=Math.max(0,minY-pad);
  maxX=Math.min(src.width-1,maxX+pad); maxY=Math.min(src.height-1,maxY+pad);
  const cw=maxX-minX+1, ch=maxY-minY+1;

  const out = createCanvas(64,64);
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(src, minX,minY,cw,ch, 0,0,64,64);
  await fs.writeFile(file, out.toBuffer('image/png'));
}
console.log('trimmed terrain magenta borders');
