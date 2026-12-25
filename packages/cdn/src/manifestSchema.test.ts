import { readdirSync, readFileSync } from 'node:fs';
import { validateValue } from '@stufftr/manifest/schemaValidation';
import { gigManifest, reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import { wholeManifestSchema } from './manifestSchema';

const EXAMPLES = new URL('../../../tools/manifest-creator/lib/manifests/', import.meta.url);
const { schema, types, missing } = wholeManifestSchema();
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

  it.each([
    ['review', reviewManifest],
    ['gig', gigManifest],
    ['page', sceneManifest],
  ])('takes the %s example of MANIFEST.md', (_name, manifest) => {
    expect(problems(manifest)).toEqual([]);
  });

  it('finds a misspelled prop', () => {
    const page = JSON.parse(JSON.stringify(sceneManifest));
    page.body[0].spec.elements.agenda.props.dayz = 3;
    expect(problems(page)).not.toEqual([]);
  });
});
