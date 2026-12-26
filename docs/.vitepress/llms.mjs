/**
 * llms.txt and llms-full.txt (#228, https://llmstxt.org), and each page as Markdown with the skill
 * that links them (#773): the docs for AI agents and tools, made from the same sources as the pages
 * (the guide, the components' contracts) when the site is built, so they can't go out of date
 */

import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { strPart } from '@stufftr/ui';
import { examples as appList } from '../guide/apps.data.mjs';
import { CDN, componentGroups, contractOf, loadSchema } from './componentData.mjs';
import { componentPage } from './componentPage.mjs';
import { GUIDE, REFERENCE_PAGES, USAGE, USERS } from './guidePages.mjs';
import { expandManifestExcerpts } from './manifestExcerpts.mjs';
import { packagesMarkdown } from './packages.mjs';
import { withRepoLinks } from './repoLinks.mjs';

/** Where the published docs are; the files link pages there */
const DOCS_URL = `${CDN}/docs/`;
const GITHUB = 'https://github.com/stufftr-org/kit/blob/main/';
const ROOT = new URL('../../', import.meta.url);

const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');

/** Docs in the repository's Markdown files that the site has no page of */
const REFERENCE = [
  {
    title: 'CDN bundle',
    path: 'packages/cdn/README.md',
    about: 'the script file and its parts, every export',
  },
];

const intro = [
  '# stufftr',
  '',
  '> An open toolkit for apps on Nostr: Web Components (and React) for posts, feeds, wikis, calendars, maps and chats, driven by manifests (JSON that describes a post type or a page). Any page can use them with one script tag.',
  '',
  `Load every component with \`<script type="module" src="${CDN}/stufftr.js"></script>\`, then place \`<str-post mode="compose">\` (a post form) and \`<str-post-feed>\` (a feed).`,
  `The whole manifest format is one JSON Schema, made from the code on every build: ${CDN}/manifest.schema.json; check a manifest you write against it.`,
  'Components sign with any signer that installs `window.nostr` (a NIP-07 extension, a NIP-46 bunker, a sign-in widget).',
  'Each page linked here is also plain Markdown: add `.md` to its address.',
  'A manifest is drawn by setting it on an element: `<str-post mode="compose">` for a post type (its body\'s root is a `StrPost`), `<str-dashboard>` for a page; `element.manifest = { … }`.',
];

/** llms.txt: what the kit is, and links to every page and reference */
export function llmsIndex(schema = loadSchema()) {
  const lines = [...intro, '', '## Guide', ''];
  for (const page of GUIDE) lines.push(`- [${page.title}](${DOCS_URL}${page.path})`);
  lines.push('', '### Usage guide', '');
  for (const page of USAGE) lines.push(`- [${page.title}](${DOCS_URL}${page.path})`);
  lines.push('', '## For users', '');
  for (const page of USERS) lines.push(`- [${page.title}](${DOCS_URL}${page.path})`);
  lines.push('', '## Components', '');
  lines.push(
    'Each page has a live example, its code as HTML and as a manifest, and the props, slots and events.',
    ''
  );
  for (const [group, types] of componentGroups(schema)) {
    lines.push(`### ${group}`, '');
    for (const type of types) {
      lines.push(
        `- [${type}](${DOCS_URL}components/${type}): ${contractOf(schema, type).description}`
      );
    }
    lines.push('');
  }
  lines.push(
    '## Skill for agents',
    '',
    `- [build-with-stufftr](${DOCS_URL}${SKILL}): what to choose, load, write and check, as a skill (\`SKILL.md\`)`,
    ''
  );
  lines.push('## Reference', '');
  lines.push(
    `- [Manifest JSON Schema](${CDN}/manifest.schema.json): every component, field and option`
  );
  for (const page of REFERENCE_PAGES) lines.push(`- [${page.title}](${DOCS_URL}${page.path})`);
  for (const doc of REFERENCE) lines.push(`- [${doc.title}](${GITHUB}${doc.path}): ${doc.about}`);
  lines.push('', '## Optional', '');
  lines.push(`- [llms-full.txt](${DOCS_URL}llms-full.txt): all of the above as one text`);
  return `${lines.join('\n')}\n`;
}

