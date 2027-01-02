/**
 * @stufftr/web - <str-post-feed>: a list of Nostr events, with removable filters (#700)
 */

import { newestEvery } from '@stufftr/core/helpers/newestEvery';
import type { Envelope } from '@stufftr/manifest/envelope';
import type { ListPlace, PostFilter } from '@stufftr/manifest/listFilters';
import type { ListScope, ScopeOverride } from '@stufftr/manifest/listScope';
import { fetchManifestByATag } from '@stufftr/manifest/lookup';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  asksForSomething,
  buildInteractionLoadKey,
  buildReplyTarget,
  DEFAULT_COMMENT_MANIFEST,
  DEFAULT_REACTION_OPTIONS,
  displayNameForPubkey,
  type FeedQuery,
  feedFilters,
  fetchFeedEvents,
  fetchFeedInteractions,
  type ReplyTarget,
  resolveFeed,
} from '@stufftr/posts';
import {
  type FetchFilter,
  type NostrProfile,
  type PeopleSource,
  parsePeople,
} from '@stufftr/signer';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { baseStyles, NostrPostElement } from './baseComponent';
import { renderEventActions } from './feedActions';
import { handleCommentPublished as handleCommentPublishedDetail } from './feedComments';
import { draftsPart, followDrafts, takePublishedDraft, threadsWithDrafts } from './feedDrafts';
import { DEFAULT_FEED_MESSAGES, type FeedMessages } from './feedMessages';
import { reactInFeed } from './feedReactions';
import { feedStyle } from './feedStyle';
import { type FeedLayout, type FeedThreadContext, renderFeedThread } from './feedThread';
import type { ScopeChangeDetail } from './listFilters';
import type { ListFiltersMessages } from './listFiltersMessages';
import { effectiveScope, listLabel, scopeBar, scopedEvents } from './listScopeBar';
import type { PostMenuMessages } from './postMenuMessages';
import type { SignedEvent } from './signer';
import './render/postElement';

/** <str-post-feed> properties that change what it loads */
export const FEED_LOAD_PROPERTIES = [
  'authors',
  'kinds',
  'ids',
  'limit',
  'since',
  'until',
  'search',
  'relays',
  'manifest',
  '_resolved',
  'filterTags',
  'tagFilters',
  'filters',
  'within',
  'place',
  'replies',
  'commentsEnabled',
  'reactionsEnabled',
];

/** What the reader can add to a feed's filters */
const FEED_SCOPE = ['authors', 'area', 'topic', 'postType'] as const;

@customElement('str-post-feed')
export class NostrPostFeed extends NostrPostElement {
  static override styles = [baseStyles, feedStyle];

  /** Pubkeys, or addresses of lists of people (`30000:…`): their union (#326) */
  @property({ converter: parsePeople }) authors?: PeopleSource;

  @property({ type: Array }) kinds?: number[];

  @property({ type: Array }) ids?: string[];

  @property({ type: Number }) since?: number;

  @property({ type: Number }) until?: number;

  @property({ type: String }) search?: string;

  @property({ type: Number }) limit?: number;

  /** Relay URLs to read from. Default: the authors' NIP-65 relays (up to 10 authors) plus defaults */
  @property({ type: Array }) relays?: string[];

  @property({ type: Object }) manifest?: NostrPostManifest;
  /** What `manifestRef` names, apart from `manifest`, so a changed one is read again (#786) */
  @state() _resolved?: NostrPostManifest;

  /** Post types as written (envelopes): drawn for posts that name them; `manifestRef` wins */
  @property({ attribute: false }) envelope?: Envelope | readonly Envelope[];

  /** The post type its posts are drawn with, by address or registered id (`registerManifestAt`) */
  @property({ type: String, attribute: 'manifest-ref' }) manifestRef?: string;

  @property({ type: Boolean, attribute: 'show-kind' }) showKind?: boolean;

  /** Show each post's collapsed "All data" section */
  @property({ type: Boolean, attribute: 'show-tags' }) showTags?: boolean;

  @property({ type: Boolean, attribute: 'comments-enabled' }) commentsEnabled?: boolean;

  /** Answers to posts that aren't in the feed too (#1100); those to its posts are under them */
  @property({ type: Boolean }) replies?: boolean;

  @property({ type: Boolean, attribute: 'reactions-enabled' }) reactionsEnabled?: boolean;

  /** The reply box's post type: an envelope is drawn as written, a flat manifest by its id */
  @property({ type: Object, attribute: false }) commentManifest?: NostrPostManifest | Envelope;

