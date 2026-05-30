import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)));
const frontendRoot = path.resolve(scriptRoot, '..', '..');
const repoRoot = path.resolve(frontendRoot, '..');
const visualRoots = [
  path.join(frontendRoot, 'asset-source', 'visual-assets'),
  path.join(frontendRoot, 'public', 'visual-assets'),
  path.join(frontendRoot, 'scripts', 'visual-assets'),
  path.join(frontendRoot, 'config', 'visual-assets'),
  path.join(frontendRoot, 'tmp', 'asset-previews'),
];
const sinceHours = Number.parseFloat(readArg('--since-hours') ?? '24');
const cutoff = Date.now() - (Number.isFinite(sinceHours) && sinceHours > 0 ? sinceHours : 24) * 60 * 60 * 1000;
const maxRows = Number.parseInt(readArg('--max') ?? '80', 10);

const recentFiles = [];
for (const root of visualRoots) {
  await collectRecentFiles(root, recentFiles);
}
recentFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

if (recentFiles.length === 0) {
  console.log(`No visual asset files changed in the last ${sinceHours} hour(s).`);
} else {
  console.log(`Visual asset files changed in the last ${sinceHours} hour(s):`);
  for (const file of recentFiles.slice(0, maxRows)) {
    console.log(`${new Date(file.mtimeMs).toISOString()}  ${path.relative(repoRoot, file.path)}  ${formatBytes(file.size)}`);
  }
  if (recentFiles.length > maxRows) {
    console.log(`... ${recentFiles.length - maxRows} more file(s). Re-run with --max ${recentFiles.length} to show all.`);
  }
}

console.log('\nNote: visual asset source/runtime folders are mostly git-ignored. Use `git status --short --ignored=matching -- frontend/asset-source/visual-assets frontend/public/visual-assets` for git-specific status, and `git add -f` for intentional PNG/atlas changes.');

function readArg(flag) {
  const index = process.argv.indexOf(flag);
  if (index < 0 || index + 1 >= process.argv.length) return null;
  return process.argv[index + 1];
}

async function collectRecentFiles(root, files) {
  let entries;
  try {
    entries = await fs.readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const filePath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      await collectRecentFiles(filePath, files);
      continue;
    }
    if (!entry.isFile()) continue;
    const stat = await fs.stat(filePath);
    if (stat.mtimeMs >= cutoff) {
      files.push({ path: filePath, mtimeMs: stat.mtimeMs, size: stat.size });
    }
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}