/** A region of a file (`<!-- #region name -->` … `<!-- #endregion name -->`), as VitePress includes it */
const region = (path, name) => {
  const text = read(path);
  if (!name) return text;
  const start = text.indexOf(`<!-- #region ${name} -->`);
  const end = text.indexOf(`<!-- #endregion ${name} -->`);
  if (start < 0 || end < 0) throw new Error(`No region ${name} in ${path}`);
  return text.slice(text.indexOf('\n', start) + 1, end);
};

/**
 * A page's includes (`<!--@include: ../../X.md#name-->`), inlined: paths from the page's folder
 * (`dir`, from the repository's root), a region or the whole file
 */
const included = (markdown, dir = 'docs/guide') =>
  markdown.replace(/^<!--@include: ([^#\s]+)(?:#([\w-]+))?-->$/gm, (_, path, name) =>
    withRepoLinks(region(posix.join(dir, path), name)).trim()
  );

/** A page's Markdown as plain Markdown: includes inlined, the site's own tags left out */
const plain = (markdown, dir) =>
  included(expandManifestExcerpts(markdown), dir)
    .replace(/^<div v-pre>\n\n|^\n?<\/div>\n?$/gm, '')
    .replace(/^<<< @\/\.\.\/(\S+)$/gm, (_, path) => {
      const lang = path.split('.').pop();
      return `\`\`\`${lang}\n${read(path).trimEnd()}\n\`\`\``;
    })
    .replace(/^<LiveExample[^>]*\/>\n\n/gm, '')
    .replace("Try it in another theme with the example's **Theme** menu. ", '')
    .replace(
      /^<ExampleStyling[^>]*\/>$/gm,
      `Its element and parts are listed on its page, read from the live example; the shared part names: ${Object.values(strPart).join(', ')}.`
    )
    .replace(/^::: tip Test mode\n[\s\S]*?\n:::\n\n/gm, '')
    .replace(/^::: info\n([\s\S]*?)\n:::\n/gm, '$1\n')
    .replace(/^::: code-group\n\n|^:::\n/gm, '')
    // The example once, as its manifest: the HTML around it is the same for every component
    .replace(/^```html \[HTML\]\n[\s\S]*?\n```\n\n/gm, '')
    .replace(/^```json \[Manifest\]$/gm, '```json')
    .replace(/^<p class="component-group">(.*)<\/p>$/gm, 'Group: $1')
    .replace(/\]\(\/(?!\/)/g, `](${DOCS_URL}`)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#123;/g, '{')
    .replace(/&amp;/g, '&');

/**
 * One level down: a page's `#` becomes `##`, so the pages sit under the file's sections; lines in
 * fenced code (a shell's `# comment`) stay as they are
 */
const nested = (markdown) => {
  let fence = '';
  return markdown
    .split('\n')
    .map((line) => {
      const opening = line.match(/^\s*(`{3,}|~{3,})/)?.[1];
      if (opening && !fence) fence = opening;
      else if (opening && line.trim() === fence) fence = '';
      else if (!fence && /^#+ /.test(line)) return `#${line}`;
      return line;
    })
    .join('\n');
};

/** The text of a page the build makes from the repository (packages, decisions), as Markdown */
const generatedPage = (path) => {
  if (path === 'reference/packages') {
    const intro = read('docs/reference/packages.md').split('<script setup>')[0].trim();
    return `${intro}\n\n${packagesMarkdown()}`;
  }
  return read('adr/README.md')
    .replace(/^# Architecture decision records/, '# Decisions')
    .replace(/\]\((\d{4}-[^)]+)\.md\)/g, `](${DOCS_URL}reference/decisions/$1)`);
};

/** A page's text as plain Markdown */
const pageText = ({ path }) => {
  if (path === 'reference/packages' || path === 'reference/decisions/') {
    return plain(generatedPage(path));
  }
  let text = read(`docs/${path}.md`);
  if (path === 'guide/apps') {
    const list = appList().map(
      (app) => `- [${app.title}](${app.url}) ([code](${app.code})): ${app.text}`
    );
    text = text.replace(/<script setup>[\s\S]*<\/table>/, list.join('\n'));
  }
  return plain(text, posix.dirname(`docs/${path}`));
};

const PAGES = [...GUIDE, ...USAGE, ...USERS, ...REFERENCE_PAGES];

const componentText = (schema, type) => plain(componentPage(schema, type).content);

/** llms-full.txt: the guide, for users, every component's page and the reference as one text */
export function llmsFull(schema = loadSchema()) {
  const parts = [intro.join('\n')];
  for (const page of [...GUIDE, ...USAGE, ...USERS]) parts.push(nested(pageText(page)));
  parts.push('# Components');
  for (const [, types] of componentGroups(schema)) {
    for (const type of types) parts.push(nested(componentText(schema, type)));
  }
  for (const page of REFERENCE_PAGES) parts.push(nested(pageText(page)));
  for (const doc of REFERENCE) {
    parts.push(`# ${doc.title} (${GITHUB}${doc.path})\n\n${nested(read(doc.path))}`);
  }
  return `${parts.map((part) => part.trim()).join('\n\n')}\n`;
}

/** Where the docs publish the skill for people's own AI agents (#773) */
const SKILL_DIR = 'skills/build-with-stufftr/';
const SKILL = `${SKILL_DIR}SKILL.md`;

/** One line per prop: `- name* (type): what it is`, `*` when a value can't be left out */
const propLine = (prop) => {
  const preset = prop.default === undefined ? '' : `, default ${JSON.stringify(prop.default)}`;
  return `- ${prop.name}${prop.required ? '*' : ''} (${prop.type}${preset}): ${prop.description}`;
};

/** A component in a few lines, for `agentReference` */
const componentSummary = (schema, type) => {
  const { description, props, slots, events } = contractOf(schema, type);
  return [
    `### ${type}`,
    '',
    description,
    '',
    ...props.map(propLine),
    ...(slots.length > 0 ? [`- Slots: ${slots.join(', ')}`] : []),
    ...(events.length > 0 ? [`- Events (\`on\`): ${events.join(', ')}`] : []),
  ].join('\n');
};

/**
 * What an agent needs to work with the kit without reaching the docs, as one file to put beside a
 * page (#919): the skill, the guides to manifests, fields and styling, the skill's example
 * manifests, and every component's props, slots and events
 */
function agentReference(schema = loadSchema()) {
  const guides = ['guide/post-types', 'guide/fields', 'guide/styling'];
  const parts = [
    '# stufftr in one file\n\nFor an AI agent that works on a page using `stufftr.js` and may not reach https://stufftr.org/kit/docs/. Made from the docs and the code by the docs build.',
    nested(read(SKILL).replace(/^---\n[\s\S]*?\n---\n/, '')),
    ...guides.map((path) => nested(pageText({ path }))),
    '## Example manifests',
    ...['page', 'review'].map(
      (name) => `### ${name}.json\n\n\`\`\`json\n${read(`${SKILL_DIR}examples/${name}.json`)}\`\`\``
    ),
    '## Every component\n\nThe `type` of an element, its `props` (`*`: required), slots and events. Most props can be bound to state.',
  ];
  for (const [, types] of componentGroups(schema)) {
    parts.push(...types.map((type) => componentSummary(schema, type)));
  }
  return `${parts.map((part) => part.trim()).join('\n\n')}\n`;
}

/**
 * Every page as plain Markdown at its own address with `.md`, and the skill that links to them:
 * [path, text] pairs. Fails when the skill links to a docs page that isn't there.
 */
export function markdownFiles(schema = loadSchema()) {
  const files = new Map(
    PAGES.map((page) => [`${page.path.replace(/\/$/, '/index')}.md`, `${pageText(page).trim()}\n`])
  );
  for (const [, types] of componentGroups(schema)) {
    for (const type of types) {
      files.set(`components/${type}.md`, `${componentText(schema, type).trim()}\n`);
    }
  }
  const skill = read(SKILL);
  const examples = readdirSync(new URL(`${SKILL_DIR}examples/`, ROOT)).map(
    (name) => `${SKILL_DIR}examples/${name}`
  );
  for (const path of examples) files.set(path, read(path));
  files.set(`${SKILL_DIR}reference.md`, agentReference(schema));
  const linked = [
    ...skill.matchAll(/https:\/\/stufftr\.org\/kit\/docs\/([^)\s#`<]+\.(?:md|json|html))/g),
  ];
  const missing = linked.map(([, path]) => path).filter((path) => !files.has(path));
  if (missing.length > 0) throw new Error(`${SKILL} links to no page: ${missing.join(', ')}`);
  return [...files, [SKILL, skill]];
}
