import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas, loadImage } from 'canvas';
const file = path.resolve('frontend/asset-source/visual-assets/source/generated/terrain-floor.png');
const img = await loadImage(file);
const src = createCanvas(img.width, img.height);
const s = src.getContext('2d');
s.drawImage(img,0,0);
const id = s.getImageData(0,0,src.width,src.height);
const d = id.data;
const isM=(r,g,b)=>r>220&&g<70&&b>220;
let minX=src.width,minY=src.height,maxX=-1,maxY=-1;
for(let y=0;y<src.height;y++)for(let x=0;x<src.width;x++){const i=(y*src.width+x)*4;const r=d[i],g=d[i+1],b=d[i+2],a=d[i+3];if(a<16||isM(r,g,b))continue;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);} 
const out=createCanvas(64,64);const o=out.getContext('2d');
const inset=2;const sx=Math.min(maxX,minX+inset),sy=Math.min(maxY,minY+inset),sw=Math.max(1,(maxX-minX+1)-inset*2),sh=Math.max(1,(maxY-minY+1)-inset*2);
o.drawImage(src,sx,sy,sw,sh,0,0,64,64);
await fs.writeFile(file, out.toBuffer('image/png'));
console.log('fixed floor edges');
