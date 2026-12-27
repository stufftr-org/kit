/**
 * @stufftr/core/nostr - The label of a post drafted with AI and checked by its author (ADR-0029):
 * a NIP-32 self-label, so relays can be asked for it (`#l`) and other clients can read it
 */

const AI_LABEL_NAMESPACE = 'stufftr.ai';
const AI_DRAFT_LABEL = 'ai-draft';

/** The tags a post filled in with AI gets */
export const AI_DRAFT_TAGS: readonly [string, ...string[]][] = [
  ['L', AI_LABEL_NAMESPACE],
  ['l', AI_DRAFT_LABEL, AI_LABEL_NAMESPACE],
];

/** Whether a post says it was drafted with AI */
export const isAiDraft = (event: { readonly tags: readonly (readonly string[])[] }): boolean =>
  event.tags.some(
    (tag) => tag[0] === 'l' && tag[1] === AI_DRAFT_LABEL && tag[2] === AI_LABEL_NAMESPACE
  );
