// A short check in real Safari over WebDriver (safaridriver), beside the Playwright projects:
// `node tests/browser/safari.mjs`, after `pnpm build:pages`. Once: `safaridriver --enable` (asks for
// your password), and in Safari: Develop → Allow Remote Automation.
// No relay is reached: the pages are served with --isolate (see support/serve.mjs), and nothing is
// signed (Safari has no test signer here). Screenshots go to results/safari/.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PORT = 4174;
const DRIVER = 4445;
const BASE = `http://127.0.0.1:${PORT}`;
const out = join(import.meta.dirname, 'results/safari');
mkdirSync(out, { recursive: true });

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function waitFor(url) {
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await sleep(200);
    }
  }
  throw new Error(`${url} didn't answer`);
}

const server = spawn(
  'node',
  [join(import.meta.dirname, 'support/serve.mjs'), String(PORT), '--isolate'],
  {
    stdio: 'inherit',
  }
);
const driver = spawn('safaridriver', ['-p', String(DRIVER)], { stdio: 'inherit' });

async function call(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${DRIVER}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${JSON.stringify(json.value)}`);
  return json.value;
}

const results = [];
let session;
try {
  await waitFor(BASE);
  await waitFor(`http://127.0.0.1:${DRIVER}/status`);
  ({ sessionId: session } = await call('POST', '/session', {
    capabilities: { alwaysMatch: { browserName: 'safari' } },
  }));
  const s = (path) => `/session/${session}${path}`;
  const run = (script, args = []) => call('POST', s('/execute/sync'), { script, args });
  const runAsync = (script, args = []) => call('POST', s('/execute/async'), { script, args });
  const shot = async (name) =>
    writeFileSync(
      join(out, `${name}.png`),
      Buffer.from(await call('GET', s('/screenshot')), 'base64')
    );
  const check = (name, ok, detail = '') => {
    results.push({ name, ok, detail });
    console.log(`${ok ? '✓' : '✘'} ${name}${detail ? ` (${detail})` : ''}`);
  };
  await call('POST', s('/window/rect'), { width: 1280, height: 900 });

  // Each page loads and all its elements get defined, light and dark
  const pages = {
    demo: '/examples/dashboard-demo/',
    creator: '/manifest-creator/',
    share: '/examples/pwa-share/',
    gigs: '/examples/gigs/',
  };
  for (const [name, path] of Object.entries(pages)) {
    await call('POST', s('/url'), { url: `${BASE}${path}` });
    await sleep(4000);
    const state = await run(
      `const all = [...document.querySelectorAll('*')].filter((e) => e.localName.includes('-'));
       return { elements: all.length, undefined: [...new Set(all.filter((e) => !e.matches(':defined')).map((e) => e.localName))] };`
    );
    check(
      `${name}: loads, its elements defined`,
      state.elements > 0 && state.undefined.length === 0,
      JSON.stringify(state)
    );
    await shot(`${name}-light`);
    await run(`document.documentElement.classList.add('dark')`);
    await sleep(500);
    await shot(`${name}-dark`);
  }

  // The dashboard demo's header links: the URL stays on the one clicked, also after scrolling
  await call('POST', s('/url'), { url: `${BASE}/examples/dashboard-demo/` });
  await sleep(2000);
  const links = await call('POST', s('/elements'), {
    using: 'css selector',
    value: 'nav[aria-label="Sections"] a',
  });
  for (const link of links) {
    const id = Object.values(link)[0];
    const href = await call('GET', s(`/element/${id}/attribute/href`));
    await call('POST', s(`/element/${id}/click`), {});
    await sleep(1500);
    const settled = await run('return location.hash');
    await run('window.scrollBy(0, 300)');
    await sleep(1000);
    const scrolled = await run('return location.hash');
    check(
      `demo header link ${href}`,
      settled === href && scrolled === href,
      `after the jump ${settled}, after scrolling ${scrolled}`
    );
  }
  await shot('demo-header-links');

  // The demo on a phone-wide window
  await call('POST', s('/window/rect'), { width: 390, height: 844 });
  await call('POST', s('/url'), { url: `${BASE}/examples/dashboard-demo/` });
  await sleep(2500);
  await shot('demo-phone-width');
} catch (error) {
  console.error(error);
  results.push({ name: 'Safari session', ok: false, detail: String(error.message ?? error) });
} finally {
  if (session) await call('DELETE', `/session/${session}`).catch(() => {});
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  driver.kill();
  server.kill();
  process.exitCode = results.every((r) => r.ok) ? 0 : 1;
}
