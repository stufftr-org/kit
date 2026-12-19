import type { Spec } from '@json-render/core';
import { loadEnvelope } from '@stufftr/manifest/envelopeLoader';
import { STANDARD_KIND1_POST_ENVELOPE } from '@stufftr/manifest/standardPost';
import { listComponents } from '@stufftr/plugins/components';
import { BUILT_IN_FIELDS } from '@stufftr/web/built-in-fields';
import { STANDARD_WIKI_ENVELOPE } from '@stufftr/wiki';
import { describe, expect, it } from 'vitest';
import '@stufftr/wiki/components';
import '@stufftr/wiki/web';
import { listFields } from '@stufftr/plugins/fields';
import { buildCatalog } from './catalog';
import { loadSpecTypes, specIssues } from './validate';
import './renderComponents';

type Manifest = Parameters<typeof loadEnvelope>[0];
const specOf = (manifest: Manifest): Spec =>
  loadEnvelope(JSON.parse(JSON.stringify(manifest))).envelope?.body[0]?.spec as unknown as Spec;
const built = async (spec: Spec) => {
  await loadSpecTypes(spec, catalogOf());
  return catalogOf();
};
const catalogOf = () =>
  buildCatalog({
    components: listComponents(),
    fields: [...BUILT_IN_FIELDS, ...listFields()],
    actions: [],
  });

describe("the wiki's parts in specs (#698, Q11/Q12)", () => {
  it('fit a wiki page: the standard one validates without warnings', async () => {
    const spec = specOf(STANDARD_WIKI_ENVELOPE as Manifest);
    expect(specIssues(spec, await built(spec))).toEqual([]);
  });

  it('warn in a kind 1 post, and are still allowed', async () => {
    const note = JSON.parse(JSON.stringify(STANDARD_KIND1_POST_ENVELOPE));
    note.body[0].spec.elements.content.type = 'StrWikiArticle';
    const spec = specOf(note);
    const issues = specIssues(spec, await built(spec));
    // (The note's own field plugins aren't loaded here: only the fit counts)
    const fit = issues.filter((i) => i.code === 'component-fit');
    expect(fit.map((i) => [i.severity, i.code, i.path])).toEqual([
      ['warning', 'component-fit', '/elements/content'],
    ]);
  });
});