  @property({ type: Array, attribute: false }) reactionOptions?: string[];

  @property({ type: String, attribute: 'filter-tags' }) filterTags?: string;

  @state() events: SignedEvent[] = [];
  /** What the shown posts were asked for with: the reader's drafts that match are added (#980) */
  _filters?: FetchFilter[];
  /** Its posts among events: relays can't check everything (a place, #1028; answers, #1100) */
  _posts?: (events: readonly SignedEvent[]) => SignedEvent[];
  @state() _onlyDrafts = false;
  private _stopDrafts?: () => void;

  /** Authors' NIP-65 relays plus defaults, used for reading when `relays` isn't set */
  private authorRelays?: string[];

  @state() private isLoading = false;

  @state() interactionEvents: SignedEvent[] = [];

  @state() private activeReplyTarget?: ReplyTarget;

  @state() private reactionPendingKey?: string;

  @state() private statusMessage?: string;

  @state() private statusTone: 'info' | 'error' = 'info';

  @state() private profileMap: Record<string, NostrProfile> = {};

  private interactionLoadKey = '';

  /** Counts loads, so a slower earlier load doesn't overwrite a later one */
  private _loadCount = 0;

  @property({ type: Object })
  tagFilters?: Record<string, string[]>;
  /** What holds for all of its filters: its post type, what its posts link to (#1028) */
  @property({ attribute: false }) within?: PostFilter;
  /** Only posts around a place, or naming it */
  @property({ type: Object }) place?: ListPlace;

  /** Removable filters (#700): the bar, the manifest's lock and the host app's */
  @property({ type: Boolean, attribute: 'filter-bar' }) filterBar = false;
  /** The list's heading */
  @property() label?: string;
  /** A rule of the list's own an event must pass too, e.g. a wiki entity list's role */
  @property({ attribute: false }) itemFilter?: (event: SignedEvent) => boolean;
  @property({ attribute: false }) lockFilters?: unknown;
  @property({ attribute: false }) hostLockFilters?: unknown;
  @property({ attribute: false }) filterMessages?: Partial<ListFiltersMessages>;
  @property({ type: Boolean, attribute: false }) spamFilter = false;
  @state() _override?: ScopeOverride;
  @state() _spamOff = false;

  /** The filters and place of its properties, which the reader may change */
  private get _ownScope(): ListScope {
    return { filters: feedFilters(this), ...(this.place ? { place: this.place } : {}) };
  }

  /** What the feed loads: with the reader's changes */
  private get _query(): FeedQuery {
    const { within, ids, kinds, search, limit, since, until, replies } = this;
    const manifest = this.manifest ?? this._resolved;
    const { filters, place } = effectiveScope(this, this._ownScope);
    return { filters, place, within, ids, kinds, manifest, search, limit, since, until, replies };
  }

  @property({ type: Array, attribute: 'exclude-fields' })
  excludeFields?: string[];

  /** When true, shows an Edit button on addressable events (30000-39999). */
  @property({ type: Boolean })
  editable?: boolean;

  /** Posts without their "⋯" menu (copy npub, naddr/nevent, JSON; raw data) */
  @property({ type: Boolean, attribute: 'hide-menu' })
  hideMenu?: boolean;

  /** Overrides of the posts' "⋯" menu text (e.g. translations) */
  @property({ attribute: false })
  menuMessages?: Partial<PostMenuMessages>;

  /**
   * Nostr filters, of which a post matches any (#1028), with `$list` and our keys (`PostFilter`);
   * instead of `authors`, `tagFilters` and `filterTags`, which are one filter
   */
  @property({ type: Array })
  filters?: readonly PostFilter[];

  /**
   * How the posts are laid out, instead of one under another: e.g. @stufftr/calendar's agenda
   * puts them under day headings. Gets the threads and what renders one (`renderFeedThread`)
   */
  @property({ attribute: false })
  layout?: FeedLayout;

  /**
   * Whose update comments apply to every post besides its author and the editors it names, e.g.
   * the maintainer of a calendar shown
   */
  @property({ type: Array, attribute: false })
  trustedEditors?: string[];
  /** `false`: relays the posts' post types name aren't used (`StrPost`'s `manifestRelays`) */
  @property({ attribute: false }) manifestRelays?: boolean;

  @property({ type: Object, attribute: false })
  messages?: Partial<FeedMessages>;

  private get _m(): FeedMessages {
    return { ...DEFAULT_FEED_MESSAGES, ...this.messages };
  }

