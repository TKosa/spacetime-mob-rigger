import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas } from 'canvas';

const outDir = path.resolve('frontend/asset-source/visual-assets/source/generated');
const defs = [
  ['terrain-grass.png', ['#5f9f4a','#6aa953','#4f8a3d','#7ab862']],
  ['terrain-sand.png', ['#d8c07a','#c9b06c','#e2cc89','#bfa35e']],
  ['terrain-water.png', ['#4d88c9','#3f74af','#5a97d6','#37699f']],
  ['terrain-floor.png', ['#8b8f96','#7b8088','#9aa0a8','#6f747c']],
  ['terrain-dirt.png', ['#8b6a49','#7a5b3e','#9a7753','#6f5237']],
  ['terrain-road.png', ['#8d7f67','#7b6e59','#9c8f76','#6d624f']],
  ['terrain-snow.png', ['#dfe9f4','#cfdceb','#edf4fb','#bccddd']],
  ['terrain-mud.png', ['#66503b','#5a4634','#745c44','#4f3d2e']],
  ['terrain-cobble.png', ['#8a8c91','#7a7d83','#9b9ea4','#6d7076']],
  ['terrain-dungeon-dark.png', ['#43464d','#373a40','#50545c','#2d3036']],
];
function rng(a){return function(){let t=a+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function hash(s){let h=2166136261;for(let i=0;i<s.length;i++)h=Math.imul(h^s.charCodeAt(i),16777619);return h>>>0;}
for (const [name,palette] of defs){
  const w=64,h=64; const rand=rng(hash(name));
  const c=createCanvas(w,h); const ctx=c.getContext('2d'); ctx.imageSmoothingEnabled=false;
  ctx.fillStyle=palette[0]; ctx.fillRect(0,0,w,h);
  for(let i=0;i<140;i++){const col=palette[Math.floor(rand()*palette.length)];const x=rand()*w,y=rand()*h,r=2+rand()*8;ctx.fillStyle=col;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
  const img=ctx.getImageData(0,0,w,h); const d=img.data;
  for(let i=0;i<d.length;i+=4){const n=Math.floor((rand()-0.5)*14);d[i]=Math.max(0,Math.min(255,d[i]+n));d[i+1]=Math.max(0,Math.min(255,d[i+1]+n));d[i+2]=Math.max(0,Math.min(255,d[i+2]+n));d[i+3]=255;}
  ctx.putImageData(img,0,0);
  await fs.writeFile(path.join(outDir,name), c.toBuffer('image/png'));
}
console.log('terrain regenerated full-bleed');
