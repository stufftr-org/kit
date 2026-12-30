/** User-facing text of <str-emoji-button>, with English defaults; its `messages` overrides any */
export interface EmojiMessages {
  /** The button's accessible name */
  emoji: string;
}

export const DEFAULT_EMOJI_MESSAGES: EmojiMessages = {
  emoji: 'Emoji',
};
