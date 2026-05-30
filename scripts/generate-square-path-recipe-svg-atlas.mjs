import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSquareQuarterRecipeAtlasSvg } from '../src/terrain/pathAutotiler2/squarePathSvgGeometry.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(__dirname, '../public/visual-assets/paths/square_path_quarter_recipes.svg');

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, buildSquareQuarterRecipeAtlasSvg(), 'utf8');

console.log(`Wrote ${outputPath}`);
