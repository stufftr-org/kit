import { describe, expect, it } from 'vitest';
import { customEmojiIn, customEmojiTags, splitCustomEmoji } from './customEmoji';

const soapbox = { shortcode: 'soapbox', image: 'https://a.example/soapbox.png' };
const party = { shortcode: 'party_parrot-2', image: 'https://a.example/parrot.gif' };

describe('custom emoji (NIP-30)', () => {
  it('reads the emoji tags, without ones that have no web address or a wrong name', () => {
    expect(
      customEmojiIn([
        ['emoji', 'soapbox', soapbox.image],
        ['emoji', 'soapbox', 'https://b.example/other.png'],
        ['emoji', 'bad', 'javascript:alert(1)'],
        ['emoji', 'a b', 'https://a.example/x.png'],
        ['emoji', 'nothing'],
        ['t', 'soapbox', soapbox.image],
      ])
    ).toEqual([soapbox]);
  });

  it('splits a text at the known ones only', () => {
    expect(splitCustomEmoji('Hi :soapbox: and :other:', [soapbox])).toEqual([
      'Hi ',
      soapbox,
      ' and :other:',
    ]);
    expect(splitCustomEmoji('at 10:30:soapbox::party_parrot-2:', [soapbox, party])).toEqual([
      'at 10:30',
      soapbox,
      party,
    ]);
    expect(splitCustomEmoji('', [soapbox])).toEqual([]);
  });

  it('gives one tag for each emoji in a text', () => {
    expect(customEmojiTags(':soapbox: :soapbox: x', [soapbox, party])).toEqual([
      ['emoji', 'soapbox', soapbox.image],
    ]);
  });
});
