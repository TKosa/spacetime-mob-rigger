import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const STRINGS_PATH = path.join(ROOT, 'src', 'i18n', 'strings.json');
const INDEX_HTML_PATH = path.join(ROOT, 'index.html');

const EXCLUDED_DIRS = new Set(['node_modules', 'dist', 'dist-sim', '.git']);
const DYNAMIC_KEYS = [
  'admin.tabs.players',
  'admin.tabs.structures',
  'chat.tags.system',
  'chat.tags.map',
  'chat.tags.guild',
  'chat.tags.friends',
  'chat.tags.whisper',
  'i18n.languages.en.label',
  'i18n.languages.fr.label',
  'structures.palette.wallVert',
  'structures.palette.wallHoriz',
  'structures.palette.townGate',
  'structures.palette.ruinsPillar',
  'structures.palette.shrine',
];

function walk(dir, out = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (EXCLUDED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function loadStrings() {
  const raw = fs.readFileSync(STRINGS_PATH, 'utf8');
  return JSON.parse(raw);
}

function flattenKeys(node, prefix = '', out = []) {
  if (!node || typeof node !== 'object') return out;
  const keys = Object.keys(node);
  const allStrings = keys.length > 0 && keys.every((k) => typeof node[k] === 'string');
  if (allStrings) {
    if (prefix) out.push(prefix);
    return out;
  }
  for (const key of keys) {
    const next = prefix ? `${prefix}.${key}` : key;
    flattenKeys(node[key], next, out);
  }
  return out;
}

function extractKeysFromTs(source) {
  const keys = new Set();
  if (!/from\s+['"][^'"]*\/i18n['"]/.test(source)) {
    return keys;
  }
  const singleQuote = /\bt\(\s*'([^']+)'\s*(?:,|\))/g;
  const doubleQuote = /\bt\(\s*"([^"]+)"\s*(?:,|\))/g;
  let match;
  while ((match = singleQuote.exec(source))) {
    keys.add(match[1]);
  }
  while ((match = doubleQuote.exec(source))) {
    keys.add(match[1]);
  }
  return keys;
}

function extractKeysFromHtml(source) {
  const keys = new Set();
  const direct = /data-i18n="([^"]+)"/g;
  const attr = /data-i18n-attr="([^"]+)"/g;
  let match;
  while ((match = direct.exec(source))) {
    keys.add(match[1].trim());
  }
  while ((match = attr.exec(source))) {
    const spec = match[1];
    const pairs = spec.split(';').map((entry) => entry.trim()).filter(Boolean);
    for (const pair of pairs) {
      const parts = pair.split(':').map((part) => part.trim());
      if (parts.length >= 2) {
        keys.add(parts[1]);
      }
    }
  }
  return keys;
}

function main() {
  const strings = loadStrings();
  const definedKeys = new Set(flattenKeys(strings));

  const usedKeys = new Set();
  DYNAMIC_KEYS.forEach((key) => usedKeys.add(key));

  const files = walk(path.join(ROOT, 'src'));
  for (const file of files) {
    if (!file.endsWith('.ts')) continue;
    const src = fs.readFileSync(file, 'utf8');
    for (const key of extractKeysFromTs(src)) {
      usedKeys.add(key);
    }
  }

  if (fs.existsSync(INDEX_HTML_PATH)) {
    const html = fs.readFileSync(INDEX_HTML_PATH, 'utf8');
    for (const key of extractKeysFromHtml(html)) {
      usedKeys.add(key);
    }
  }

  const missing = [...usedKeys].filter((key) => !definedKeys.has(key)).sort();
  const unused = [...definedKeys].filter((key) => !usedKeys.has(key)).sort();

  if (missing.length) {
    console.error('\nMissing i18n keys (used but not defined):');
    for (const key of missing) console.error(`- ${key}`);
  }

  if (unused.length) {
    console.warn('\nUnused i18n keys (defined but not used):');
    for (const key of unused) console.warn(`- ${key}`);
  }

  if (!missing.length && !unused.length) {
    console.log('i18n check OK: no missing or unused keys.');
  } else if (!missing.length) {
    console.log(`i18n check OK: ${unused.length} unused key(s).`);
  }

  if (missing.length) process.exit(1);
}

main();
