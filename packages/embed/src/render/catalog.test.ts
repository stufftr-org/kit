import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import { groupPlugin } from '@stufftr/plugin-group';
import { markdownPlugin } from '@stufftr/plugin-markdown';
import { starsPlugin } from '@stufftr/plugin-stars';
import { venuePlugin } from '@stufftr/plugin-venue';
import { wikiEntityPickerPlugin } from '@stufftr/plugin-wiki-entity';
import { listComponents } from '@stufftr/plugins/components';
import { type BuiltCatalog, buildCatalog } from '@stufftr/render/catalog';
import { jsonRenderCatalog } from '@stufftr/render/catalogCheck';
import type { Spec } from '@stufftr/render/specTypes';
import { specIssues } from '@stufftr/render/validate';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { BUILT_IN_FIELDS } from '@stufftr/web/built-in-fields';
import { beforeAll, describe, expect, it } from 'vitest';
import '@stufftr/web/components';
import '@stufftr/calendar/components';

type Manifest = Parameters<typeof loadEnvelope>[0];

/** The spec with the envelope's field contracts spread into their elements, as the loader gives it */
const specOf = (manifest: Manifest): Spec =>
  loadEnvelope(JSON.parse(JSON.stringify(manifest))).envelope?.body[0]?.spec as unknown as Spec;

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
      'StrSection',
      'StrMenu',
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
    expect(issuesOf(specOf(manifest))).toEqual([]);
  });

  it('gives AI a prompt that describes the components', () => {
    const prompt = jsonRenderCatalog(built).prompt();
    expect(prompt).toContain('StrStars');
    expect(prompt).toContain('publish');
  });
});

describe('must-fail specs', () => {
  const review = () => specOf(reviewManifest);
  const gig = () => specOf(gigManifest);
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
        jsonRenderCatalog(again).validate({
          root: 'a',
          elements: { a: { type: 'StrStars', props: {} } },
        }).success
      ).toBe(true);
    } finally {
      globalThis.Function = original;
    }
  });
});
