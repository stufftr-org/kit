// Serves `pnpm build:pages`'s output (.pages-local) for the browser tests: `node serve.mjs <port> [--isolate] [--evolu=<url>]`
// --isolate: for browsers the tests can't route (real Safari), a Content-Security-Policy keeps every page
// from connecting to any host but this one (relays, uploads, NIP-05) and from loading outside pictures
// --evolu: the Evolu relay the pages' scripts name instead of the public one
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '../../../.pages-local');
const port = Number(process.argv[2] ?? 4173);
const isolate = process.argv.includes('--isolate');
const evolu = process.argv.find((arg) => arg.startsWith('--evolu='))?.slice('--evolu='.length);
const PUBLIC_EVOLU = 'wss://free.evoluhq.com';
const ISOLATED = [
  "connect-src 'self' ws://127.0.0.1:* ws://localhost:*",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "frame-src 'self'",
].join('; ');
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
    ...(isolate ? { 'content-security-policy': ISOLATED } : {}),
  });
  if (evolu && extname(path) === '.js') {
    response.end(readFileSync(path, 'utf8').replaceAll(PUBLIC_EVOLU, evolu));
    return;
  }
  createReadStream(path).pipe(response);
}).listen(port, '127.0.0.1', () => console.log(`Serving .pages-local at http://127.0.0.1:${port}`));
