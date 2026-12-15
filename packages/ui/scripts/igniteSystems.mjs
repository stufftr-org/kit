// Writes src/web/ignite/systems.ts: what differs between Ignite UI's design systems besides the
// palette (type, elevation, spacing), read from the installed package's theme stylesheets. Run it
// after updating igniteui-webcomponents: `pnpm ignite`.
import { readFileSync, writeFileSync } from 'node:fs';

const SYSTEMS = ['material', 'fluent', 'bootstrap', 'indigo'];
const PALETTE = /^--ig-(primary|secondary|gray|surface|info|success|warn|error)-/;
// Ours instead (scope.ts, the theme), or for elements and headings we don't use
const SKIP =
  /^--(y|y-contrast|ig-(theme|theme-variant|wcag-.*|contrast-level|h[1-6]-.*|font-family|dir))$/;

const themeFile = (system) =>
  new URL(`../node_modules/igniteui-webcomponents/themes/light/${system}.css`, import.meta.url);

/** The custom properties a stylesheet declares on :root */
function rootVariables(css) {
  const variables = new Map();
  for (const [, body] of css.matchAll(/:root\s*\{([^{}]*)\}/g)) {
    for (const line of body.split(';')) {
      const at = line.indexOf(':');
      const name = line.slice(0, at).trim();
      if (at > 0 && !PALETTE.test(name) && !SKIP.test(name)) {
        variables.set(name, line.slice(at + 1).trim());
      }
    }
  }
  return variables;
}

const bySystem = new Map(
  SYSTEMS.map((s) => [s, rootVariables(readFileSync(themeFile(s), 'utf8'))])
);
const names = [...new Set([...bySystem.values()].flatMap((v) => [...v.keys()]))].sort();
const isCommon = (name) => new Set([...bySystem.values()].map((v) => v.get(name))).size === 1;
const lines = (variables, keep) =>
  names
    .filter((name) => variables.has(name) && keep(name))
    .map((name) => `  ${name}: ${variables.get(name)};`)
    .join('\n');

const rules = [
  `.ignite {\n${lines(bySystem.get('material'), isCommon)}\n}`,
  ...SYSTEMS.map((s) => `.ignite.${s} {\n${lines(bySystem.get(s), (name) => !isCommon(name))}\n}`),
];

writeFileSync(
  new URL('../src/web/ignite/systems.ts', import.meta.url),
  `/**
 * Ignite UI's design systems besides the palette: type, elevation, spacing. Generated from
 * igniteui-webcomponents' themes by scripts/igniteSystems.mjs, do not edit
 */

import { css } from 'lit';

export const systemStyles = css\`
${rules.join('\n')}
\`;
`
);
