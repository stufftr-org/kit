// What a component page's Styling section shows, read from its live example: the component's
// element and the parts a page reaches on it with `::part()` (or a theme's `parts`). Read from
// what was drawn, so it can't drift from the components.

import { reactive } from 'vue';

/** The live example's component on this page; `parts` undefined until it was drawn */
export const exampleStyling = reactive<{ type: string; tag: string; parts: string[] | undefined }>({
  type: '',
  tag: '',
  parts: undefined,
});

/** The registry id of a component type: `StrFeed` → `str-feed` */
export const componentId = (type: string): string =>
  type.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** The first element `tag` in `root` and the shadow roots inside it */
export function findDeep(root: ParentNode, tag: string): HTMLElement | undefined {
  for (const element of root.querySelectorAll<HTMLElement>('*')) {
    if (element.localName === tag) return element;
    const inner = element.shadowRoot && findDeep(element.shadowRoot, tag);
    if (inner) return inner;
  }
  return undefined;
}

/** `exportparts="a, b: c"` as [inner name, outer name] pairs */
const exported = (value: string): [string, string][] =>
  value
    .split(',')
    .map((pair) => pair.split(':').map((name) => name.trim()))
    .filter(([from]) => Boolean(from))
    .map(([from, to]) => [from as string, to || (from as string)]);

/** The part names an element carries itself */
const ownParts = (element: Element): string[] =>
  (element.getAttribute('part') ?? '').split(/\s+/).filter(Boolean);

/** The part names a component inside forwards to its host (`exportparts`) */
const forwardedParts = (element: Element, seen: Set<Element>): string[] => {
  const forwards = element.getAttribute('exportparts');
  if (!forwards || !element.shadowRoot) return [];
  const inner = reachableParts(element, seen);
  return exported(forwards)
    .filter(([from]) => inner.has(from))
    .map(([, to]) => to);
};

/**
 * The parts `host::part(…)` reaches, as CSS does: those in its shadow tree, and those components
 * inside it forward with `exportparts`
 */
export function reachableParts(host: Element, seen: Set<Element> = new Set()): Set<string> {
  if (!host.shadowRoot || seen.has(host)) return new Set();
  seen.add(host);
  const elements = [...host.shadowRoot.querySelectorAll('*')];
  return new Set(
    elements.flatMap((element) => [...ownParts(element), ...forwardedParts(element, seen)])
  );
}

type Theme = Record<string, unknown>;

/** The themes the example can be tried in; Default is none */
export const THEMES: { label: string; theme?: Theme }[] = [
  { label: 'Default' },
  {
    // Photocopied: typewriter font, black on white, square, flat, images without color
    label: 'Zine',
    theme: {
      design: 'bootstrap',
      seeds: { primary: '#000000', secondary: '#444444', surface: '#ffffff', gray: '#777777' },
      darkSeeds: { primary: '#ffffff', secondary: '#bbbbbb', surface: '#111111', gray: '#888888' },
      font: 'Courier New, Courier, monospace',
      roundness: 0,
      elevation: 0,
      parts: { '*': { media: { filter: 'grayscale(1)' }, avatar: { filter: 'grayscale(1)' } } },
    },
  },
  {
    label: 'Soft',
    theme: {
      seeds: { primary: '#0f766e', tertiary: '#b45309' },
      roundness: 1,
      elevation: 2,
      spacing: 1.25,
    },
  },
];
