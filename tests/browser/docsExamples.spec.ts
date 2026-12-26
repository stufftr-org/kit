/**
 * #872: every live example on the docs' component pages draws its own component. Fields and post
 * types drew the kind 1 note instead (a race in `<str-post>`), and nothing noticed. Per page: the
 * spec drawn has the example's elements, and each `label` of the example is in it.
 *
 * The examples come from `docs/components/examples`, without the code-only ones, so a new
 * component is covered by itself.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { CODE_ONLY } from '../../docs/.vitepress/componentGroups.mjs';
import { expect, test } from './support/fixtures';

const EXAMPLES = new URL('../../docs/components/examples/', import.meta.url);

interface Example {
  type: string;
  ids: string[];
  labels: string[];
}

/**
 * An example's element ids and the labels its elements show: not those of a group's fields, which
 * show once a row is added, nor of an element that shows only at times (`visible`)
 */
const exampleOf = (file: string): Example => {
  const spec = JSON.parse(readFileSync(new URL(file, EXAMPLES), 'utf8')) as {
    elements: Record<
      string,
      { type: string; props?: { label?: unknown }; children?: string[]; visible?: unknown }
    >;
  };
  const inRows = new Set(
    Object.values(spec.elements)
      .filter((element) => element.type === 'StrGroup')
      .flatMap((element) => element.children ?? [])
  );
  const labels = Object.entries(spec.elements)
    .filter(([id, { visible }]) => !inRows.has(id) && visible === undefined)
    .map(([, element]) => element.props?.label)
    .filter((label): label is string => typeof label === 'string' && label !== '');
  return { type: file.replace(/\.json$/, ''), ids: Object.keys(spec.elements), labels };
};

const LIVE = readdirSync(EXAMPLES)
  .filter((file) => file.endsWith('.json'))
  .map(exampleOf)
  .filter((example) => !CODE_ONLY.has(example.type));

/** One browser is enough: the examples are the same everywhere; CI runs this project (`ci.yml`) */
const PROJECT = 'chromium-desktop-light';

test.beforeEach(() => {
  test.skip(test.info().project.name !== PROJECT, `runs in ${PROJECT} only`);
});

for (const example of LIVE) {
  test(`docs: ${example.type}'s live example draws it`, async ({ page, shot }) => {
    await page.goto(`/docs/components/${example.type}`);
    const frame = page.locator('.live-example-frame');
    // The ids of the spec the example's <str-post> or <str-dashboard> drew
    await expect
      .poll(
        () =>
          frame.evaluate((element) => {
            const render = element.firstElementChild?.shadowRoot?.querySelector('str-render') as
              | (Element & { spec?: { elements?: Record<string, unknown> } })
              | null
              | undefined;
            return Object.keys(render?.spec?.elements ?? {});
          }),
        { message: 'the spec drawn is the example’s, not another (kind 1)' }
      )
      .toEqual(expect.arrayContaining(example.ids));
    for (const label of example.labels) {
      // In the page, as text or a name (a drawer's `aria-label`): a closed tab's, menu's or
      // disclosure's content is there, not visible
      const shown = frame.getByText(label).or(frame.getByLabel(label, { exact: true }));
      await expect(shown.first(), `has “${label}”`).toBeAttached();
    }
    await shot('the example');
  });
}
