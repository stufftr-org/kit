// Packs every publishable package as npm would get it and checks the packed files (#770): run
// `pnpm build` first, then `pnpm check:packages [folder for the packed files]`. Publishes nothing.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, matchesGlob, resolve } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const out = resolve(process.argv[2] ?? mkdtempSync(join(tmpdir(), 'stufftr-packed-')));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

// What attw reports and we leave for now: stufftr is ESM only, and relative imports in the built
// files have no extension, which bundlers resolve and plain Node doesn't (open question in #770)
const ATTW = ['--profile', 'esm-only', '--ignore-rules', 'internal-resolution-error'];
// Entries that aren't modules with types: stylesheets and a webpack loader
const UNTYPED = { ui: ['tokens.css', 'ui.css'], local: ['build/loader'] };

const targetsOf = (exports) =>
  typeof exports === 'string' ? [exports] : Object.values(exports ?? {}).flatMap(targetsOf);

const RELATIVE_IMPORT = /(?:from\s*|import\s*\(?\s*|new URL\()['"](\.[^'"]+)['"]/g;
const ENDINGS = ['', '.js', '.d.ts', '/index.js', '/index.d.ts'];

/** Files it names (exports, relative imports) and lacks, and files that shouldn't be in it */
const contentProblems = (folder, manifest) => {
  const files = readdirSync(folder, { recursive: true });
  const missing = targetsOf(manifest.exports)
    .filter((target) => !target.includes('*') && !existsSync(join(folder, target)))
    .map((target) => `exports ${target}, which isn't in the package`);
  const unwanted = files
    .filter((file) => /\.test\.|\.testHelpers\.|^src\b/.test(file))
    .map((file) => `contains ${file}`);
  const broken = files
    .filter((file) => /\.([cm]?js|d\.ts)$/.test(file))
    .flatMap((file) =>
      [...readFileSync(join(folder, file), 'utf8').matchAll(RELATIVE_IMPORT)]
        .map(([, path]) => path)
        .filter((path) => {
          const target = join(folder, dirname(file), path);
          return !ENDINGS.some((ending) => existsSync(target + ending));
        })
        .map((path) => `${file} imports ${path}, which isn't in the package`)
    );
  const workspace = JSON.stringify(manifest.dependencies ?? {}).includes('workspace:')
    ? ['has a workspace: dependency']
    : [];
  return [...missing, ...unwanted, ...broken, ...workspace];
};

// Top-level statements start at the line's beginning in tsc's output, but so does the text of
// embed's snippets, which register a service worker
const HAS_EFFECT =
  /\bcustomElement\(|customElements\.define\(|^(import ['"]|register(?!ServiceWorker)\w+\(|defineComponents\()/m;

/** Files that register something but aren't in `sideEffects`: a bundler would drop them */
const sideEffectProblems = (folder, { sideEffects }) =>
  sideEffects === undefined || sideEffects === true
    ? []
    : readdirSync(folder, { recursive: true })
        .filter((file) => file.endsWith('.js'))
        .filter((file) => HAS_EFFECT.test(readFileSync(join(folder, file), 'utf8')))
        .filter((file) => !(sideEffects || []).some((glob) => matchesGlob(file, join(glob))))
        .map((file) => `${file} registers something but isn't in sideEffects`);

/** A tool's output if it fails */
const toolProblems = (tool, args) =>
  run('pnpm', ['exec', tool, ...args], { cwd: root }).then(
    () => [],
    (error) => [`${tool}:\n${error.stdout || error.stderr || error.message}`]
  );

async function check(name) {
  const { stdout } = await run('pnpm', ['pack', '--pack-destination', out], {
    cwd: join(root, 'packages', name),
  });
  const tarball = join(out, stdout.trim().split('\n').pop().split('/').pop());
  const folder = join(out, 'unpacked', name);
  mkdirSync(folder, { recursive: true });
  await run('tar', ['xzf', tarball, '-C', folder, '--strip-components=1']);
  const manifest = readJson(join(folder, 'package.json'));
  const untyped = UNTYPED[name] ? ['--exclude-entrypoints', ...UNTYPED[name]] : [];
  return [
    ...contentProblems(folder, manifest),
    ...sideEffectProblems(folder, manifest),
    ...(await toolProblems('publint', ['--strict', tarball])),
    ...(await toolProblems('attw', [tarball, ...ATTW, '--format', 'ascii', ...untyped])),
  ];
}

if (existsSync(out) && readdirSync(out).length > 0) {
  console.error(`${out} isn't empty`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const names = readdirSync(join(root, 'packages')).filter(
  (name) => !readJson(join(root, 'packages', name, 'package.json')).private
);
const queue = [...names];
const failed = [];
const worker = async () => {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const problems = await check(name);
    if (problems.length > 0) failed.push(name);
    console.log(problems.length > 0 ? `✗ ${name}` : `✓ ${name}`);
    for (const problem of problems) console.log(`    ${problem}`);
  }
};
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));
console.log(`${names.length} packages packed in ${out}, ${failed.length} with problems`);
process.exit(failed.length > 0 ? 1 : 0);
