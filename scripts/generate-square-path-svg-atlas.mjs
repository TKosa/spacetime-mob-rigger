import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSquareQuarterAtlasSvg } from '../src/terrain/pathAutotiler2/squarePathSvgGeometry.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(__dirname, '../public/visual-assets/paths/square_path_quarters.svg');

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, buildSquareQuarterAtlasSvg(), 'utf8');

console.log(`Wrote ${outputPath}`);
