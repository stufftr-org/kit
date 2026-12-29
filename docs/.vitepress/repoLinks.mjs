/**
 * Links of the repository's Markdown files on the site. Pages include regions of them
 * (`<!--@include: ../../USAGE_GUIDE.md#core-->`), whose relative links (`packages/web/README.md`,
 * `./adr/0023-….md`) are relative to the repository's root, not to the page: each link to a file
 * or folder that is there goes to it on GitHub instead
 */

import { existsSync, statSync } from 'node:fs';
import { posix } from 'node:path';

const ROOT = new URL('../../', import.meta.url);
const GITHUB = 'https://github.com/stufftr-org/kit/';

/** The GitHub URL of a link relative to the repository's root, or undefined when it isn't one */
function repoLink(href) {
  if (!href || /^([a-z][a-z0-9+.-]*:|#|\/)/i.test(href)) return undefined;
  const [path, hash] = href.split('#');
  // A package's README links from its own folder (`../local/README.md`, `../../MANIFEST.md`)
  const file = path.startsWith('../')
    ? posix.join('packages/any', path)
    : path.replace(/^\.\//, '');
  if (!file || file.startsWith('../')) return undefined;
  const url = new URL(file, ROOT);
  if (!existsSync(url)) return undefined;
  const kind = statSync(url).isDirectory() ? 'tree' : 'blob';
  return `${GITHUB}${kind}/main/${file}${hash ? `#${hash}` : ''}`;
}

/** Tags the files' text uses as HTML; any other `<name>` in it is a placeholder (`Imported from <site>`) */
const HTML_TAGS = new Set(
  'a abbr b br code details div em i img kbd li ol p pre small span strong sub summary sup table tbody td th thead tr ul'.split(
    ' '
  )
);

/** A placeholder written like a tag, or undefined for HTML or a custom element (`<str-post>`) */
const placeholder = (token) => {
  const name = token.content.match(/^<\/?([a-z][\w-]*)/i)?.[1]?.toLowerCase();
  return name && !name.includes('-') && !HTML_TAGS.has(name) ? token.content : undefined;
};

/**
 * markdown-it: rewrites the links before VitePress checks and renders them, and shows placeholders
 * like `<site>` as text, where Vue would read them as an element never closed
 */
const rewrite = (token) => {
  if (token.type === 'html_inline' && placeholder(token)) token.type = 'text';
  if (token.type !== 'link_open') return;
  const github = repoLink(token.attrGet('href'));
  if (github) token.attrSet('href', github);
};

export function repoLinksPlugin(md) {
  md.core.ruler.push('stufftr_repo_links', (state) => {
    for (const token of state.tokens) for (const child of token.children ?? []) rewrite(child);
  });
}

/** The same for plain Markdown (llms-full.txt) */
export const withRepoLinks = (markdown) =>
  markdown.replace(/\]\(([^)\s]+)\)/g, (link, href) => {
    const github = repoLink(href);
    return github ? `](${github})` : link;
  });
