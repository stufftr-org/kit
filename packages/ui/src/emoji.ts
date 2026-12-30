/** Emoji by their shortcodes (`:thumbsup:`), for completions while typing; no UI */

export interface FoundEmoji {
  emoji: string;
  /** Without colons, e.g. `thumbsup` */
  shortcode: string;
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

/** The emoji whose shortcodes fit `query`, the best first. Loads the emoji on first use */
export const findEmoji = async (query: string, limit = 8): Promise<FoundEmoji[]> => {
  if (!SHORTCODE.test(query)) return [];
  const wanted = query.toLowerCase();
  const { emojiData } = await import('./emojiData');
  return emojiData
    .flatMap(({ emoji, shortcodes = [] }) => {
      const [best] = shortcodes
        .flatMap((shortcode) => {
          const place = rank(shortcode, wanted);
          return place === undefined ? [] : { emoji, shortcode, place };
        })
        .sort((a, b) => a.place - b.place);
      return best ?? [];
    })
    .sort((a, b) => a.place - b.place)
    .slice(0, limit)
    .map(({ emoji, shortcode }) => ({ emoji, shortcode }));
};
