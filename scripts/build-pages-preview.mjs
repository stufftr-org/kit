import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkReleases, RELEASES_DIR, releasedVersions } from '../packages/ui/scripts/releases.mjs';
import { escapeNulls } from './escapeNulls.mjs';

const root = process.cwd();
const deployDir = join(root, '.pages-local');
// The site's path on its host: '' for a site at the root (PR previews, `pnpm preview:pages`),
// '/kit' for GitHub Pages (stufftr.org/kit/). Only the Next.js apps need it;
// the other apps and pages use relative paths.
const basePath = (process.env.PAGES_BASE_PATH ?? '').replace(/\/$/, '');
// Where the docs are when they're a site of their own (the `docs` nsite, nsite.yml): then they
// aren't built here and the pages link them there; else they're at /docs/ (GitHub Pages)
const docsUrl = process.env.DOCS_URL;

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...options.env,
    },
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
};

const copyDir = (from, to) => {
  if (!existsSync(from)) {
    throw new Error(`Missing build output: ${from}`);
  }
  cpSync(from, to, { recursive: true });
};

console.log('Building workspace packages...');
run('pnpm', ['build']);

console.log('Building CDN bundle...');
run('pnpm', ['--filter', '@stufftr/cdn', 'build']);

// The docs (VitePress) read the bundle's manifest JSON Schema, so they come after it; their base
// is `${PAGES_BASE_PATH}/docs/`, and their live examples load the bundle from the folder above
if (!docsUrl) {
  console.log('Building the docs...');
  run('pnpm', ['--filter', '@stufftr/docs', 'build']);
}

console.log('Building example apps for static hosting...');
run('pnpm', ['--filter', '@stufftr/example', 'build']);
run('pnpm', ['--filter', 'react-demo', 'build']);
run('pnpm', ['--filter', 'gigs', 'build']);
run('pnpm', ['--filter', 'nextjs-demo', 'build'], {
  env: {
    NOSTR_POST_BASE_PATH: `${basePath}/examples/nextjs-demo`,
  },
});
run('pnpm', ['--filter', 'manifest-creator', 'build'], {
  env: {
    NOSTR_POST_BASE_PATH: `${basePath}/manifest-creator`,
  },
});

for (const dir of [
  'packages/cdn/dist',
  'examples/basic/dist',
  'examples/react-demo/dist',
  'examples/gigs/dist',
  'examples/nextjs-demo/out',
  'tools/manifest-creator/out',
])
  escapeNulls(join(root, dir));

console.log('Assembling local Pages artifact...');
rmSync(deployDir, { recursive: true, force: true });
mkdirSync(join(deployDir, 'examples'), { recursive: true });

copyDir(join(root, 'packages/cdn/dist'), deployDir);
const index = readFileSync(join(root, 'packages/cdn/index.html'), 'utf8');
writeFileSync(
  join(deployDir, 'index.html'),
  docsUrl ? index.replace('href="./docs/"', `href="${docsUrl}"`) : index
);
// The design system's stylesheets (str-button, str-input…; the tokens alone), the latest, for the
// plain HTML examples and other pages
cpSync(join(root, 'packages/ui/dist/ui.css'), join(deployDir, 'ui.css'));
cpSync(join(root, 'packages/ui/dist/tokens.css'), join(deployDir, 'tokens.css'));
// …and each release, pinned at /ui/<version>/ with its sums (packages/ui/scripts/releases.mjs)
const releaseProblems = checkReleases();
if (releaseProblems.length > 0) throw new Error(`ui releases: ${releaseProblems.join('; ')}`);
for (const version of releasedVersions()) {
  copyDir(join(RELEASES_DIR, version), join(deployDir, 'ui', version));
}
const examplesIndex = readFileSync(join(root, 'packages/cdn/examples-index.html'), 'utf8');
writeFileSync(
  join(deployDir, 'examples/index.html'),
  docsUrl ? examplesIndex.replace('href="../docs/"', `href="${docsUrl}"`) : examplesIndex
);
cpSync(join(root, 'examples/shared'), join(deployDir, 'examples/shared'), { recursive: true });
copyDir(join(root, 'examples/basic/dist'), join(deployDir, 'examples/basic'));
cpSync(join(root, 'examples/pwa-share'), join(deployDir, 'examples/pwa-share'), {
  recursive: true,
});
cpSync(join(root, 'examples/chat-pwa'), join(deployDir, 'examples/chat-pwa'), { recursive: true });
cpSync(join(root, 'examples/communities'), join(deployDir, 'examples/communities'), {
  recursive: true,
});
copyDir(join(root, 'examples/react-demo/dist'), join(deployDir, 'examples/react-demo'));
copyDir(join(root, 'examples/nextjs-demo/out'), join(deployDir, 'examples/nextjs-demo'));
cpSync(join(root, 'examples/wiki-demo'), join(deployDir, 'examples/wiki-demo'), {
  recursive: true,
});
cpSync(join(root, 'examples/map-demo'), join(deployDir, 'examples/map-demo'), { recursive: true });
// The post types it draws places' pages with: the manifest creator's examples
for (const name of ['venueEntityV1', 'venueReviewV1', 'venueMediaV1', 'calendarEventVenueV1']) {
  cpSync(
    join(root, `tools/manifest-creator/lib/manifests/${name}.json`),
    join(deployDir, `examples/map-demo/manifests/${name}.json`)
  );
}
cpSync(join(root, 'examples/dashboard-demo'), join(deployDir, 'examples/dashboard-demo'), {
  recursive: true,
});
cpSync(join(root, 'examples/support'), join(deployDir, 'examples/support'), { recursive: true });
copyDir(join(root, 'examples/gigs/dist'), join(deployDir, 'examples/gigs'));
copyDir(join(root, 'tools/manifest-creator/out'), join(deployDir, 'manifest-creator'));
if (!docsUrl) copyDir(join(root, 'docs/.vitepress/dist'), join(deployDir, 'docs'));

console.log('Done. Local artifact at .pages-local');
console.log('Preview with: npx serve .pages-local');
