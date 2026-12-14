import { describe, expect, it } from 'vitest';
import { proxyOf, proxyTag, siteOf, sourceUrl } from './proxy';

describe('NIP-48 proxy tags', () => {
  it('writes and reads a source', () => {
    expect(proxyTag('https://example.com/e/1')).toEqual([
      'proxy',
      'https://example.com/e/1',
      'web',
    ]);
    expect(proxyOf([['t', 'x'], proxyTag('https://gancio.org/event/1', 'activitypub')])).toEqual({
      id: 'https://gancio.org/event/1',
      protocol: 'activitypub',
    });
    expect(proxyOf([['proxy', '']])).toBeUndefined();
  });

  it('links to the source in a browser', () => {
    expect(sourceUrl({ id: 'https://example.com/a', protocol: 'web' })).toBe(
      'https://example.com/a'
    );
    expect(sourceUrl({ id: 'at://did:plc:abc/app.bsky.feed.post/3jt5', protocol: 'atproto' })).toBe(
      'https://bsky.app/profile/did:plc:abc/post/3jt5'
    );
    expect(
      sourceUrl({
        id: 'https://soapbox.pub/rss/feed.xml#https%3A%2F%2Fsoapbox.pub%2Fblog%2Fpost',
        protocol: 'rss',
      })
    ).toBe('https://soapbox.pub/blog/post');
    expect(sourceUrl({ id: 'urn:x', protocol: 'web' })).toBeUndefined();
  });

  it('names the site', () => {
    expect(siteOf('https://www.facebook.com/events/1')).toBe('facebook.com');
  });
});
