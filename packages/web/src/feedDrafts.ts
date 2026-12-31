/**
 * The reader's own drafts among a list's posts (#980): `<str-post-feed>` adds them when it draws,
 * marked, with what unfinished ones lack above the list, and can show only them. The outbox they
 * are kept in loads with the first list.
 */

import { buildThreads, mergeUniqueEventsById } from '@stufftr/posts';
import type { DraftPost, ListedDrafts } from '@stufftr/posts/browser';
import { type FetchFilter, getPublicKey, type SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import type { FeedMessages } from './feedMessages';

// Loaded with the first list: the drafts' logic, which draws nothing
let drafts: typeof import('@stufftr/posts/browser') | undefined;

/** The draft an event stands for, if it is one */
export const draftOf = (event: Pick<SignedEvent, 'id'>): DraftPost | undefined =>
  drafts?.draftOfEvent(event.id);

/** Follows the drafts for a list; returns the stop */
export function followDrafts(list: { requestUpdate(): void }): () => void {
  let stop: (() => void) | undefined;
  let isOver = false;
  void Promise.all([
    import('@stufftr/posts/browser'),
    import('@stufftr/render/draftType'),
    import('./postDraft'),
  ]).then(([loaded, { loadDraftType }]) => {
    drafts = loaded;
    if (!isOver) stop = loaded.followDraftPosts(loadDraftType, () => list.requestUpdate());
  });
  return () => {
    isOver = true;
    stop?.();
  };
}

/** What a list with drafts reads of itself */
export interface DraftsList {
  events: SignedEvent[];
  interactionEvents: SignedEvent[];
  /** What it asked the relays for */
  _filters?: FetchFilter[];
  /** Its posts among events (`resolveFeed`) */
  _posts?: (events: readonly SignedEvent[]) => SignedEvent[];
  itemFilter?: (event: SignedEvent) => boolean;
  /** The reader wants to see only their drafts */
  _onlyDrafts: boolean;
}

/** The list's threads with the drafts that belong in it (without any until they have loaded) */
export const threadsWithDrafts = (list: DraftsList): ListedDrafts =>
  drafts?.draftsInFeed({ ...listOf(list), isOnlyDrafts: list._onlyDrafts }) ?? {
    threads: buildThreads(list.events, list.interactionEvents),
    unfinished: [],
    count: 0,
  };

const listOf = ({
  events,
  interactionEvents,
  _filters: filters,
  _posts: posts,
  itemFilter,
}: DraftsList) => ({
  events,
  interactionEvents,
  ...(filters ? { filters } : {}),
  ...(itemFilter ? { itemFilter } : {}),
  ...(posts ? { posts } : {}),
});

/** Shows what a draft's form in the list published (another post's is left alone) */
export function takePublishedDraft(list: DraftsList, e: Event): void {
  const isDraft = (node: EventTarget) => (node as Partial<Element>).localName === 'str-post-draft';
  const { events } = (e as CustomEvent<{ events?: SignedEvent[] }>).detail;
  if (events && e.composedPath().some(isDraft))
    list.events = mergeUniqueEventsById(list.events, events);
}

/** Above the list: "My drafts" (only them, or all) and the unfinished ones; before it is
 * known whose they are, a button that asks the signer */
export const draftsPart = (
  list: DraftsList,
  { unfinished, count }: ListedDrafts,
  m: FeedMessages
): TemplateResult | typeof nothing =>
  count === 0
    ? drafts?.hasHiddenDrafts()
      ? html`<div class="drafts">
          <button type="button" class="str-chip" part="button" @click=${() => void getPublicKey().catch(() => undefined)}>
            ${m.showMyDrafts}
          </button>
        </div>`
      : nothing
    : html`<div class="drafts">
        <button
          type="button"
          class="str-chip"
          part="button"
          aria-pressed=${list._onlyDrafts ? 'true' : 'false'}
          @click=${() => {
            list._onlyDrafts = !list._onlyDrafts;
          }}
        >
          ${m.myDrafts(count)}
        </button>
        ${unfinished.map((draft) => html`<str-post-draft .draft=${draft}></str-post-draft>`)}
      </div>`;
