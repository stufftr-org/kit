import { describe, expect, it } from 'vitest';
import { loadEnvelope } from './envelopeLoader';
import { registeredEnvelope } from './envelopeRegistry';
import { envelopeKinds, genericPostId, kindPostType, registerKindPostType } from './kindPostTypes';
import { STANDARD_KIND1_POST_ENVELOPE } from './standardPost';

describe('the post type of a kind (#698, Q14)', () => {
  it('is the standard post for kind 1, registered by its id', () => {
    expect(kindPostType(1)).toBe(STANDARD_KIND1_POST_ENVELOPE);
    expect(registeredEnvelope(STANDARD_KIND1_POST_ENVELOPE.id)).toBe(STANDARD_KIND1_POST_ENVELOPE);
  });

  it('is a generic one for an unknown kind, which loads: its text and topics', () => {
    const envelope = kindPostType(9802);
    expect(envelope.id).toBe(genericPostId(9802));
    const loaded = loadEnvelope(envelope);
    expect(loaded.issues.filter((i) => i.severity !== 'warning')).toEqual([]);
    expect(loaded.post?.fields.map((f) => [f.id, f.mapTo[0]?.kind])).toEqual([
      ['content', 9802],
      ['topics', 9802],
    ]);
  });

  it('is the registered one, for the kinds it publishes', () => {
    const generic = kindPostType(30402);
    const own = { ...generic, id: 'classified' };
    expect(envelopeKinds(own)).toEqual([30402]);
    registerKindPostType(own);
    expect(kindPostType(30402)).toBe(own);
    expect(registeredEnvelope('classified')).toBe(own);
  });
});

describe('the standard kind 1 post as a parent', () => {
  it('is registered by its id from the start, so a child of it resolves anywhere', () => {
    expect(registeredEnvelope('kind1-standard-post')).toBe(STANDARD_KIND1_POST_ENVELOPE);
    const child = {
      ...STANDARD_KIND1_POST_ENVELOPE,
      id: 'child',
      extends: 'kind1-standard-post',
      body: [
        {
          format: 'json-render@0.24',
          spec: { elements: { tags: { props: { schema: { default: ['x'] } } } } },
        },
      ],
    };
    const { post } = loadEnvelope(child, { parents: [STANDARD_KIND1_POST_ENVELOPE] });
    expect(post?.fields.map((f) => f.id)).toEqual(
      loadEnvelope(STANDARD_KIND1_POST_ENVELOPE).post?.fields.map((f) => f.id)
    );
  });
});
