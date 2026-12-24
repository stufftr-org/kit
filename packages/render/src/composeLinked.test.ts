import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { composeLinkedPrefill, composeLinkedRequest, composeLinkedTags } from './composeLinked';

const pk = 'a'.repeat(64);
const address = `30023:${pk}:page`;
const venue = `30818:${pk}:garage-venue`;
const artist = `30818:${pk}:faustus-musician`;
const host = { event: { address, id: 'e1', links: [address] } };

describe('composeLinked', () => {
  it('links the viewed page, by its address, else its id', () => {
    const links = [{ from: 'page', to: 'event', checked: true }];
    expect(composeLinkedRequest({ manifest: 'media-v1', links }, host)).toEqual({
      manifest: 'media-v1',
      link: address,
      pages: [{ link: address, from: 'page', to: 'event', checked: true }],
    });
    expect(composeLinkedRequest({ manifest: 'm', links }, { event: { id: 'e1' } })).toMatchObject({
      link: 'e1',
      pages: [{ link: 'e1' }],
    });
  });

  it('offers the pages a field of the viewed post links, each once, the page first', () => {
    const request = composeLinkedRequest(
      {
        manifest: 'media-v1',
        links: [
          { from: 'page', to: 'event', checked: true },
          { from: 'location', checked: true },
          { from: 'performers' },
        ],
      },
      host,
      { location: venue, performers: [artist, venue, address] }
    );
    expect(typeof request === 'string' ? request : request.pages).toEqual([
      { link: address, from: 'page', to: 'event', checked: true },
      { link: venue, from: 'location', checked: true },
      { link: artist, from: 'performers', checked: false },
    ]);
  });

  it('fills the field with the value of a page that is not published, never links it', () => {
    const draft = { event: { address: venue, value: { name: 'Bar', geohash: 'u2' } } };
    const request = composeLinkedRequest(
      { manifest: 'm', links: [{ from: 'page', to: 'venue', checked: true }] },
      draft
    );
    if (typeof request === 'string') throw new Error(request);
    const field = { id: 'venue', type: 'geo[]' as const, uiPlugin: 'venue', mapTo: [] };
    const manifest = { id: 'm', version: '1', fields: [field] } as unknown as NostrPostManifest;
    expect(composeLinkedPrefill(manifest, request.pages)).toEqual({
      venue: [draft.event.value],
    });
    expect(composeLinkedRequest({ manifest: 'm', links: [{ from: 'page' }] }, draft)).toMatchObject(
      { pages: [] }
    );
  });

  it('gives a reason without params or a viewed post', () => {
    const links = [{ from: 'page' }];
    expect(typeof composeLinkedRequest({ links }, host)).toBe('string');
    expect(typeof composeLinkedRequest({ manifest: 'm' }, host)).toBe('string');
    expect(typeof composeLinkedRequest({ manifest: 'm', field: 'f' }, host)).toBe('string');
    expect(typeof composeLinkedRequest({ manifest: 'm', links: [{ to: 'x' }] }, host)).toBe(
      'string'
    );
    expect(typeof composeLinkedRequest({ manifest: 'm', links }, {})).toBe('string');
  });

  it('fills each ticked page’s field, as a list for a field taking several', () => {
    const post: NostrPostManifest = {
      id: 'p',
      version: '1',
      fields: [
        { id: 'one', type: 'string', uiPlugin: 'text', mapTo: [] },
        { id: 'many', type: 'string[]', uiPlugin: 'text', mapTo: [] },
      ],
    };
    const page = (link: string, to: string, checked = true) => ({
      link,
      from: 'page',
      to,
      checked,
    });
    expect(composeLinkedPrefill(post, [page(address, 'one')])).toEqual({ one: address });
    expect(composeLinkedPrefill(post, [page(address, 'many'), page(venue, 'many')])).toEqual({
      many: [address, venue],
    });
    expect(composeLinkedPrefill(post, [page(address, 'one', false)])).toEqual({});
    expect(composeLinkedPrefill(post, [page(address, 'none')])).toEqual({});
  });

  it('tags the ticked pages without a field', () => {
    const pages = [
      { link: address, from: 'page', to: 'event', checked: true },
      { link: venue, from: 'location', checked: true },
      { link: artist, from: 'performers', checked: false },
    ];
    expect(composeLinkedTags(pages, new Set([address, venue]))).toBe(`a:${venue}`);
    expect(composeLinkedTags(pages, new Set([venue, artist]))).toBe(`a:${venue},a:${artist}`);
  });

  it('leaves out links that would add tags of their own (review on #705)', () => {
    const sneaky = `30818:${pk}:x,p:${'b'.repeat(64)},t:spam`;
    const pages = [
      { link: sneaky, from: 'page', checked: true },
      { link: 'not an address', from: 'page', checked: true },
      { link: venue, from: 'venue', checked: true },
    ];
    expect(composeLinkedTags(pages, new Set([sneaky, 'not an address', venue]))).toBe(`a:${venue}`);
  });
});
