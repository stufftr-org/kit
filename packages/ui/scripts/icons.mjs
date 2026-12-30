/**
 * Writes src/icons.ts from Material Symbols (Outlined, weight 400; Apache 2.0): `pnpm icons`.
 * To add an icon, add its name here (ours: Material Symbols' name, see fonts.google.com/icons).
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const ICONS = {
  add: 'add',
  send: 'send',
  close: 'close',
  bold: 'format_bold',
  italic: 'format_italic',
  strike: 'format_strikethrough',
  code: 'code',
  heading: 'title',
  quote: 'format_quote',
  list: 'format_list_bulleted',
  numbered: 'format_list_numbered',
  link: 'link',
  rule: 'horizontal_rule',
  image: 'image',
  file: 'description',
  upload: 'upload',
  camera: 'photo_camera',
  more: 'more_horiz',
  format: 'text_format',
  location: 'location_on',
  locate: 'my_location',
  layers: 'layers',
  date: 'calendar_today',
  star: 'star',
  place: 'storefront',
  tag: 'tag',
  payment: 'payments',
  map: 'map',
  openInNew: 'open_in_new',
  up: 'arrow_upward',
  down: 'arrow_downward',
  back: 'arrow_back',
  folded: 'chevron_right',
  unfolded: 'keyboard_arrow_down',
  lock: 'lock',
  shield: 'shield_lock',
  zoomIn: 'zoom_in',
  zoomOut: 'zoom_out',
  fullScreen: 'fullscreen',
};

const STYLE = 'outlined';
const require = createRequire(import.meta.url);
const dir = require.resolve('@material-symbols/svg-400/package.json').replace(/package\.json$/, '');

const pathOf = (symbol) => {
  const svg = readFileSync(`${dir}${STYLE}/${symbol}.svg`, 'utf8');
  const paths = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  if (paths.length === 0) throw new Error(`No path in ${symbol}.svg`);
  return paths.join('');
};

const lines = Object.entries(ICONS).map(([name, symbol]) => `  ${name}: '${pathOf(symbol)}',`);
writeFileSync(
  new URL('../src/icons.ts', import.meta.url),
  `/**
 * @stufftr/ui - Icons as data: SVG paths of Material Symbols (Outlined, weight 400; Apache 2.0) on
 * their 960×960 grid, drawn in \`currentColor\`. \`iconSvg\` makes the markup for any UI; \`/web\`
 * has \`icon()\` for Lit. Written by \`pnpm icons\` (scripts/icons.mjs): add icons there.
 */

export const strIcons = {
${lines.join('\n')}
} as const;

export type StrIconName = keyof typeof strIcons;

/** The icons' viewBox (Material Symbols' grid) */
export const NP_ICON_VIEW_BOX = '0 -960 960 960';

/** An icon's SVG markup: decorative (\`aria-hidden\`); the button around it carries the name */
export const iconSvg = (name: StrIconName): string =>
  \`<svg class="str-icon" viewBox="\${NP_ICON_VIEW_BOX}" aria-hidden="true" focusable="false"><path d="\${strIcons[name]}"/></svg>\`;
`
);