  constructor() {
    super();
    this.showKind = false;
    this.showTags = false;
    this.commentsEnabled = true;
    this.reactionsEnabled = true;
    this.commentManifest = DEFAULT_COMMENT_MANIFEST;
    this.reactionOptions = [...DEFAULT_REACTION_OPTIONS];
  }

  override async connectedCallback() {
    super.connectedCallback();
    this._stopDrafts = followDrafts(this);
    // Wait for initial render, then check if we should load
    await this.updateComplete;
    if (this.shouldLoad()) this.loadEvents();
  }

  override disconnectedCallback() {
    this._stopDrafts?.();
    super.disconnectedCallback();
  }

  override updated(changedProperties: Map<string, unknown>) {
    if (FEED_LOAD_PROPERTIES.some((name) => changedProperties.has(name)) && this.shouldLoad()) {
      this.loadEvents();
    }

    if (changedProperties.has('manifestRef') || changedProperties.has('manifest'))
      void this._resolveManifestRef();
  }

  private async _resolveManifestRef() {
    const { manifest, manifestRef: ref, relays } = this;
    // An explicit manifest wins
    const stored =
      ref && !manifest ? await fetchManifestByATag(ref, relays).catch(() => undefined) : undefined;
    // An answer for an earlier one is dropped
    if (ref === this.manifestRef) this._resolved = stored?.manifest;
  }

  private shouldLoad(): boolean {
    return asksForSomething(this._query);
  }

  /** Relays to read from: explicit `relays`, else the authors' relays (see loadEvents) */
  private get readRelays(): string[] | undefined {
    return this.relays ?? this.authorRelays;
  }

  private scheduleInteractionsAndProfiles(events: SignedEvent[]) {
    const nextKey = buildInteractionLoadKey(events);
    if (!nextKey || nextKey === this.interactionLoadKey) return;

    this.interactionLoadKey = nextKey;
    void this.loadInteractionsAndProfiles(events);
  }

  /**
   * Shows a load's events. Comments, reactions and profiles load once the load is `final`: not
   * again on every partial update, which with hundreds of events (an agenda) floods the relays
   */
  private _showEvents(load: number, events: SignedEvent[], final = true): boolean {
    if (load !== this._loadCount) return false;
    if (this.isLoading) {
      this.interactionEvents = [];
      this.interactionLoadKey = '';
    }
    this.events = scopedEvents(this, events).filter((event) => this.itemFilter?.(event) ?? true);
    this.isLoading = false;
    if (final) this.scheduleInteractionsAndProfiles(events);
    return true;
  }

  private async loadEvents() {
    const load = ++this._loadCount;
    this.isLoading = true;

    try {
      const { relays } = this;
      const onChange = () => load === this._loadCount && void this.loadEvents();
      const { filters, posts, authors } = await resolveFeed(this._query, { relays, onChange });
      if (load !== this._loadCount) return;
      this._posts = posts;
      this._filters = filters;
      // Lists with nothing on them: nothing, not everything
      if (filters.length === 0) {
        this._showEvents(load, []);
        return;
      }
      // Partial updates at most every 300 ms: each one renders every event again
      const partial = newestEvery(300, (found: SignedEvent[]) =>
        this._showEvents(load, found, false)
      );
      const { events, readRelays } = await fetchFeedEvents(filters, {
        relays: this.relays,
        authors,
        posts,
        onUpdate: partial.update,
      });

      // Final deduped list, in case it differs from the progressive updates
      if (load === this._loadCount) this.authorRelays = readRelays;
      // A partial update still waiting would replace the final list
      partial.drop();
      this._showEvents(load, events);
    } catch (error) {
      console.error('Failed to load events:', error);
      this._showEvents(load, []);
    }
  }

  private displayName(pubkey: string): string {
    return displayNameForPubkey(this.profileMap, pubkey);
  }

  private async loadInteractionsAndProfiles(events: SignedEvent[]) {
    const key = this.interactionLoadKey;
    const loaded = await fetchFeedInteractions(events, {
      comments: this.commentsEnabled,
      reactions: this.reactionsEnabled,
      relays: this.readRelays,
      known: this.interactionEvents,
      shown: this.events,
      profiles: this.profileMap,
    });
    // Other events are shown by now: theirs are on the way (#786)
    if (key !== this.interactionLoadKey) return;
    this.interactionEvents = loaded.interactionEvents;
    this.profileMap = { ...this.profileMap, ...loaded.profileMap };
  }

