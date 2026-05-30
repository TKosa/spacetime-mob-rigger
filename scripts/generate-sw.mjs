import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const distDir = path.resolve('dist');
const assetsDir = path.join(distDir, 'assets');
const cacheName = `mmo-static-${Date.now()}`;

const files = await readdir(assetsDir);
const precache = files
  .filter((file) => /\.(js|css)$/.test(file))
  .map((file) => `/assets/${file}`);

const serviceWorkerSource = `const STATIC_CACHE = "${cacheName}";
const PRECACHE = ${JSON.stringify(precache, null, 2)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!PRECACHE.includes(url.pathname)) return;

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request))
  );
});
`;

await writeFile(path.join(distDir, 'sw.js'), serviceWorkerSource, 'utf8');
console.log('Generated dist/sw.js with precached assets:', precache);
