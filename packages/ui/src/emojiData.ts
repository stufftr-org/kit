/** The emoji with their English names; the build puts them into this module (`writeEmojiData.mjs`) */

import data from 'emoji-picker-element-data/en/emojibase/data.json';

export interface EmojiDatum {
  emoji: string;
  annotation: string;
  shortcodes?: string[];
  tags?: string[];
}

export const emojiData: readonly EmojiDatum[] = data as readonly EmojiDatum[];
