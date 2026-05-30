#!/usr/bin/env node

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const frontendRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(frontendRoot, '..');
const sourceRoot = path.resolve(repoRoot, 'barricade');
const targetRoot = path.resolve(frontendRoot, 'src/minigames/barricade/upstream');

const filesToSync = [
  'Barricade.html',
  'Barricade.js',
  'Game.js',
  'barricade.css',
  'chat.css',
  'EventHub.js',
  'PeerManager.js',
];

async function fileHash(filepath) {
  const data = await fs.readFile(filepath);
  return crypto.createHash('sha256').update(data).digest('hex');
}

async function ensureSourceExists() {
  for (const rel of filesToSync) {
    const full = path.join(sourceRoot, rel);
    try {
      await fs.access(full);
    } catch {
      throw new Error(`Missing upstream file: ${full}`);
    }
  }
}

async function copyFiles() {
  await fs.mkdir(targetRoot, { recursive: true });
  const summary = [];
  for (const rel of filesToSync) {
    const from = path.join(sourceRoot, rel);
    const to = path.join(targetRoot, rel);
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.copyFile(from, to);
    summary.push({
      file: rel,
      sha256: await fileHash(to),
    });
  }
  return summary;
}

async function writeManifest(summary) {
  const manifest = {
    syncedAt: new Date().toISOString(),
    sourceRoot: path.relative(repoRoot, sourceRoot),
    targetRoot: path.relative(repoRoot, targetRoot),
    files: summary,
  };
  const outPath = path.join(targetRoot, 'SYNC_MANIFEST.json');
  await fs.writeFile(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

async function main() {
  await ensureSourceExists();
  const summary = await copyFiles();
  await writeManifest(summary);
  process.stdout.write(
    `Synced ${summary.length} Barricade upstream files to ${path.relative(repoRoot, targetRoot)}\n`
  );
}

main().catch((error) => {
  process.stderr.write(`sync-barricade-upstream failed: ${String(error)}\n`);
  process.exitCode = 1;
});

