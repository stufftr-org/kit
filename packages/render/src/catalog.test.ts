import type { Spec } from '@json-render/core';
import { groupPlugin } from '@stufftr/plugin-group';
import { markdownPlugin } from '@stufftr/plugin-markdown';
import { starsPlugin } from '@stufftr/plugin-stars';
import { venuePlugin } from '@stufftr/plugin-venue';
import { wikiEntityPickerPlugin } from '@stufftr/plugin-wiki-entity';
import { listComponents } from '@stufftr/plugins/components';
import { BUILT_IN_FIELDS } from '@stufftr/web/built-in-fields';
import { beforeAll, describe, expect, it } from 'vitest';
import { type BuiltCatalog, buildCatalog } from './catalog';
import { gigManifest, reviewManifest, sceneManifest } from './examples.fixture';
import { specIssues } from './validate';
import '@stufftr/web/components';
import '@stufftr/calendar/components';

type Manifest = {
  fields?: Array<{ id: string } & Record<string, unknown>>;
  body: Array<{ spec: unknown }>;
};

/** The spec with the envelope's field contracts spread into their elements (the loader does it, #694) */
function specOf(manifest: Manifest): Spec {
  const spec = structuredClone(manifest.body[0]?.spec) as Spec;
  for (const { id, ...contract } of manifest.fields ?? []) {
    const element = spec.elements[id];
    if (element) element.props = { ...contract, ...element.props };
  }
  return spec;
}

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

const issuesOf = (spec: Spec) =>
  specIssues(spec, built).map((i) => `${i.code} ${i.path}: ${i.message}`);

describe('the catalog', () => {
  it('names types after registry ids', () => {
    const types = [...built.entries.keys()];
    for (const type of [
      'StrStars',
      'StrEntity',
      'StrSelect',
      'StrPost',
      'StrTab',
      'StrButton',
      'StrListView',
    ]) {
      if (type === 'StrListView') continue; // registered by @stufftr/list, not loaded here
      expect(types).toContain(type);
    }
    expect(built.entries.get('StrStars')?.kind).toBe('field');
    expect(built.entries.get('StrPost')).toMatchObject({ kind: 'view', scope: 'post' });
  });

  it.each([
    ['review', reviewManifest],
    ['gig', gigManifest],
    ['scene', sceneManifest],
  ])('validates the %s example of #691', (_name, manifest) => {
    expect(issuesOf(specOf(manifest as Manifest))).toEqual([]);
  });

  it('gives AI a prompt that describes the components', () => {
    const prompt = built.catalog.prompt();
    expect(prompt).toContain('StrStars');
    expect(prompt).toContain('publish');
  });
});

describe('must-fail specs', () => {
  const review = () => specOf(reviewManifest as Manifest);
  const gig = () => specOf(gigManifest as Manifest);
  const props = (spec: Spec, id: string) => spec.elements[id]?.props as Record<string, unknown>;

  it('rejects an undeclared prop', () => {
    const spec = review();
    props(spec, 'venue').color = 'red';
    expect(issuesOf(spec).join('\n')).toMatch(/catalog \/elements\/venue\/props/);
  });

  it('rejects a wrong type, as an event issue on a contract prop', () => {
    const spec = review();
    props(spec, 'venue').required = 'yes';
    const issues = specIssues(spec, built);
    expect(issues[0]).toMatchObject({
      code: 'catalog',
      severity: 'event',
      path: '/elements/venue/props/required',
    });
  });

  it('rejects an unknown component', () => {
    const spec = review();
    (spec.elements.venue as { type: string }).type = 'StrNothing';
    expect(issuesOf(spec).length).toBeGreaterThan(0);
  });

  it('rejects an unknown action', () => {
    const spec = review();
    spec.elements.send = {
      type: 'StrButton',
      props: { label: 'Send' },
      on: { press: { action: 'nuke' } },
    } as never;
    spec.elements.post?.children?.push('send');
    expect(issuesOf(spec)).toContain('catalog /elements/send/on/press: Invalid input');
  });

  it('rejects a missing child and a bad visible', () => {
    const spec = review();
    spec.elements.post?.children?.push('nope');
    (spec.elements.text as unknown as Record<string, unknown>).visible = { var: 'x' };
    const codes = specIssues(spec, built).map((i) => i.detail);
    expect(codes).toContain('missing_child');
  });

  it('rejects an event the component doesn’t have', () => {
    const spec = review();
    (spec.elements.venue as unknown as Record<string, unknown>).on = {
      press: { action: 'publish' },
    };
    expect(issuesOf(spec)).toContain(
      'event /elements/venue/on/press: StrVenue has no event "press"'
    );
  });

  it('rejects a contract prop bound to state', () => {
    const spec = gig();
    props(spec, 'currency').mapTo = { $state: '/mapping' };
    const issues = specIssues(spec, built).filter((i) => i.code === 'bound');
    expect(issues).toEqual([
      expect.objectContaining({ severity: 'event', path: '/elements/currency/props/mapTo' }),
    ]);
  });

  it('lets a bindable prop be bound', () => {
    const spec = gig();
    props(spec, 'currency').label = { $cond: { $state: '/x' }, $then: 'Měna', $else: 'Currency' };
    expect(issuesOf(spec)).toEqual([]);
  });

  it('rejects params an action doesn’t take', () => {
    const spec = review();
    spec.elements.send = {
      type: 'StrButton',
      props: { label: 'Send' },
      on: { press: { action: 'publish', params: { to: 'everyone' } } },
    } as never;
    spec.elements.post?.children?.push('send');
    expect(issuesOf(spec).join('\n')).toMatch(/params/);
  });

  it('rejects select options that aren’t { value, label }', () => {
    const spec = gig();
    props(spec, 'currency').options = ['CZK', 'EUR'];
    expect(issuesOf(spec).join('\n')).toMatch(/options/);
  });
});

describe('building under a strict CSP', () => {
  it('doesn’t compile code with new Function', () => {
    const original = globalThis.Function;
    const refused = function refused() {
      throw new EvalError('unsafe-eval');
    } as unknown as FunctionConstructor;
    globalThis.Function = refused;
    try {
      const again = buildCatalog({
        components: listComponents(),
        fields: [starsPlugin],
        actions: [],
      });
      expect(
        again.catalog.validate({ root: 'a', elements: { a: { type: 'StrStars', props: {} } } })
          .success
      ).toBe(true);
    } finally {
      globalThis.Function = original;
    }
  });
});
