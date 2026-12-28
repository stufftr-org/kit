/**
 * The reader's own drafts among a list's posts (#980): `<str-post-feed>` adds them when it draws,
 * marked, with what unfinished ones lack above the list, and can show only them. The outbox they
 * are kept in loads with the first list.
 */

import { buildThreads, type FeedThread, isReplyEvent, mergeUniqueEventsById } from '@stufftr/posts';
import type { DraftPost } from '@stufftr/posts/browser';
import { type FetchFilter, getPublicKey, type SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import type { FeedMessages } from './feedMessages';

let drafts: typeof import('./draftTypes') | undefined;

/** The draft an event stands for, if it is one */
export const draftOf = (event: Pick<SignedEvent, 'id'>): DraftPost | undefined =>
  drafts?.draftOfEvent(event.id);

/** Follows the drafts for a list; returns the stop */
export function followDrafts(list: { requestUpdate(): void }): () => void {
  let stop: (() => void) | undefined;
  let isOver = false;
  void Promise.all([import('./draftTypes'), import('./postDraft')]).then(([loaded]) => {
    drafts = loaded;
    if (!isOver) stop = loaded.followDraftPosts(loaded.loadDraftType, () => list.requestUpdate());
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
  _filters?: FetchFilter | FetchFilter[];
  itemFilter?: (event: SignedEvent) => boolean;
  /** The reader wants to see only their drafts */
  _onlyDrafts: boolean;
}

export interface ListedDrafts {
  threads: FeedThread[];
  unfinished: DraftPost[];
  /** How many drafts are in the list */
  count: number;
}

/** The list's threads with the drafts that belong in it, their replies to its posts too */
export function threadsWithDrafts(list: DraftsList): ListedDrafts {
  const { events, interactionEvents, itemFilter, _filters: filters } = list;
  const found = (filters && drafts?.draftsFor(filters)) ?? [];
  const posts = found
    .flatMap(({ event }) => event ?? [])
    .filter((event) => !itemFilter || itemFilter(event));
  const replies = (drafts?.draftsFor({}) ?? [])
    .flatMap(({ event }) => event ?? [])
    .filter(isReplyEvent);
  const all = buildThreads([...events, ...posts], [...interactionEvents, ...replies]);
  const unfinished = found.filter(({ event }) => !event);
  const isOnly = list._onlyDrafts && posts.length + unfinished.length > 0;
  return {
    threads: isOnly ? all.filter(({ root }) => draftOf(root)) : all,
    unfinished,
    count: posts.length + unfinished.length,
  };
}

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
