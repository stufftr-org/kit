import { checkNow } from '@stufftr/plugins/checks';
import type { PostField } from '@stufftr/plugins/types';
import { describe, expect, it } from 'vitest';
import {
  extractMediaUrls,
  isCompressibleImage,
  isRetryableUpload,
  mediaActions,
  mediaFromText,
  mediaInText,
  mediaPlugin,
  mediaShownAs,
  scaledSize,
  withoutMedia,
} from './core';
import { eventMedia } from './eventMedia';

describe('extractMediaUrls', () => {
  it('extracts only image and video URLs', () => {
    const text =
      'Image https://cdn.example.com/a.jpg and page https://example.com/post/123 and video https://cdn.example.com/b.mp4';
    expect(extractMediaUrls(text)).toEqual([
      'https://cdn.example.com/a.jpg',
      'https://cdn.example.com/b.mp4',
    ]);
  });

  it('deduplicates extracted URLs', () => {
    const text = 'https://cdn.example.com/x.webp https://cdn.example.com/x.webp';
    expect(extractMediaUrls(text)).toEqual(['https://cdn.example.com/x.webp']);
  });

  it('ignores non-media URLs', () => {
    const text = 'Read https://example.com/post/123 and see https://example.com/about';
    expect(extractMediaUrls(text)).toEqual([]);
  });

  it('skips URLs with trailing punctuation that are not valid URLs', () => {
    const text = 'Check this out: https://example.com/path?x=1, and (https://example.org/abc).';
    expect(extractMediaUrls(text)).toEqual([]);
  });
});

describe('media-extract (field action)', () => {
  const field: PostField = {
    id: 'media',
    type: 'string[]',
    uiPlugin: 'media',
    mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
  };

  it('does nothing when the field is attached to no text', () => {
    expect(mediaFromText({ content: 'https://cdn.example.com/image.jpg' }, field)).toEqual({});
  });

  it('reads media links from the text it is attached to', () => {
    const formData = {
      body: 'https://cdn.example.com/photo.webp https://cdn.example.com/video.mp4',
    };
    expect(mediaActions[0].run({ formData, field, from: 'body' })).toEqual({
      media: ['https://cdn.example.com/photo.webp', 'https://cdn.example.com/video.mp4'],
    });
  });

  it('does nothing when auto extraction is disabled', () => {
    const off = { ...field, input: { urlAutoExtract: false } };
    expect(mediaFromText({ content: 'https://cdn.example.com/a.jpg' }, off, 'content')).toEqual({});
  });
});

describe('photo quality', () => {
  it('fits the longest side, keeping the ratio and never enlarging', () => {
    expect(scaledSize(4032, 3024, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(scaledSize(3024, 4032, 1280)).toEqual({ width: 960, height: 1280 });
    expect(scaledSize(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });

  it('shrinks photos, not GIFs, SVGs or videos', () => {
    expect(isCompressibleImage('image/jpeg')).toBe(true);
    expect(isCompressibleImage('image/heic')).toBe(true);
    expect(isCompressibleImage('image/gif')).toBe(false);
    expect(isCompressibleImage('image/svg+xml')).toBe(false);
    expect(isCompressibleImage('video/mp4')).toBe(false);
  });
});

describe('upload retries', () => {
  it('tries again after connection and server failures, not refusals or cancelling', () => {
    expect(isRetryableUpload('network')).toBe(true);
    expect(isRetryableUpload('stalled')).toBe(true);
    expect(isRetryableUpload('server')).toBe(true);
    expect(isRetryableUpload('rejected')).toBe(false);
    expect(isRetryableUpload('cancelled')).toBe(false);
  });
});

describe('acceptsType', () => {
  it('matches MIME types and wildcards, photos and videos by default', async () => {
    const { acceptsType } = await import('./core');
    expect(acceptsType('image/png')).toBe(true);
    expect(acceptsType('video/mp4')).toBe(true);
    expect(acceptsType('text/plain')).toBe(false);
    expect(acceptsType('video/mp4', ['image/*'])).toBe(false);
    expect(acceptsType('image/PNG', ['image/png'])).toBe(true);
  });
});

describe('values that are not files (#759)', () => {
  const field = { id: 'media', type: 'string[]', uiPlugin: 'media', mapTo: [] } as PostField;
  const photo = 'https://files.example/a.jpg';
  const inline = 'data:image/png;base64,AAAA';
  const bad = [
    'javascript:alert(1)',
    'javascript:alert(1)//a.jpg',
    'JavaScript:alert(1)//nostr.build',
    ' javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'data:text/html,a.mp4',
    'vbscript:x',
    'file:///etc/passwd',
  ];

  it("aren't shown, as a link, a photo or a video", () => {
    expect(bad.map(mediaShownAs)).toEqual(bad.map(() => undefined));
    expect(
      [photo, inline, 'https://x.example/a.mp4', 'https://x.example/a'].map(mediaShownAs)
    ).toEqual(['image', 'image', 'video', 'link']);
  });

  it("aren't read from a post's tags", () => {
    for (const url of bad) expect(mediaPlugin.deserializeValue?.(url, field)).toEqual([]);
    const list = JSON.stringify([bad[0], photo, inline, 5]);
    expect(mediaPlugin.deserializeValue?.(list, field)).toEqual([photo, inline]);
    const tags = [...bad, photo].map((url) => ['imeta', `url ${url}`, 'm image/jpeg']);
    const imeta = { ...field, mapTo: [{ kind: 20, target: 'tag', tagName: 'imeta' }] } as PostField;
    expect(mediaPlugin.resolveFromTags?.(tags, imeta)).toEqual([photo]);
    const event = { id: 'a', pubkey: 'b', kind: 20, created_at: 1, content: '', tags };
    expect(eventMedia(event).map((item) => item.url)).toEqual([photo]);
  });

  it("can't be published", () => {
    for (const url of bad) expect(checkNow(mediaPlugin, [url], field)?.errors).toHaveLength(1);
    expect(checkNow(mediaPlugin, [photo, inline, 'pending:1'], field)?.errors ?? []).toEqual([]);
  });
});

describe('photos in a text', () => {
  const later = 'pending:e28c246e1354.jpg';
  const photo = 'https://a.example/b.png';

  it('are found in its order, those that upload later too', () => {
    expect(mediaInText(`Look ${later}\n${photo} https://a.example/page`)).toEqual([later, photo]);
  });

  it('are taken out with the line or space they leave', () => {
    expect(withoutMedia(`Look at this\n${later}\nand ${photo} here`, later)).toBe(
      `Look at this\nand ${photo} here`
    );
    expect(withoutMedia(`and ${photo} here`, photo)).toBe('and here');
  });
});
