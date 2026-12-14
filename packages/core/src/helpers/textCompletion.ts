/**
 * @stufftr/core/helpers - Completions while typing (e.g. `@name` mentions)
 *
 * Finds what's being typed after a trigger character at the caret (a name of up to three
 * words), and replaces it with the picked completion. A picked mention can be shown by its name
 * (`@Alice`) while the text keeps what it inserts (`nostr:npub1…`). Pure functions over the
 * text: any editor can use them.
 */

/** The trigger and the text typed after it, before the caret */
export interface CompletionMatch {
  /** Index of the trigger character */
  start: number;
  /** The caret */
  end: number;
  /** What was typed after the trigger */
  query: string;
}

/** Longest query looked at: past it, the user is no longer picking */
const MAX_QUERY = 40;
/** Names have up to this many words (`@Juraj Karpis`) */
const MAX_WORDS = 3;

/**
 * The completion being typed at `caret`: `trigger` at the start of the text or after
 * whitespace or an opening bracket, then up to three words, single spaces between them, up to
 * the caret (a new line or two spaces end it)
 */
export const completionAt = (
  text: string,
  caret: number,
  trigger: string
): CompletionMatch | undefined => {
  const before = text.slice(Math.max(0, caret - MAX_QUERY - 1), caret);
  const start = before.lastIndexOf(trigger);
  if (start < 0) return undefined;
  const query = before.slice(start + trigger.length);
  const words = query.split(' ');
  if (/[^\S ]| {2}|^ /.test(query) || words.length > MAX_WORDS || query.includes(trigger)) {
    return undefined;
  }
  const absolute = caret - before.length + start;
  const previous = absolute > 0 ? text[absolute - 1] : '';
  if (previous && !/[\s([{]/.test(previous)) return undefined;
  return { start: absolute, end: caret, query };
};

/** The text with the match replaced by `insert` and a space, and the caret after them */
export const applyCompletion = (
  text: string,
  match: CompletionMatch,
  insert: string
): { text: string; caret: number } => {
  const after = text.slice(match.end);
  const spaced = after.startsWith(' ') ? insert : `${insert} `;
  return {
    text: text.slice(0, match.start) + spaced + after,
    caret: match.start + spaced.length + (after.startsWith(' ') ? 1 : 0),
  };
};

/** A picked mention as the editor shows it (`@Alice`) and as the text has it (`nostr:npub1…`) */
export interface ShownMention {
  shown: string;
  insert: string;
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The text as the editor shows it: each mention's `insert` as its `shown` name */
export const showMentions = (text: string, mentions: readonly ShownMention[]): string =>
  mentions.reduce((shown, m) => shown.split(m.insert).join(m.shown), text);

/**
 * The text behind what the editor shows: each `shown` name as its `insert`, longest names first
 * (`@Juraj Karpis` before `@Juraj`), and only as a whole name (`@Bobby` isn't `@Bob`)
 */
export const unshowMentions = (shown: string, mentions: readonly ShownMention[]): string =>
  [...mentions]
    .sort((a, b) => b.shown.length - a.shown.length)
    .reduce(
      (text, m) =>
        text.replace(new RegExp(`${escapeRegExp(m.shown)}(?![\\p{L}\\p{N}_])`, 'gu'), m.insert),
      shown
    );

/** How a new mention is shown: `shown`, or with `tag` when another mention is shown so */
export const mentionName = (
  shown: string,
  insert: string,
  mentions: readonly ShownMention[],
  tag: string
): string => {
  const taken = mentions.some((m) => m.shown === shown && m.insert !== insert);
  return taken ? `${shown} (${tag})` : shown;
};