  private showStatus(message: string, tone: 'info' | 'error' = 'info') {
    this.statusMessage = message;
    this.statusTone = tone;
  }

  private publishReaction(event: SignedEvent, reaction: string) {
    const { relays, interactionEvents, profileMap } = this;
    return reactInFeed(
      { event, reaction, relays, interactionEvents, profileMap },
      {
        pending: (key) => (this.reactionPendingKey = key),
        status: (message, tone) => this.showStatus(message, tone),
        error: (message) => this.showError(message),
        published: (result) => {
          this.interactionEvents = result.interactionEvents;
          this.profileMap = result.profileMap;
          this.dispatchCustomEvent('str-post-interaction-published', result.signedEvent);
        },
      }
    );
  }

  private openReplyComposer(event: SignedEvent, rootEvent?: SignedEvent) {
    this.activeReplyTarget = buildReplyTarget(event, rootEvent);
  }

  private handleCommentPublished(event: Event) {
    void handleCommentPublishedDetail({
      detail: (event as CustomEvent).detail,
      interactionEvents: this.interactionEvents,
      profileMap: this.profileMap,
      relays: this.relays,
    }).then(({ publishedEvents, interactionEvents, profileMap }) => {
      if (publishedEvents.length === 0) return;

      this.interactionEvents = interactionEvents;
      this.profileMap = profileMap;
      this.activeReplyTarget = undefined;
      this.dispatchCustomEvent('str-post-interaction-published', publishedEvents);
      this.showStatus(`Published ${publishedEvents.length} comment event(s).`);
    });
  }

  private renderEventActions(event: SignedEvent, rootEvent?: SignedEvent) {
    return renderEventActions({
      commentsEnabled: this.commentsEnabled,
      reactionsEnabled: this.reactionsEnabled,
      reactionOptions: this.reactionOptions,
      pendingKey: this.reactionPendingKey,
      eventId: event.id,
      onComment: () => this.openReplyComposer(event, rootEvent),
      onReact: (reaction) => this.publishReaction(event, reaction),
    });
  }

  public async refresh(): Promise<void> {
    if (this.shouldLoad()) await this.loadEvents();
  }

  private get _threadContext(): FeedThreadContext {
    return {
      manifest: this.manifest ?? this._resolved,
      envelope: this.envelope,
      postType: this.manifestRef,
      commentManifest: this.commentManifest,
      relays: this.relays,
      excludeFields: this.excludeFields,
      editable: this.editable,
      showKind: this.showKind,
      showTags: this.showTags,
      activeReplyTarget: this.activeReplyTarget,
      sendComment: this._m.sendComment,
      trustedEditors: this.trustedEditors,
      manifestRelays: this.manifestRelays,
      hideMenu: this.hideMenu,
      menuMessages: this.menuMessages,
      displayName: (pubkey) => this.displayName(pubkey),
      renderEventActions: (event, rootEvent) => this.renderEventActions(event, rootEvent),
      onCommentPublished: (event) => this.handleCommentPublished(event),
    };
  }

  /** The reader removed, changed or reset a filter (#700) */
  private _scopeChanged({ override, spamOff }: ScopeChangeDetail) {
    this._override = override;
    this._spamOff = spamOff;
    void this.loadEvents();
  }

  private get _bar() {
    return scopeBar(
      this,
      this._ownScope,
      FEED_SCOPE,
      (detail) => this._scopeChanged(detail),
      this.filterMessages
    );
  }

  override render() {
    const m = this._m;
    // A layout shows its own loading state, keeping the previous posts meanwhile
    if (this.isLoading && !this.layout) {
      return html`${listLabel(this.label)}${this._bar}<div class="feed"><div class="loading str-loading">${m.loading}</div></div>`;
    }

    const listed = threadsWithDrafts(this);
    const { threads } = listed;
    const ctx = this._threadContext;
    const body = this.layout
      ? this.layout(threads, ctx, { loading: this.isLoading })
      : threads.length === 0
        ? html`<div class="empty str-empty">${m.empty}</div>`
        : threads.map((thread) => renderFeedThread(thread, ctx));

    return html`
      ${listLabel(this.label)}${this._bar}
      <div class="feed" @str-post-published=${(e: Event) => takePublishedDraft(this, e)}>
        ${draftsPart(this, listed, m)}
        ${
          this.statusMessage
            ? html`<div class="status str-message str-${this.statusTone}" role="status">${this.statusMessage}</div>`
            : ''
        }
        ${body}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-feed': NostrPostFeed;
  }
}
