/**
 * @stufftr/core/nostr/customEmoji - Custom emoji (NIP-30): `:shortcode:` in a text, and an
 * `emoji` tag with the picture's address for each
 */

import { webUrl } from '../helpers/url';

export interface CustomEmoji {
  /** Without colons, e.g. `soapbox` */
  shortcode: string;
  /** The picture's address */
  image: string;
}

const SHORTCODE = /^[\w-]+$/;
const IN_TEXT = /:([\w-]+):/g;

/** The custom emoji in an event's (or a list's) tags, each shortcode once: the first counts */
export const customEmojiIn = (tags: readonly (readonly string[])[]): CustomEmoji[] => {
  const found = new Map<string, CustomEmoji>();
  for (const [name, shortcode = '', address] of tags) {
    const image = webUrl(address);
    if (name !== 'emoji' || !image || !SHORTCODE.test(shortcode) || found.has(shortcode)) continue;
    found.set(shortcode, { shortcode, image });
  }
  return [...found.values()];
};

/** A text as its parts: plain text, and the emoji of `known` in it */
export const splitCustomEmoji = (
  text: string,
  known: readonly CustomEmoji[]
): (string | CustomEmoji)[] => {
  const byShortcode = new Map(known.map((emoji) => [emoji.shortcode, emoji]));
  const parts: (string | CustomEmoji)[] = [];
  let from = 0;
  IN_TEXT.lastIndex = 0;
  for (let match = IN_TEXT.exec(text); match; match = IN_TEXT.exec(text)) {
    const emoji = byShortcode.get(match[1] as string);
    if (!emoji) {
      // Its last colon may start the next one: `10:30:soapbox:`
      IN_TEXT.lastIndex -= 1;
      continue;
    }
    if (match.index > from) parts.push(text.slice(from, match.index));
    parts.push(emoji);
    from = IN_TEXT.lastIndex;
  }
  return from < text.length ? [...parts, text.slice(from)] : parts;
};

/** The `emoji` tags a text needs: one for each of `known` in it */
export const customEmojiTags = (text: string, known: readonly CustomEmoji[]): string[][] => {
  const used = splitCustomEmoji(text, known).filter((part) => typeof part !== 'string');
  return [...new Set(used)].map(({ shortcode, image }) => ['emoji', shortcode, image]);
};
