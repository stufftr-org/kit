import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { communityPicture, previewText, withNames } from './people';

describe('a text with names', () => {
  it('shows mentions as names, and leaves the rest', () => {
    const pubkey = 'a'.repeat(64);
    const npub = encodeNpub(pubkey) ?? '';
    expect(withNames(`hi nostr:${npub}!`)).toBe(`hi @${npub.slice(0, 12)}…!`);
    expect(withNames('nostr:npub1nothing and npub1alone')).toBe(
      'nostr:npub1nothing and npub1alone'
    );
  });
});

describe('previewText', () => {
  it('is a message on one line, without Markdown signs', () => {
    expect(previewText('Hello **world**\n- one\n  ask [this](https://x.org)')).toBe(
      'Hello world one ask this'
    );
  });
});

it("a community's picture is loaded over https, or was decrypted by the transport", () => {
  const of = (picture: string) => communityPicture({ community: { id: 'town', picture } });
  for (const picture of ['https://a.example/1.png', 'data:image/png;base64,AA']) {
    expect(of(picture)).toBe(picture);
  }
  for (const picture of ['http://192.168.1.1/x', 'data:text/html,x', '/logout', ' https://a']) {
    expect(of(picture)).toBeUndefined();
  }
});
