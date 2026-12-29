import { groupPlugin } from '@stufftr/plugin-group';
import { markdownPlugin } from '@stufftr/plugin-markdown';
import { starsPlugin } from '@stufftr/plugin-stars';
import { venuePlugin } from '@stufftr/plugin-venue';
import { wikiEntityPickerPlugin } from '@stufftr/plugin-wiki-entity';
import { listComponents } from '@stufftr/plugins/components';
import { type BuiltCatalog, buildCatalog } from '@stufftr/render/catalog';
import { checkManifest } from '@stufftr/render/checkManifest';
import { loadForRender } from '@stufftr/render/load';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { BUILT_IN_FIELDS } from '@stufftr/web/built-in-fields';
import { beforeAll, describe, expect, it } from 'vitest';
import '@stufftr/web/components';
import '@stufftr/calendar/components';

let built: BuiltCatalog;
beforeAll(() => {
  built = buildCatalog({
    components: listComponents(),
    fields: [
      ...BUILT_IN_FIELDS,
      starsPlugin,
      venuePlugin,
      markdownPlugin,
      wikiEntityPickerPlugin,
      groupPlugin,
    ],
    actions: [],
  });
});

const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const load = (raw: unknown) => checkManifest(raw, { catalog: () => built });
const serious = (issues: readonly { severity: string; code: string; path: string }[]) =>
  issues
    .filter((i) => i.severity === 'fatal' || i.severity === 'event')
    .map((i) => `${i.code} ${i.path}`);
type Elements = Record<string, { props: Record<string, unknown>; visible?: unknown }>;
const elementsOf = (manifest: { body: Array<{ spec: { elements: object } }> }) =>
  manifest.body[0]?.spec.elements as Elements;

describe('loading for rendering', () => {
  it.each([
    ['review', reviewManifest],
    ['gig', gigManifest],
    ['scene', sceneManifest],
  ])('loads and validates the %s example of #691', async (_name, manifest) => {
    const loaded = await load(copy(manifest));
    expect(loaded.issues.filter((issue) => issue.severity !== 'warning')).toEqual([]);
    expect(loaded.spec?.root).toBeDefined();
  });

  it('warns where an example leaves the NIPs: NIP-52 has no price', async () => {
    const loaded = await load(copy(gigManifest));
    expect(loaded.issues.map((issue) => [issue.severity, issue.code, issue.path])).toEqual([
      ['warning', 'standard-tag', '/body/0/spec/elements/price'],
      ['warning', 'standard-tag', '/body/0/spec/elements/currency'],
    ]);
  });

  it('has a group’s field read its row with `$item`, not the post (#907)', async () => {
    const withVisible = (visible: unknown) => {
      const manifest = copy(gigManifest);
      const elements = elementsOf(manifest) as Record<
        string,
        { type?: string; children?: string[] }
      >;
      const [group] = Object.values(elements).filter((element) => element.type === 'StrGroup');
      const [first, second] = group?.children ?? [];
      Object.assign(elements[second as string] ?? {}, { visible });
      return { manifest, first, second };
    };
    const { first, second } = withVisible(true);
    const right = await load(withVisible({ $item: first, eq: 'x' }).manifest);
    expect(right.issues.filter((issue) => issue.severity !== 'warning')).toEqual([]);
    const group = right.post?.fields.find((field) => field.uiPlugin === 'group');
    expect(group?.input?.fields?.find((field) => field.id === second)).toMatchObject({
      visible: { $item: first, eq: 'x' },
    });
    const wrong = await load(withVisible({ $state: `/post/${first}`, eq: 'x' }).manifest);
    expect(wrong.issues).toContainEqual(
      expect.objectContaining({
        code: 'visible-path',
        path: `/body/0/spec/elements/${second}/visible`,
      })
    );
  });

  it('checks the spec with the envelope’s contracts spread in', async () => {
    const manifest = copy(gigManifest);
    manifest.fields[0] = { ...manifest.fields[0], schema: 'many' } as never;
    expect(serious((await load(manifest)).issues)).toContain('schema /fields/0/schema');
  });

  it('reports a spec’s issues with pointers into the envelope', async () => {
    const manifest = copy(reviewManifest);
    (elementsOf(manifest).venue as { props: Record<string, unknown> }).props.color = 'red';
    const issues = (await load(manifest)).issues;
    expect(issues).toContainEqual(
      expect.objectContaining({ code: 'catalog', path: '/body/0/spec/elements/venue/props' })
    );
  });

  it('rejects a visible condition with an unknown operator or a path outside the post', async () => {
    const manifest = copy(reviewManifest);
    const elements = elementsOf(manifest);
    (elements.text as { visible?: unknown }).visible = { $state: '/post/text', like: 'x' };
    (elements.rating as { visible?: unknown }).visible = { $state: '/genre' };
    (elements.venue as { visible?: unknown }).visible = { $state: 'post/venue' };
    const codes = (await load(manifest)).issues.map((i) => `${i.code} ${i.path}`);
    expect(codes).toContain('visible /body/0/spec/elements/text/visible');
    expect(codes).toContain('visible-path /body/0/spec/elements/rating/visible');
    expect(codes).toContain('visible-path /body/0/spec/elements/venue/visible');
  });

  it('accepts a visible condition over what an element of the post binds', async () => {
    const manifest = copy(reviewManifest);
    const elements = elementsOf(manifest);
    elements.fold = {
      type: 'StrDisclosure',
      props: { label: 'More', open: { $bindState: '/open/more' } },
      children: [],
    } as never;
    (elements.post as unknown as { children: string[] }).children.push('fold');
    (elements.rating as { visible?: unknown }).visible = { $state: '/open/more' };
    (elements.venue as { visible?: unknown }).visible = { $state: '/open/other' };
    const issues = (await load(manifest)).issues.filter((i) => i.code === 'visible-path');
    expect(issues.map((i) => i.path)).toEqual(['/body/0/spec/elements/venue/visible']);
  });

  it('rejects a check the renderer hasn’t got, and accepts the app’s own', async () => {
    const manifest = copy(reviewManifest);
    (elementsOf(manifest).text as { props: Record<string, unknown> }).props.checks = [
      { type: 'isPrime', message: 'x' },
    ];
    expect(serious((await load(manifest)).issues)).toContain(
      'check-type /body/0/spec/elements/text/props/checks/0/type'
    );
    const own = await checkManifest(manifest, { catalog: () => built, checks: ['isPrime'] });
    // Drawing doesn't check the spec (Q24 on #698)
    expect((await loadForRender(manifest, { catalog: () => built })).issues).toEqual([]);
    expect(own.issues).toEqual([]);
  });

  it('loads the stubs of the types a spec uses before checking it', async () => {
    let loaded = 0;
    const lazy = buildCatalog({
      components: listComponents(),
      fields: [{ id: 'later', type: 'string', load: async () => void loaded++ }],
      actions: [],
    });
    const manifest = copy(reviewManifest) as { body: Array<{ spec: { elements: Elements } }> };
    (manifest.body[0]?.spec.elements as Record<string, unknown>).venue = {
      type: 'StrLater',
      props: {},
    };
    await loadForRender(manifest, { catalog: () => lazy });
    expect(loaded).toBe(1);
  });
});
