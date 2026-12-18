import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { composeLinkedPrefill, composeLinkedRequest } from './composeLinked';

const address = '30023:abc:page';

describe('composeLinked', () => {
  it('asks for the post type and field, linking the viewed post by its address', () => {
    const host = { event: { address, id: 'e1', links: [address] } };
    expect(composeLinkedRequest({ manifest: 'media-v1', field: 'event' }, host)).toEqual({
      manifest: 'media-v1',
      field: 'event',
      link: address,
    });
    expect(composeLinkedRequest({ manifest: 'm', field: 'f' }, { event: { id: 'e1' } })).toEqual({
      manifest: 'm',
      field: 'f',
      link: 'e1',
    });
  });

  it('gives a reason without params or a viewed post', () => {
    expect(typeof composeLinkedRequest({ field: 'f' }, { event: { address } })).toBe('string');
    expect(typeof composeLinkedRequest({ manifest: 'm' }, { event: { address } })).toBe('string');
    expect(typeof composeLinkedRequest({ manifest: 'm', field: 'f' }, {})).toBe('string');
  });

  it('fills the field with the link, as a list for a field taking several', () => {
    const post: NostrPostManifest = {
      id: 'p',
      version: '1',
      fields: [
        { id: 'one', type: 'string', uiPlugin: 'text', mapTo: [] },
        { id: 'many', type: 'string[]', uiPlugin: 'text', mapTo: [] },
      ],
    };
    expect(composeLinkedPrefill(post, { field: 'one', link: address })).toEqual({ one: address });
    expect(composeLinkedPrefill(post, { field: 'many', link: address })).toEqual({
      many: [address],
    });
    expect(composeLinkedPrefill(post, { field: 'none', link: address })).toEqual({});
  });
});
