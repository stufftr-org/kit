import type { Envelope } from '@stufftr/manifest/envelope';
import { mergeEnvelope } from '@stufftr/manifest/envelopeMerge';
import { describe, expect, it } from 'vitest';
import { elementOrigins, inheritWarnings, ownChanges } from './specInherit';

const parent: Envelope = {
  id: 'review',
  version: '1.0.0',
  metadata: { name: 'Review' },
  fields: [{ id: 'rating', schema: { type: 'integer' }, required: true }],
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['rating', 'text'] },
          rating: { type: 'StrStars', props: { label: 'Rating' }, children: [] },
          text: {
            type: 'StrMarkdown',
            props: { label: 'Text', options: ['a', 'b'] },
            children: [],
          },
        },
      },
    },
  ],
};

/** The parent edited: a label changed, a field added after the parent's, one prop removed */
const edited: Envelope = structuredClone(parent);
edited.id = 'beer-review';
const elements = edited.body[0]?.spec.elements ?? {};
elements.post = { type: 'StrPost', props: {}, children: ['rating', 'text', 'style'] };
elements.style = { type: 'StrText', props: { label: 'Style' }, children: [] };
elements.rating = { type: 'StrStars', props: { label: 'Score' }, children: [] };
elements.text = { type: 'StrMarkdown', props: { options: ['a', 'b'] }, children: [] };

describe('extends in a composer (#697)', () => {
  it('writes only the changes, which merge back to what was edited', () => {
    const own = ownChanges(parent, edited, '30078:pk:stufftr:review');
    expect(own).toEqual({
      id: 'beer-review',
      version: '1.0.0',
      extends: '30078:pk:stufftr:review',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            elements: {
              post: { children: ['...', 'style'] },
              style: { type: 'StrText', props: { label: 'Style' }, children: [] },
              rating: { props: { label: 'Score' } },
              text: { props: { label: null } },
            },
          },
        },
      ],
    });
    const { extends: _e, ...merged } = { ...mergeEnvelope(parent, own).envelope };
    expect(merged).toEqual(edited);
  });

  it('writes nothing but the envelope’s own keys when nothing changed', () => {
    expect(ownChanges(parent, parent, 'x')).toEqual({
      id: 'review',
      version: '1.0.0',
      extends: 'x',
    });
  });

  it('shows which elements are inherited, changed or added', () => {
    const origin = elementOrigins(
      parent.body[0]?.spec,
      edited.body[0]?.spec as Envelope['body'][0]['spec']
    );
    expect([...origin.inherited]).toEqual([]);
    expect([...origin.changed].sort()).toEqual(['post', 'rating', 'text']);
    expect([...origin.added]).toEqual(['style']);
  });

  it('warns of parents’ ids left out, and of "..." where it means nothing', () => {
    const child = {
      id: 'x',
      version: '1',
      body: [
        {
          format: 'json-render@0.24',
          spec: {
            elements: {
              post: { children: ['text', 'style'] },
              text: { props: { options: ['...', 'c'] } },
            },
          },
        },
      ],
    } as unknown as Partial<Envelope>;
    expect(inheritWarnings(parent, child)).toEqual([
      { code: 'drops-inherited', path: '/body/0/spec/elements/post/children', ids: ['rating'] },
      { code: 'dots-ignored', path: '/body/0/spec/elements/text/props/options' },
    ]);
  });
});
