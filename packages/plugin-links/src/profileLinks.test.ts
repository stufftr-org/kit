import { describe, expect, it } from 'vitest';
import { linksPlugin } from './core';
import { canonicalLink, profileLink } from './profileLinks';

describe('profileLink', () => {
  it.each([
    ['https://doomsday.bandcamp.com/album/x', 'https://doomsday.bandcamp.com', 'doomsday'],
    [
      'http://m.facebook.com/DoomsdayBand/?ref=x',
      'https://www.facebook.com/doomsdayband',
      'doomsdayband',
    ],
    [
      'https://instagram.com/Doomsday.Ceremony/',
      'https://www.instagram.com/doomsday.ceremony',
      'doomsday.ceremony',
    ],
    ['https://soundcloud.com/doomsday/some-track', 'https://soundcloud.com/doomsday', 'doomsday'],
    ['https://www.youtube.com/@Doomsday/videos', 'https://www.youtube.com/@doomsday', 'doomsday'],
  ])('%s → %s', (link, url, handle) => {
    expect(profileLink(link)).toMatchObject({ url, handle });
  });

  it('keeps ids without a handle', () => {
    expect(
      profileLink('https://open.spotify.com/intl-es/artist/4Z8W4fKeB5YxbusRsdQVPb?si=1')
    ).toEqual({
      platform: 'spotify',
      url: 'https://open.spotify.com/artist/4Z8W4fKeB5YxbusRsdQVPb',
    });
    expect(profileLink('https://www.facebook.com/profile.php?id=1234&x=1')?.url).toBe(
      'https://www.facebook.com/profile.php?id=1234'
    );
    expect(profileLink('https://youtube.com/channel/UCabc-1')?.url).toBe(
      'https://www.youtube.com/channel/UCabc-1'
    );
  });

  it('ignores links that are not profiles', () => {
    for (const link of [
      'https://www.facebook.com/events/123',
      'https://www.instagram.com/p/abc',
      'https://open.spotify.com/album/1',
      'https://www.youtube.com/watch?v=abcdefgh',
      'https://example.com/band',
      'not a link',
    ]) {
      expect(profileLink(link)).toBeUndefined();
    }
  });
});

describe('links in tags', () => {
  it('writes a profile in its one form, and any other link as it is', () => {
    const same = [
      'https://doomsday.bandcamp.com/track/a',
      'https://soundcloud.com/doomsday/some-track',
      'https://www.youtube.com/watch?v=abcdefgh',
      'https://band.example/About',
    ];
    for (const link of same) expect(canonicalLink(link)).toBe(link);
    expect(canonicalLink('https://open.spotify.com/intl-es/artist/4Z8W?si=1')).toBe(
      'https://open.spotify.com/artist/4Z8W'
    );
    expect(linksPlugin.serializeValue?.('http://m.facebook.com/Band/?ref=x')).toBe(
      'https://www.facebook.com/band'
    );
    // Nothing beside the tag the manifest maps the field to
    expect(linksPlugin.extraTags).toBeUndefined();
  });
});

describe('profile handles as qualifiers', () => {
  it('gives each handle once; ids without a handle give none', () => {
    const links = [
      'https://doomsday.bandcamp.com/album/a',
      'https://www.instagram.com/doomsday/',
      'https://open.spotify.com/artist/abc',
    ];
    expect(
      linksPlugin.qualifiers?.(links, {
        id: 'media',
        type: 'string[]',
        input: { value: { schema: { maxItems: 1 } } },
        uiPlugin: 'links',
        mapTo: [{ kind: 1, target: 'tag', tagName: 'r' }],
      })
    ).toEqual(['doomsday']);
  });
});
