/** Emoji by their shortcodes (`:thumbsup:`), for completions while typing; no UI */

export interface FoundEmoji {
  emoji: string;
  /** Without colons, e.g. `thumbsup` */
  shortcode: string;
  /** A custom emoji's picture; `emoji` is then its shortcode with colons */
  image?: string;
}

/** An emoji with a picture of its own (NIP-30 on Nostr) */
export interface PictureEmoji {
  /** Without colons */
  shortcode: string;
  /** The picture's address */
  image: string;
}

/** What is typed after a `:`: not a smiley (`:)`), a time or an address */
const SHORTCODE = /^[a-z0-9_+-]{2,}$/i;

/** The shortcode being typed at the end of a text (`Thanks :thu`), without its colon */
export const typedShortcode = (text: string): string | undefined => {
  const typed = /(?:^|[\s([{]):(\S*)$/.exec(text)?.[1];
  return typed && SHORTCODE.test(typed) ? typed : undefined;
};

/** 0: the shortcode itself, 1: it starts so, 2: a word in it does; undefined: neither */
const rank = (shortcode: string, query: string): number | undefined => {
  if (shortcode === query) return 0;
  if (shortcode.startsWith(query)) return 1;
  return shortcode.includes(`_${query}`) ? 2 : undefined;
};

/**
 * The emoji whose shortcodes fit `query`, the best first, and `custom` ones before others that fit
 * as well. Loads the emoji on first use
 */
export const findEmoji = async (
  query: string,
  limit = 8,
  custom: readonly PictureEmoji[] = []
): Promise<FoundEmoji[]> => {
  if (!SHORTCODE.test(query)) return [];
  const wanted = query.toLowerCase();
  const { emojiData } = await import('./emojiData');
  const pictures = custom.flatMap(({ shortcode, image }) => {
    const place = rank(shortcode.toLowerCase(), wanted);
    return place === undefined ? [] : { emoji: `:${shortcode}:`, shortcode, image, place };
  });
  const others = emojiData.flatMap(({ emoji, shortcodes = [] }) => {
    const [best] = shortcodes
      .flatMap((shortcode) => {
        const place = rank(shortcode, wanted);
        return place === undefined ? [] : { emoji, shortcode, place };
      })
      .sort((a, b) => a.place - b.place);
    return best ?? [];
  });
  return [...pictures, ...others]
    .sort((a, b) => a.place - b.place)
    .slice(0, limit)
    .map(({ place: _, ...found }) => found);
};
