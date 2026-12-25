/**
 * llms.txt and llms-full.txt (#228, https://llmstxt.org): the docs for AI agents and tools, made
 * from the same sources as the pages (the guide, the components' contracts) when the site is
 * built, so they can't go out of date
 */

import { readFileSync } from 'node:fs';
import { strPart } from '@stufftr/ui';
import { examples } from '../guide/examples.data.mjs';
import { CDN, componentGroups, contractOf, loadSchema } from './componentData.mjs';
import { componentPage } from './componentPage.mjs';
import { SECTIONS } from './docPages.mjs';
import { expandManifestExcerpts } from './manifestExcerpts.mjs';
import { packagesMarkdown } from './packages.mjs';

/** Where the published docs are; the files link pages there */
export const DOCS_URL = `${CDN}/docs/`;
const GITHUB = 'https://github.com/stufftr-org/kit/blob/main/';
const ROOT = new URL('../../', import.meta.url);

const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');

/** Docs that live in the repository, not in the site: package READMEs */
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
  'A manifest is drawn by setting it on an element: `<str-post mode="compose">` for a post type (its body\'s root is a `StrPost`), `<str-dashboard>` for a page; `element.manifest = { … }`.',
];

/** llms.txt: what the kit is, and links to every page and reference */
export function llmsIndex(schema = loadSchema()) {
  const lines = [...intro];
  for (const section of SECTIONS) {
    lines.push('', `## ${section.title}`, '');
    for (const page of section.pages) {
      lines.push(`- [${page.title}](${DOCS_URL}${page.path}): ${page.about}`);
    }
  }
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
  lines.push('## Reference', '');
  lines.push(
    `- [Manifest JSON Schema](${CDN}/manifest.schema.json): every component, field and option`
  );
  for (const doc of REFERENCE) lines.push(`- [${doc.title}](${GITHUB}${doc.path}): ${doc.about}`);
  lines.push('', '## Optional', '');
  lines.push(`- [llms-full.txt](${DOCS_URL}llms-full.txt): all of the above as one text`);
  return `${lines.join('\n')}\n`;
}

/** A region of a file (`<!-- #region name -->` … `<!-- #endregion name -->`), as VitePress includes it */
const region = (path, name) => {
  const text = read(path);
  const start = text.indexOf(`<!-- #region ${name} -->`);
  const end = text.indexOf(`<!-- #endregion ${name} -->`);
  if (start < 0 || end < start) throw new Error(`No region ${name} in ${path}`);
  return text.slice(text.indexOf('\n', start) + 1, end).trim();
};

/** A page's `<!--@include: path#region-->` lines with the text they include; `dir` is the page's folder in the repo */
const withIncludes = (markdown, dir) =>
  expandManifestExcerpts(markdown).replace(
    /^<!--@include: (\S+?)(?:#(\S+))?-->$/gm,
    (_, path, name) => {
      const file = new URL(path, new URL(`${dir}/`, ROOT)).pathname.slice(ROOT.pathname.length);
      return name ? region(file, name) : read(file).trim();
    }
  );

/** A page's Markdown as plain Markdown: includes inlined, the site's own tags left out */
const plain = (markdown) =>
  markdown
    .replace(/^<<< @\/\.\.\/(\S+)$/gm, (_, path) => {
      const lang = path.split('.').pop();
      return `\`\`\`${lang}\n${read(path).trimEnd()}\n\`\`\``;
    })
    .replace(/^<LiveExample[^>]*\/>\n\n/gm, '')
    .replace(/^<AppMenuExample[^>]*\/>\n\n/gm, '')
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
    // Links to pages: absolute, without the `.md` the build checks
    .replace(/\]\(\/(?!\/)([^)#]*?)\.md(?=[)#])/g, '](/$1')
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

/** The text of a page the build makes (`generated` in docPages.mjs), as Markdown */
const generatedPage = (page) => {
  if (page.path === 'reference/packages') {
    const intro = read('docs/reference/packages.md').split('<script setup>')[0].trim();
    return `${intro}\n\n${packagesMarkdown()}`;
  }
  // The decisions: their index, linking each one's page
  return read('adr/README.md')
    .replace(/^# Architecture decision records/, '# Decisions')
    .replace(/\]\((\d{4}-[^)]+)\.md\)/g, `](${DOCS_URL}reference/decisions/$1)`);
};

const pageText = (page) => {
  if (page.generated) return nested(plain(generatedPage(page)));
  if (page.path === 'guide/examples') {
    const text = read('docs/guide/examples.md').replace(
      /<script setup>[\s\S]*<\/table>/,
      examples()
        .map(
          (example) =>
            `- [${example.title}](${example.url}) ([code](${example.code})): ${example.text}`
        )
        .join('\n')
    );
    return nested(plain(text));
  }
  const path = `docs/${page.path}.md`;
  return nested(plain(withIncludes(read(path), path.slice(0, path.lastIndexOf('/')))));
};

/** llms-full.txt: every page of the guide, for users and the reference, every component's page, and the CDN's README */
export function llmsFull(schema = loadSchema()) {
  const parts = [intro.join('\n')];
  const pages = (dirs) =>
    SECTIONS.filter((section) => dirs.includes(section.dir)).flatMap((section) => section.pages);
  for (const page of pages(['guide', 'users'])) parts.push(pageText(page));
  parts.push('# Components');
  for (const [, types] of componentGroups(schema)) {
    for (const type of types) parts.push(nested(plain(componentPage(schema, type).content)));
  }
  for (const page of pages(['reference'])) parts.push(pageText(page));
  for (const doc of REFERENCE) {
    parts.push(`# ${doc.title} (${GITHUB}${doc.path})\n\n${nested(read(doc.path))}`);
  }
  return `${parts.map((part) => part.trim()).join('\n\n')}\n`;
}
