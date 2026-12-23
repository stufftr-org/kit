// Serves `pnpm build:pages`'s output (.pages-local) for the browser tests: `node serve.mjs <port>`
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '../../../.pages-local');
const port = Number(process.argv[2] ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

if (!existsSync(root)) {
  console.error('No .pages-local: run `pnpm build:pages` first');
  process.exit(1);
}

const resolve = (urlPath) => {
  const path = normalize(join(root, decodeURIComponent(urlPath.split('?')[0])));
  if (!path.startsWith(root)) return undefined;
  if (existsSync(path) && statSync(path).isDirectory()) return join(path, 'index.html');
  if (!existsSync(path) && existsSync(`${path}.html`)) return `${path}.html`;
  return path;
};

createServer((request, response) => {
  const path = resolve(request.url ?? '/');
  if (!path || !existsSync(path)) {
    response.writeHead(404).end('Not found');
    return;
  }
  response.writeHead(200, {
    'content-type': types[extname(path)] ?? 'application/octet-stream',
    'cache-control': 'no-store',
  });
  createReadStream(path).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`Serving .pages-local at http://127.0.0.1:${port}`));
