/**
 * `buildEmbed`: a component with its attributes as a snippet for any site, and `buildPage`: the
 * same as a one-page site to deploy. Both are made only from what's passed in (no time, no user),
 * so two people sharing the same thing the same way make the same files.
 */

import { fail, type Result } from '@stufftr/core/helpers/result';
import { isWebUrl } from '@stufftr/core/helpers/url';
import { buildWebManifest } from '@stufftr/pwa';
import { embedComponent } from './components';

/** Where the snippets load stufftr from: always its newest build */
export const DEFAULT_CDN = 'https://stufftr-org.github.io/kit';
const SIGN_IN_WIDGET = 'https://signer.shardsigner.com/nostr-bridge.js';

export interface EmbedOptions {
  /** One of EMBED_COMPONENTS, by id */
  component: string;
  /** The element's attributes; `''` for a yes/no attribute that's on */
  attributes: Readonly<Record<string, string>>;
  /** Let visitors sign in, to comment or post */
  signIn?: boolean;
  /** Keep what visitors read on their device, for offline */
  offline?: boolean;
  /** Let visitors sync drafts between their devices (they turn it on) */
  sync?: boolean;
  cdn?: string;
}

export interface PageOptions {
  title: string;
  description?: string;
  /** The link preview's picture */
  image?: string;
  /** Write the link preview's tags (Open Graph); default true */
  preview?: boolean;
  /** A link back to where it came from */
  source?: { label: string; url: string };
  /** Send visitors on to a full app; the link keeps its preview */
  openIn?: string;
  /** Can be installed on a phone */
  installable?: boolean;
}

