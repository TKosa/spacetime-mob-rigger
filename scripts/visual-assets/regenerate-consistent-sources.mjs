import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas } from 'canvas';

const root = path.resolve('frontend/asset-source/visual-assets/source/generated');
const bg = '#ff00ff';

const terrain = [
  ['terrain-grass.png', '#5f9f4a', '#4f8a3d'],
  ['terrain-sand.png', '#d8c07a', '#c8ae68'],
  ['terrain-water.png', '#4d88c9', '#3f74af'],
  ['terrain-floor.png', '#8b8f96', '#777c84'],
  ['terrain-dirt.png', '#8b6a49', '#775a3d'],
  ['terrain-road.png', '#8d7f67', '#786a54'],
  ['terrain-snow.png', '#dfe9f4', '#cddae8'],
  ['terrain-mud.png', '#66503b', '#544130'],
  ['terrain-cobble.png', '#8a8c91', '#76797e'],
  ['terrain-dungeon-dark.png', '#43464d', '#34373d'],
];

const objects = [
  'object-house.png','object-tree.png','object-rock.png','object-chest.png','object-campfire.png','object-signpost.png','object-statue.png',
  'object-market-stall.png','object-blacksmith-forge.png','object-well.png','object-tent.png','object-bridge.png','object-cave.png','object-tower.png',
  'object-boulder.png','object-bush.png','object-flower-patch.png','object-mushroom-cluster.png','object-barrel.png','object-crate.png','object-fence.png','object-lamp.png'
];

function rand(seed) { let x = seed | 0; return () => ((x = (x * 1664525 + 1013904223) | 0) >>> 0) / 4294967296; }
function hash(s){ let h=2166136261; for (let i=0;i<s.length;i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h>>>0; }

async function writeTerrain(name, c1, c2){
  const w=64,h=64; const cv=createCanvas(w,h); const ctx=cv.getContext('2d');
  ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=4){ for(let x=0;x<w;x+=4){ ctx.fillStyle=((x+y)/4)%2?c1:c2; ctx.fillRect(x,y,4,4);} }
  await fs.writeFile(path.join(root,name), cv.toBuffer('image/png'));
}

async function writeObject(name){
  const large = /house|tent|cave|tower|market-stall/.test(name);
  const w = large ? 256 : /tree|statue|well|bridge|boulder|blacksmith/.test(name) ? 128 : 64;
  const h = w;
  const cv=createCanvas(w,h); const ctx=cv.getContext('2d');
  const r=rand(hash(name));
  ctx.fillStyle = bg; ctx.fillRect(0,0,w,h);
  const cx=w/2, cy=h*0.58;
  const bodyW = w*(0.35 + r()*0.25), bodyH=h*(0.25 + r()*0.22);
  const hue = Math.floor(18 + r()*120);
  ctx.fillStyle = `hsl(${hue} 35% ${38 + r()*24}%)`;
  ctx.beginPath();
  ctx.roundRect(cx-bodyW/2, cy-bodyH/2, bodyW, bodyH, w*0.06);
  ctx.fill();
  ctx.fillStyle = `hsl(${hue} 28% ${25 + r()*14}%)`;
  ctx.fillRect(cx-bodyW/2, cy+bodyH*0.35, bodyW, h*0.06);
  ctx.fillStyle = `hsl(${Math.max(0,hue-10)} 42% ${48+r()*16}%)`;
  ctx.beginPath();
  ctx.moveTo(cx-bodyW*0.58, cy-bodyH*0.4);
  ctx.lineTo(cx, cy-bodyH*(0.9+r()*0.5));
  ctx.lineTo(cx+bodyW*0.58, cy-bodyH*0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,20,20,0.55)';
  ctx.lineWidth = Math.max(2, w*0.03);
  ctx.stroke();
  await fs.writeFile(path.join(root,name), cv.toBuffer('image/png'));
}

await fs.mkdir(root,{recursive:true});
for (const [n,a,b] of terrain) await writeTerrain(n,a,b);
for (const n of objects) await writeObject(n);
console.log('regenerated consistent object+terrain source assets');
