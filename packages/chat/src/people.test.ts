import { encodeNpub } from '@stufftr/core/nostr/nip19';
import { describe, expect, it } from 'vitest';
import { previewText, withNames } from './people';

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
