// Installs the packed packages in three small projects outside the repo, as an app would, and
// checks that each builds, starts, and shows a feed and a post form in Chrome (#770). The same for
// plain HTML pages with the CDN bundle (`html`), which need no install. In plain Node
// (`node`) every entry of every package must load:
//   pnpm build && pnpm check:packages <folder> && pnpm test:install <folder>
// CHROME_PATH: another Chrome or Chromium than the installed one.
import { execFile, spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';

const run = promisify(execFile);
const packed = process.argv[2] && resolve(process.argv[2]);
if (!packed) {
  console.error('Usage: pnpm test:install <folder with the packed packages>');
  process.exit(1);
}
const templates = join(import.meta.dirname, 'installTest');
const CDN = join(import.meta.dirname, '../packages/cdn/dist');
const TEXT = 'A post from the test relay';

/** Every package by name, from its packed file: none is on npm yet */
const tarballs = Object.fromEntries(
  readdirSync(join(packed, 'unpacked')).map((folder) => {
    const { name, version } = JSON.parse(
      readFileSync(join(packed, 'unpacked', folder, 'package.json'), 'utf8')
    );
    return [name, `file:${join(packed, `${name.slice(1).replace('/', '-')}-${version}.tgz`)}`];
  })
);

/** The template with the packed files in place of versions, also for packages' own dependencies */
const writeProject = (template, packages = {}) => {
  const folder = mkdtempSync(join(tmpdir(), `stufftr-${template}-`));
  cpSync(join(templates, template), folder, { recursive: true });
  const file = join(folder, 'package.json');
  const manifest = JSON.parse(readFileSync(file, 'utf8'));
  const dependencies = Object.fromEntries(
    Object.entries({ ...manifest.dependencies, ...packages }).map(([name, version]) => [
      name,
      tarballs[name] ?? version,
    ])
  );
  writeFileSync(file, JSON.stringify({ ...manifest, dependencies, overrides: tarballs }, null, 2));
  return folder;
};

/** A signed post, made with the nostr-tools of the package.json's project */
const signedPost = (packageJson) => {
  const load = createRequire(packageJson);
  const { finalizeEvent, generateSecretKey } = load('nostr-tools/pure');
  const created_at = Math.floor(Date.now() / 1000) - 60;
  return finalizeEvent({ kind: 1, created_at, tags: [], content: TEXT }, generateSecretKey());
};

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

const waitFor = async (url, server) => {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error('The server stopped');
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false
      )
    )
      return;
    await new Promise((done) => setTimeout(done, 200));
  }
  throw new Error('The server did not start');
};

/** Opens the page with one relay that has the post; what is wrong with it */
const checkPage = async (browser, url, post) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(`Error in the page: ${error.message}`));
  await page.route(
    (to) => to.origin !== new URL(url).origin,
    (route) => route.abort()
  );
  await page.routeWebSocket(/.*/, (socket) => {
    socket.onMessage((message) => {
      const [type, id, ...filters] = JSON.parse(String(message));
      if (type !== 'REQ') return;
      if (filters.some((f) => f.kinds?.includes(1))) {
        socket.send(JSON.stringify(['EVENT', id, post]));
      }
      socket.send(JSON.stringify(['EOSE', id]));
    });
  });
  await page.goto(url);
  const isShown = (locator, what) =>
    locator
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .catch(() => errors.push(`No ${what} in the page`));
  await isShown(page.locator('str-post-feed').getByText(TEXT), 'post in the feed');
  const form = page.locator('str-post').filter({
    has: page.getByRole('button', { name: 'Publish', exact: true }),
  });
  await isShown(form.getByRole('textbox', { name: /^Post/ }), 'post form');
  await page.close();
  return errors;
};

/** Runs a command in the folder; an error has its output */
const commandIn = (folder) => (name, args) =>
  run(name, args, { cwd: folder, maxBuffer: 1e8 }).catch((error) => {
    throw new Error(`${name} ${args.join(' ')}\n${error.stdout}\n${error.stderr}`);
  });

async function test(template, browser) {
  const folder = writeProject(template);
  const command = commandIn(folder);
  await command('npm', ['install', '--no-audit', '--no-fund']);
  await command('npm', ['run', 'build']);
  const port = await freePort();
  const server = spawn('npm', ['run', 'start', '--', String(port)], {
    cwd: folder,
    detached: true,
    stdio: 'ignore',
  });
  try {
    const url = `http://127.0.0.1:${port}/`;
    await waitFor(url, server);
    const errors = await checkPage(browser, url, signedPost(join(folder, 'package.json')));
    if (errors.length > 0) throw new Error(errors.join('\n'));
  } finally {
    process.kill(-server.pid); // npm and the server it started
  }
  rmSync(folder, { recursive: true });
}

/** All packages installed together, each entry loaded without a bundler */
async function testNode() {
  const folder = writeProject('node', tarballs);
  const command = commandIn(folder);
  await command('npm', ['install', '--no-audit', '--no-fund']);
  await command('npm', ['run', 'start']);
  rmSync(folder, { recursive: true });
}

/** The HTML pages next to the CDN bundle's files, as a website would have them */
async function testHtml(browser) {
  const pages = join(templates, 'html');
  const server = createHttpServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    const isPage = extname(path) === '.html';
    try {
      const body = readFileSync(join(isPage ? pages : CDN, path));
      response.setHeader('content-type', isPage ? 'text/html' : 'text/javascript');
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const post = signedPost(join(import.meta.dirname, '../packages/signer/package.json'));
  try {
    for (const page of readdirSync(pages)) {
      const url = `http://127.0.0.1:${server.address().port}/${page}`;
      const errors = await checkPage(browser, url, post);
      if (errors.length > 0) throw new Error(`${page}: ${errors.join('\n')}`);
    }
  } finally {
    server.close();
  }
}

const { CHROME_PATH } = process.env;
const browser = await chromium.launch(
  CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }
);
const names = readdirSync(templates);
const special = { html: testHtml, node: testNode };
const results = await Promise.allSettled(
  names.map((name) => (special[name] ? special[name](browser) : test(name, browser)))
);
await browser.close();
for (const [i, { reason }] of results.entries()) {
  console.log(reason ? `✗ ${names[i]}\n${reason.message}` : `✓ ${names[i]}`);
}
process.exit(results.some(({ status }) => status === 'rejected') ? 1 : 0);
