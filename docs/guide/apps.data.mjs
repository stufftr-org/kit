import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const INDEX = fileURLToPath(new URL('../../packages/cdn/examples-index.html', import.meta.url));

/**
 * The examples as the examples site's index page lists them (its cards: title, text, folder), so
 * the docs and that page say the same
 */
export function examples() {
  const html = readFileSync(INDEX, 'utf8');
  const cards = html.matchAll(
    /<h2>(.*?)<\/h2>\s*<p>(.*?)<\/p>\s*<a class="button" href="\.\/([\w-]+)\/">/gs
  );
  return [...cards].map(([, title, text, dir]) => ({
    title,
    text: text
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
    url: `https://stufftr.org/kit/examples/${dir}/`,
    code: `https://github.com/stufftr-org/kit/tree/main/examples/${dir}`,
  }));
}

export default { load: examples };