/** A file of the page, for `deploySite` of `@stufftr/nsite` */
export interface PageFile {
  path: string;
  content: string;
  type: string;
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
};
const escapeHtml = (text: string): string => text.replace(/[&<>"]/g, (c) => ESCAPES[c] as string);

/** An attribute's value in quotes: single ones around JSON, so a snippet stays readable */
const quoted = (value: string): string =>
  value.includes('"')
    ? `'${value.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;')}'`
    : `"${escapeHtml(value)}"`;

/** Text as a JavaScript string that can't end the script it's in */
const js = (text: string): string => JSON.stringify(text).replace(/</g, '\\u003c');

const isAddress = (url: string): boolean => isWebUrl(url) && !/\s/.test(url);

/** An attribute's name; event handlers (`onclick`) would run code, so they aren't ones */
const isAttribute = (name: string): boolean =>
  /^[a-z][a-z0-9-]*$/i.test(name) && !/^on/i.test(name);

/**
 * The signer permission groups a snippet's visitors would be asked for (nostr-shard-signer's
 * `data-permissions`), so the signer asks them together with its first question: posting
 * (comments, reactions, RSVPs), uploads, and per component lists (a composer's app data, bookmark
 * lists) or chats; sync when it's on.
 */
export function embedPermissions(options: EmbedOptions): string[] {
  const component = embedComponent(options.component);
  if (!options.signIn || !component) return [];
  const own: Partial<Record<string, string[]>> = {
    composer: ['lists'],
    list: ['lists'],
    chat: ['chats', 'marmot'],
  };
  return [
    ...(component.id === 'chat' ? [] : ['posting']),
    'uploads',
    ...(own[component.id] ?? []),
    ...(options.sync ? ['sync'] : []),
  ];
}

const signInScript = (options: EmbedOptions): string =>
  `<script src="${SIGN_IN_WIDGET}" data-layout="floating" data-permissions="${embedPermissions(options).join(',')}"></script>`;

const startScript = (o: EmbedOptions, cdn: string): string => {
  const base = [o.offline && 'startOfflineCache', o.signIn && 'setKnownPublicKey'].filter(Boolean);
  const lines = [
    base.length > 0 && `import { ${base.join(', ')} } from ${js(`${cdn}/split/base.js`)};`,
    o.sync && `import { startEvolustrSync } from ${js(`${cdn}/split/sync.js`)};`,
    o.signIn &&
      'window.NostrBridge?.onAuthChange((state) => setKnownPublicKey(state.pubkey ?? undefined));',
    o.offline && 'startOfflineCache();',
    o.sync && "startEvolustrSync({ gateways: ['nsite.lol'] });",
  ].filter(Boolean);
  return lines.length > 0 ? `<script type="module">\n${lines.join('\n')}\n</script>` : '';
};

/** The component as HTML for any site: its tag and the scripts it needs */
export function buildEmbed(options: EmbedOptions): Result<string> {
  const component = embedComponent(options.component);
  if (!component) return fail(`Unknown component: ${options.component}`);
  const cdn = options.cdn ?? DEFAULT_CDN;
  // Written into script src and an import: a web address only, as `buildPage` checks its URLs
  if (!isAddress(cdn)) return fail(`Not a web address: ${cdn}`);
  const entries = Object.entries(options.attributes).sort(([a], [b]) => (a < b ? -1 : 1));
  const wrong = entries.find(([name]) => !isAttribute(name));
  if (wrong) return fail(`Not an attribute: ${wrong[0]}`);
  const attributes = entries
    .map(([name, value]) => (value === '' ? ` ${name}` : ` ${name}=${quoted(value)}`))
    .join('');
  const modules = ['base', ...(component.module ? [component.module] : [])];
  return {
    success: true,
    data: [
      `<${component.tagName}${attributes}></${component.tagName}>`,
      options.signIn ? signInScript(options) : '',
      ...modules.map(
        (m) => `<script type="module" src="${escapeHtml(cdn)}/split/${m}.js"></script>`
      ),
      startScript(options, cdn),
    ]
      .filter(Boolean)
      .join('\n'),
  };
}

const previewTags = (page: PageOptions): string[] => [
  `<meta property="og:title" content="${escapeHtml(page.title)}">`,
  '<meta property="og:type" content="website">',
  ...(page.description
    ? [`<meta property="og:description" content="${escapeHtml(page.description)}">`]
    : []),
  ...(page.image
    ? [
        `<meta property="og:image" content="${escapeHtml(page.image)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
      ]
    : []),
];

const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#4f46e5"/><path d="M144 160h224v40H144zm0 76h224v40H144zm0 76h144v40H144z" fill="#fff"/></svg>';

const installFiles = (page: PageOptions, cdn: string): PageFile[] => [
  {
    path: '/manifest.webmanifest',
    type: 'application/manifest+json',
    content: JSON.stringify(
      buildWebManifest({
        name: page.title,
        description: page.description,
        icons: [{ src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' }],
      })
    ),
  },
  { path: '/icon.svg', type: 'image/svg+xml', content: ICON },
  {
    path: '/sw.js',
    type: 'text/javascript',
    content: `importScripts(${js(`${cdn}/pwa-sw.js`)});
StufftrPwa.startServiceWorker({
  app: 'embed',
  plan: StufftrPwa.precachePlan(['icon.svg'], 'v1', 'embed'),
  shareTarget: false,
  sites: [${js(`${cdn}/`)}],
});
`,
  },
];

/** The component as a one-page site: its files, to deploy */
export function buildPage(options: EmbedOptions, page: PageOptions): Result<PageFile[]> {
  const cdn = options.cdn ?? DEFAULT_CDN;
  const embed = buildEmbed(options);
  if (!embed.success) return embed;
  const urls = [page.image, page.source?.url, page.openIn].filter((url) => url !== undefined);
  const wrong = urls.find((url) => !isAddress(url));
  if (wrong !== undefined) return fail(`Not a web address: ${wrong}`);
  const { source, openIn, installable } = page;
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(page.title)}</title>
${[
  ...(page.description
    ? [`<meta name="description" content="${escapeHtml(page.description)}">`]
    : []),
  ...(page.preview === false ? [] : previewTags(page)),
  ...(installable ? ['<link rel="manifest" href="/manifest.webmanifest">'] : []),
  ...(openIn ? [`<script>location.replace(${js(openIn)});</script>`] : []),
].join('\n')}
<link rel="stylesheet" href="${escapeHtml(cdn)}/ui.css">
<script>document.documentElement.classList.toggle('dark', matchMedia('(prefers-color-scheme: dark)').matches);</script>
<style>body{max-width:44rem;margin:0 auto;padding:1rem;font-family:var(--str-font-family);background:var(--str-color-surface);color:var(--str-color-on-surface)}a{color:var(--str-color-primary)}</style>
</head>
<body>
${embed.data}
${[
  ...(openIn ? [`<p><a href="${escapeHtml(openIn)}">Open</a></p>`] : []),
  ...(source ? [`<p><a href="${escapeHtml(source.url)}">${escapeHtml(source.label)}</a></p>`] : []),
  ...(installable
    ? [
        `<str-post-install></str-post-install>
<script type="module">
import { registerServiceWorker } from ${js(`${cdn}/split/pwa.js`)};
registerServiceWorker('/sw.js');
</script>`,
      ]
    : []),
].join('\n')}
</body>
</html>
`;
  return {
    success: true,
    data: [
      { path: '/index.html', type: 'text/html', content: html },
      ...(installable ? installFiles(page, cdn) : []),
    ],
  };
}
