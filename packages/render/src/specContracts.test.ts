import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it } from 'vitest';
import { addBody, contractsToFields, issuesByElement } from './specContracts';

const envelope: Envelope = {
  id: 'review',
  version: '1.0.0',
  fields: [{ id: 'text', mapTo: [] }],
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'post',
        elements: {
          post: { type: 'StrPost', props: {}, children: ['rating'] },
          rating: {
            type: 'StrStars',
            props: { label: 'Rating', schema: { type: 'integer' }, required: true },
            children: [],
          },
        },
      },
    },
  ],
};

describe('contracts and issues in a composer (#697)', () => {
  it('keeps contracts inline with one body, and moves them to fields with a second', () => {
    expect(contractsToFields(envelope).fields).toEqual([
      { id: 'text', mapTo: [] },
      { id: 'rating', schema: { type: 'integer' }, required: true },
    ]);
    const two = addBody(envelope, { format: 'other@1', spec: { root: 'x', elements: {} } });
    expect(two.body[0]?.spec.elements.rating?.props).toEqual({ label: 'Rating' });
    expect(two.fields?.map((f) => f.id)).toEqual(['text', 'rating']);
  });

  it('puts issues at their element, a fields entry’s at its element', () => {
    const issue = (path: string) => ({ severity: 'presentation' as const, code: 'schema', path });
    const { byElement, rest } = issuesByElement(envelope, [
      issue('/body/0/spec/elements/rating/props/label'),
      issue('/fields/0/mapTo'),
      issue('/metadata/name'),
    ]);
    expect([...byElement.keys()]).toEqual(['rating', 'text']);
    expect(rest).toHaveLength(1);
  });
});
