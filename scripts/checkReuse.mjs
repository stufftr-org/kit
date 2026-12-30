// "Reuse before you write" (AGENTS.md, rule 6): a pull request that adds an element, an option of
// one, or a public export says under "## Reuse" what was tried with what exists. This can't tell
// whether that is true; it makes sure the question was asked, and shows the answer to the reviewer.
// Run: PR_BODY="$(cat body.md)" node scripts/checkReuse.mjs [base ref]
import { execFileSync } from 'node:child_process';

const base = process.argv[2] ?? 'origin/main';
const diff = execFileSync(
  'git',
  [
    'diff',
    '--unified=0',
    '--no-renames',
    `${base}...HEAD`,
    '--',
    ':(glob)packages/*/src/**',
    ':(glob)packages/*/package.json',
  ],
  { encoding: 'utf8', maxBuffer: 1 << 28 }
);

/** What is new when an added line matches, by the kind of file */
const NEW = [
  { kind: 'element', file: /\/src\/.*\.ts$/, line: /@customElement\('([\w-]+)'\)/ },
  { kind: 'component', file: /\/src\/.*omponents?\.ts$/, line: /^\s+id: '(str-[\w-]+)'/ },
  {
    kind: 'option',
    file: /\/src\/.*\.ts$/,
    line: /@property\([^)]*\)+\s*(?:override\s+)?(\w+)[?!]?\s*[:=]/,
  },
  { kind: 'export', file: /\/package\.json$/, line: /^\s+"(\.\/[\w/-]+)": \{/ },
];

/** What each component has by rule: its texts, and its React entry (`everyElement.test.ts`) */
const isExpected = (name, at) => name === 'messages' || at.startsWith('packages/react/');

const found = { '+': new Map(), '-': new Map() };
let file = '';
for (const text of diff.split('\n')) {
  if (text.startsWith('+++ ') || text.startsWith('--- ')) {
    if (!text.endsWith('/dev/null')) file = text.slice(6);
    continue;
  }
  const side = found[text[0]];
  if (!side || /\.test\.ts$|\/fixtures\//.test(file)) continue;
  for (const { kind, file: files, line } of NEW) {
    const name = files.test(file) && line.exec(text.slice(1))?.[1];
    if (name && !isExpected(name, file)) side.set(`${kind} ${name}`, { kind, name, file });
  }
}
// Moved or changed, not new
const added = [...found['+']].filter(([key]) => !found['-'].has(key)).map(([, item]) => item);

const body = (process.env.PR_BODY ?? '').replace(/<!--[\s\S]*?-->/g, '').replaceAll('\r', '');
const section = /^## Reuse\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body)?.[1] ?? '';
/** A line that names it and says something about it */
const isAnswered = ({ name }) =>
  section
    .split('\n')
    .some((line) => line.includes(`\`${name}\``) && line.length > name.length + 30);

const open = added.filter((item) => !isAnswered(item));
if (open.length === 0) {
  console.log(added.length === 0 ? 'Nothing new to explain' : `${added.length} new, all explained`);
} else {
  console.log(`New in this pull request, and not explained in its description:

${open.map(({ kind, name, file: at }) => `- ${kind} \`${name}\` (${at})`).join('\n')}

Add a section "## Reuse" to the description, with a line for each (several may share one):

- \`${open[0].name}\`: tried with …, which can't … because …

Tried first: the existing components in a manifest, their options, the docs (AGENTS.md, "Reuse
before you write"). If what exists can do it, use that instead of adding this.`);
  process.exitCode = 1;
}
