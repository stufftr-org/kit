// The bar at the top of the examples' pages: back to all examples, the source, and the theme (one
// choice for all of them). Plain pages, the Vite and the Next.js example use it, so `ui` is
// @stufftr/ui's part of it from wherever the page has it: the CDN's split/base.js or the package.
const KEY = 'stufftr-examples:scheme';
const SOURCE = 'https://github.com/stufftr-org/kit/tree/main/examples';
const THEMES = [
  { value: 'system', label: 'Auto' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const storedScheme = () => localStorage.getItem(KEY) ?? 'system';

const link = (href, text) =>
  Object.assign(document.createElement('a'), { href, textContent: text });

/**
 * Fills `header`. `folder` is the example's, for the link to its source; without it the page is
 * the list of examples. `all` is where that list is.
 */
export function exampleHeader(header, { folder, all = '../', ui }) {
  let stop = ui.followColorScheme(storedScheme());
  const theme = document.createElement('str-segmented');
  Object.assign(theme, { options: THEMES, value: storedScheme(), label: 'Theme' });
  theme.addEventListener('str-segmented-change', ({ detail }) => {
    localStorage.setItem(KEY, detail.value);
    stop();
    stop = ui.followColorScheme(detail.value);
  });
  header.className = 'example-header';
  header.replaceChildren(
    folder ? link(all, '← Examples') : link(all, '← stufftr'),
    link(folder ? `${SOURCE}/${folder}` : SOURCE, 'Source'),
    theme
  );
}
