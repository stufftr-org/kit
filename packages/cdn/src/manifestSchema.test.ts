import { readdirSync, readFileSync } from 'node:fs';
import { validateValue } from '@stufftr/manifest/schemaValidation';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import { wholeManifestSchema } from './manifestSchema';

const EXAMPLES = new URL('../../../tools/manifest-creator/lib/manifests/', import.meta.url);
const { schema, types, missing } = wholeManifestSchema();
interface Described {
  description?: string;
  anyOf?: Described[];
  properties?: { props?: { properties?: Record<string, Described> } };
}
/** A prop's description, also inside the `anyOf` the schema adds for expressions */
const describedProp = (prop: Described): boolean =>
  Boolean(prop.description) || (prop.anyOf ?? []).some((inner) => Boolean(inner.description));
/** The catalog's fallback when a contract has none: the registry id, or "A field (<id>), …" */
const isPlaceholder = (type: string, description: string): boolean =>
  description.startsWith('A field (') || !/\s/.test(description) || description === type;
const problems = (manifest: unknown) => {
  const checked = validateValue(JSON.parse(JSON.stringify(manifest)), schema);
  return checked.success ? [] : checked.error;
};

describe('the whole manifest schema', () => {
  it('has a contract for every component and field of the kit', () => {
    expect(missing).toEqual([]);
    for (const type of [
      'StrPost',
      'StrText',
      'StrStars',
      'StrAgenda',
      'StrMap',
      'StrWikiArticle',
    ]) {
      expect(types).toContain(type);
    }
  });

  it.each(readdirSync(EXAMPLES).filter((name) => name.endsWith('.json')))('takes %s', (name) => {
    expect(problems(JSON.parse(readFileSync(new URL(name, EXAMPLES), 'utf8')))).toEqual([]);
  });

  it('refuses a place that is no geohash, which would show everything', () => {
    const page = (near: string) => ({
      id: 'gigs',
      version: '1.0.0',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            root: 'gigs',
            elements: { gigs: { type: 'StrAgenda', props: { place: { near } }, children: [] } },
          },
        },
      ],
    });
    expect(problems(page('u2fkb'))).toEqual([]);
    expect(problems(page('Prague'))).not.toEqual([]);
  });

  it.each([
    ['review', reviewManifest],
    ['gig', gigManifest],
    ['page', sceneManifest],
  ])('takes the %s example of MANIFEST.md', (_name, manifest) => {
    expect(problems(manifest)).toEqual([]);
  });

  // The docs' component pages, editors and AI agents show them (#666)
  it('describes every component and every prop', () => {
    const defs = (schema as { $defs: Record<string, Described> }).$defs;
    const undescribed = types.flatMap((type) => {
      const element = defs[type];
      const props = element?.properties?.props?.properties ?? {};
      const own = element?.description && !isPlaceholder(type, element.description) ? [] : [type];
      return [
        ...own,
        ...Object.entries(props)
          .filter(([, prop]) => !describedProp(prop))
          .map(([name]) => `${type}.${name}`),
      ];
    });
    expect(undescribed).toEqual([]);
  });

  it('finds a misspelled prop', () => {
    const page = JSON.parse(JSON.stringify(sceneManifest));
    page.body[0].spec.elements.agenda.props.dayz = 3;
    expect(problems(page)).not.toEqual([]);
  });
});
