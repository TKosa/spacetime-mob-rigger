#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '../..');
const candidates = [
  path.join(frontendRoot, 'tests/terrain/cliff_autotile_preview.test.ts'),
  path.join(frontendRoot, '../frontend/tests/terrain/cliff_autotile_preview.test.ts'),
];

const testFile = candidates.find((candidate) => fs.existsSync(candidate));
if (!testFile) {
  console.error('[assets:preview-cliffs] Missing cliff preview test file. Expected one of:');
  for (const candidate of candidates) {
    console.error(`  - ${path.relative(frontendRoot, candidate)}`);
  }
  process.exit(1);
}

const args = [
  'exec',
  '--',
  'vitest',
  'run',
  '--environment',
  'jsdom',
  '--root',
  '..',
  path.relative(frontendRoot, testFile),
];

const result = spawnSync('npm', args, {
  cwd: frontendRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    GENERATE_CLIFF_PREVIEWS: '1',
  },
});

if (typeof result.status === 'number') {
  process.exit(result.status);
}
process.exit(1);
