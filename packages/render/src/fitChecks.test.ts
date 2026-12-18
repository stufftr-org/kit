import type { Spec } from '@json-render/core';
import { describe, expect, it } from 'vitest';
import { buildCatalog } from './catalog';
import { fitIssues } from './fitChecks';

const built = buildCatalog({
  components: [
    {
      id: 'str-post',
      input: { type: 'object', properties: {} },
      scope: 'post',
      slots: ['default'],
    },
    {
      id: 'str-infobox',
      input: { type: 'object', properties: {} },
      fits: { kinds: [30818] },
    },
  ],
  fields: [],
  actions: [],
});

const spec = (kind: number): Spec =>
  ({
    root: 'post',
    elements: {
      post: {
        type: 'StrPost',
        props: { publishFormats: [{ id: 'f', label: 'F', kinds: [kind] }] },
        children: ['box'],
      },
      box: { type: 'StrInfobox', props: {}, children: [] },
    },
  }) as unknown as Spec;

describe('components placed where they fit (#698, Q11)', () => {
  it('warns at a component in a post type that publishes none of its kinds', () => {
    expect(fitIssues(spec(1), built).map((i) => [i.severity, i.code, i.path, i.detail])).toEqual([
      ['warning', 'component-fit', '/elements/box', 'StrInfobox'],
    ]);
  });

  it('says nothing where it fits, or where the post names no kinds', () => {
    expect(fitIssues(spec(30818), built)).toEqual([]);
    const loose = spec(1);
    (loose.elements.post as { props: Record<string, unknown> }).props = {};
    expect(fitIssues(loose, built)).toEqual([]);
  });
});
