/**
 * @stufftr/web - <str-post-view> Web Component
 *
 * A universal viewer for displaying Nostr events.
 * Supports multi-event posts: a primary event (e.g. kind 1) with linked
 * secondary events (e.g. kind 30078 NIP-78 structured data) shown as one post.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import {
  mentionedPubkeys,
  mentionRelayHints,
  tokenizeNoteContent,
} from '@stufftr/core/nostr/noteContent';
import {
  applyUpdateCommentsToEvent,
  eventEditors,
  suggestedUpdates,
} from '@stufftr/manifest/eventUpdates';
import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  authorDisplayName,
  fetchLinkedEvents,
  manifestForEvents,
  truncatePubkey,
} from '@stufftr/posts';
import type { NostrProfile } from '@stufftr/signer';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { baseStyles, NostrPostElement } from './baseComponent';
import { ensurePluginsForManifest } from './pluginAutoLoad';
import '@stufftr/local/web/spaces';
import { noteTextStyles } from './noteTextStyles';
import { renderPostMenu } from './postMenu';
import type { PostMenuMessages } from './postMenuMessages';
import {
  type EventManifest,
  fetchManifestForEvent,
  fetchProfile,
  fetchProfiles,
  getPublicKey,
} from './signer';
import { renderEventActions } from './viewActions';
import { DEFAULT_NOSTR_LINK_BASE, renderNoteContent } from './viewContent';
import {
  DEFAULT_EDIT_MESSAGES,
  type EditMessages,
  type EditState,
  renderEditButton,
  renderInlineComposer,
} from './viewEdit';
import {
  hasStructuredContentMappings,
  renderLinkedEvents,
  renderManifestEventData,
} from './viewLinked';
import {
  DEFAULT_RAW_DATA_MESSAGES,
  type RawDataMessages,
  renderManifestNote,
  renderRawData,
} from './viewRawData';
import { postRoleView } from './viewRoles';
import { DEFAULT_SOURCE_MESSAGES, renderSource, type SourceMessages } from './viewSource';
import { viewStyle } from './viewStyle';
import {
  DEFAULT_SUGGESTION_MESSAGES,
  renderSuggestions,
  type SuggestionMessages,
} from './viewSuggestions';
import { renderTagPlugins } from './viewTagPlugins';
import { renderUpdateComments } from './viewUpdates';

/** Event type that can be either unsigned or signed — re-exported from core for convenience */
export type { DisplayableEvent } from '@stufftr/core/nostr/event';

/**
 * View Web Component for displaying Nostr events
 *
 * @example
 * ```html
 * <str-post-view></str-post-view>
 * <script>
 *   const view = document.querySelector('str-post-view');
 *   view.event = myNostrEvent;
 * </script>
 * ```
 */
@customElement('str-post-view')
export class NostrPostView extends NostrPostElement {
  static styles = [baseStyles, noteTextStyles, viewStyle];

  @property({ type: Object })
  event?: DisplayableEvent;

  @property({ type: Object })
  manifest?: NostrPostManifest;

  /** Linked events that are part of this multi-event post (e.g. NIP-78 data) */
  @property({ type: Array })
  linkedEvents?: DisplayableEvent[];

  /** Interaction events related to the primary event (e.g. kind 1 update comments). */
  @property({ type: Array, attribute: false })
  interactionEvents?: DisplayableEvent[];

  /**
   * When true, shows an "Edit" button on posts.
   * For addressable events (kinds 30000–39999) it opens an inline composer that
   * publishes a replacement event (NIP-33 overwrite).
   * For kind-1 events it opens an inline composer that, on submit, publishes a
   * kind-1 update-comment reply (`update:{fieldId}:{value}` per changed field)
   * so the change is applied locally while remaining visible as a plain comment
   * in other clients.
   * Clicking always dispatches `str-post-edit-request` (cancelable) with
   * `{ event, dTag }`. Call `preventDefault()` to suppress the inline composer
   * and handle editing yourself.
   */
  @property({ type: Boolean })
  editable?: boolean;

  @state()
  private _showInlineComposer = false;

  @state()
  private _editPubkey?: string;

  /** Others' suggested changes the viewer shows applied (update comment ids), on this page only */
  @state()
  private _accepted: ReadonlySet<string> = new Set();

  private _toggleSuggestion(id: string) {
    const accepted = new Set(this._accepted);
    if (!accepted.delete(id)) accepted.add(id);
    this._accepted = accepted;
  }

  /** Show the collapsed "All data" section (kind, author, ID, time, all tags, content) */
  @property({ type: Boolean, attribute: 'show-tags' })
  showTags?: boolean;

  /** Same as showTags */
  @property({ type: Boolean, attribute: 'show-kind' })
  showKind?: boolean;

  /** Overrides for the "All data" section's and the edit form's text (e.g. translations) */
  @property({ attribute: false })
  messages?: Partial<RawDataMessages & EditMessages & SuggestionMessages & SourceMessages>;

  /** Base URL that `nostr:` references in the text link to; the NIP-19 entity is appended */
  @property({ attribute: 'nostr-link-base' })
  nostrLinkBase = DEFAULT_NOSTR_LINK_BASE;

  /** Field IDs to exclude from the rendered view */
  /**
   * People whose update comments apply besides the author and the people the event names as
   * organizers (e.g. the maintainer of the calendar it's shown from)
   */
  @property({ type: Array, attribute: false })
  trustedEditors?: string[];

  @property({ type: Array, attribute: 'exclude-fields' })
  excludeFields?: string[];

  /** Without the "⋯" menu (copy npub, naddr/nevent, JSON; raw data) in the header */
  @property({ type: Boolean, attribute: 'hide-menu' })
  hideMenu?: boolean;

  /** Overrides of the "⋯" menu's text (e.g. translations) */
  @property({ attribute: false })
  menuMessages?: Partial<PostMenuMessages>;

  /** Manifest resolved via auto-fetch from NIP-78 `a` tag */
  @state()
  private _resolvedManifest?: NostrPostManifest;

  /** Linked events fetched from relays */
  @state()
  private _fetchedLinkedEvents?: DisplayableEvent[];

  /** The event we last looked up the manifest for */
  private _lastManifestLookup?: string;

  /** Set when the manifest is another author's with the event's manifest id: said in the view */
  @state()
  private _manifestSource?: EventManifest;

  /** The event and manifest whose linked events were fetched */
  private _lastFetchedLinkedId?: string;

  /** Track which pubkey we've fetched profile data for */
  private _lastFetchedProfilePubkey?: string;

  @state()
  private _authorProfile?: NostrProfile;

  /** Profiles of pubkeys mentioned in the text (`nostr:npub…`) */
  @state()
  private _mentionProfiles = new Map<string, NostrProfile>();

  constructor() {
    super();
    this.showTags = false;
    this.showKind = false;
  }

  /**
   * The effective manifest: explicit prop takes priority, then auto-fetched.
   */
  private get effectiveManifest(): NostrPostManifest | undefined {
    return this.manifest ?? this._resolvedManifest ?? STANDARD_KIND1_POST_MANIFEST;
  }

  /**
   * All linked events: explicit prop takes priority, then auto-fetched.
   */
  private get allLinkedEvents(): DisplayableEvent[] {
    return this.linkedEvents ?? this._fetchedLinkedEvents ?? [];
  }

  updated(changedProperties: Map<string, unknown>) {
    super.updated(changedProperties);

    if ((changedProperties.has('event') || changedProperties.has('manifest')) && this.event) {
      // Auto-fetch manifest when no explicit manifest is set
      if (!this.manifest) {
        this._tryFetchManifest();
      }
      void this._ensureManifestPlugins();
      // Auto-fetch linked events when manifest has multiple kinds
      if (!this.linkedEvents) {
        this._tryFetchLinkedEvents();
      }
      this._tryFetchAuthorProfile();
      void this._fetchMentionProfiles();
    }
  }

  connectedCallback(): void {
    super.connectedCallback();
    void this._ensureManifestPlugins();
  }

  private async _ensureManifestPlugins() {
    await ensurePluginsForManifest(this.effectiveManifest);
    this.requestUpdate();
  }

  private async _tryFetchAuthorProfile() {
    if (!this.event?.pubkey) return;

    const pubkey = this.event.pubkey;
    if (this._lastFetchedProfilePubkey === pubkey) return;
    this._lastFetchedProfilePubkey = pubkey;

    const profile = await fetchProfile(pubkey);
    if (this.event?.pubkey === pubkey) this._authorProfile = profile;
  }

  private async _fetchMentionProfiles() {
    const event = this.event;
    const tokens = event ? tokenizeNoteContent(event.content) : [];
    const pubkeys = mentionedPubkeys(tokens);
    if (pubkeys.length === 0) return;
    const profiles = await fetchProfiles(pubkeys, { hints: mentionRelayHints(tokens) });
    if (this.event === event) this._mentionProfiles = profiles;
  }

  /**
   * The manifest the event was made with: its `a` address, else by its manifest label
   * (the author's own, then another author's, only when it fits the event)
   */
  private async _tryFetchManifest() {
    const event = this.event;
    if (!event) return;
    const key = event.id ?? JSON.stringify(event.tags);
    if (this._lastManifestLookup === key) return;
    this._lastManifestLookup = key;
    try {
      const found = await fetchManifestForEvent(event);
      if (this.event !== event || !found) return;
      this._resolvedManifest = found.manifest;
      this._manifestSource = found.source === 'other' ? found : undefined;
    } catch (err) {
      console.warn('Failed to auto-fetch manifest from relay:', err);
    }
  }

  /**
   * Auto-fetch linked events (e.g. NIP-78 data) that reference this event.
   * Only fetches when the manifest specifies multiple kinds.
   */
  private async _tryFetchLinkedEvents() {
    const { event, effectiveManifest: manifest } = this;
    const key = `${event?.id}:${manifest?.id}`;
    if (!event || !manifest || this._lastFetchedLinkedId === key) return;
    this._lastFetchedLinkedId = key;
    const linked = await fetchLinkedEvents(event, manifest);
    if (linked.length > 0 && this.event === event) this._fetchedLinkedEvents = linked;
  }

  /**
   * Format timestamp to readable date
   */
  private formatTimestamp(timestamp: number): string {
    return new Date(timestamp * 1000).toLocaleString();
  }

  private authorDisplayName(pubkey: string): string {
    return authorDisplayName(this._authorProfile, pubkey);
  }

  private handleEditRequest(event: DisplayableEvent) {
    const dTag = event.tags.find((t: string[]) => t[0] === 'd')?.[1];
    const dispatched = this.dispatchCustomEvent(
      'str-post-edit-request',
      { event, dTag },
      { cancelable: true }
    );
    if (!dispatched.defaultPrevented) {
      const opening = !this._showInlineComposer;
      this._showInlineComposer = opening;
      // The author republishes an addressable event; others' edits are update comments
      if (opening && this._editPubkey === undefined) {
        void getPublicKey().then(
          (pk) => {
            this._editPubkey = pk;
          },
          () => {
            this._editPubkey = '';
          }
        );
      }
    }
  }

  private get editState(): EditState {
    return {
      showInlineComposer: this._showInlineComposer,
      editPubkey: this._editPubkey,
      effectiveManifest: this.effectiveManifest,
      onComposerClose: () => {
        this._showInlineComposer = false;
      },
      onError: (message) => this.showError(message),
      messages: { ...DEFAULT_EDIT_MESSAGES, ...this.messages },
    };
  }

  render() {
    if (!this.event) {
      return html`<div class="error">
        No event provided. Please set the event property.
      </div>`;
    }

    const event = applyUpdateCommentsToEvent(
      this.event,
      this.effectiveManifest,
      this.interactionEvents,
      this.trustedEditors,
      this._accepted
    );
    const { kind, created_at, pubkey } = event;
    // Role lines (`Tasted at: nostr:naddr1…`) show as rows, not in the text
    const manifest = manifestForEvents(this.effectiveManifest, [event, ...this.allLinkedEvents]);
    const roles = postRoleView(event, manifest);
    const { text: content, rows: roleRows, tags } = roles;
    const showTechnicalMeta = Boolean(this.showKind || this.showTags);
    const manifestRenderedData = renderManifestEventData(event, manifest);
    const shouldUseManifestRendering =
      hasStructuredContentMappings(event, this.effectiveManifest) && Boolean(manifestRenderedData);
    const tokens = tokenizeNoteContent(content, tags);

    return html`
      <div class="view str-card str-outlined" part="card">
        <div class="view-header" part="header">
          ${this.showKind ? html`<span class="str-badge str-primary" part="badge">Kind ${kind}</span>` : ''}
          ${
            this._authorProfile?.picture
              ? html`
                <img
                  class="view-avatar str-avatar"
                  part="avatar"
                  src=${this._authorProfile.picture}
                  alt="Author avatar"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                />
              `
              : ''
          }
          <span class="view-author" title=${pubkey}>${this.authorDisplayName(pubkey)}</span>
          ${
            showTechnicalMeta
              ? html`<span class="view-pubkey" title=${pubkey}>${truncatePubkey(pubkey)}</span>`
              : ''
          }
          <span class="view-timestamp"
            >${this.formatTimestamp(created_at)}</span
          >
          <str-post-private .event=${event}></str-post-private>
          ${renderEventActions(event, this.effectiveManifest)}
          ${this.hideMenu ? '' : renderPostMenu(event, this.menuMessages)}
        </div>

        <div class="view-content" part="content">
          ${
            shouldUseManifestRendering
              ? manifestRenderedData
              : renderTagPlugins({
                  kind,
                  manifest,
                  tags,
                  tokens,
                  excludeFields: [...(this.excludeFields ?? []), ...roles.fields],
                  author: pubkey,
                  text: content,
                  content: content
                    ? renderNoteContent(tokens, {
                        nostrLinkBase: this.nostrLinkBase,
                        profiles: this._mentionProfiles,
                        author: pubkey,
                      })
                    : nothing,
                })
          } ${roleRows}
          ${renderSource(tags, { ...DEFAULT_SOURCE_MESSAGES, ...this.messages })}
        </div>
        ${this.manifest ? nothing : renderManifestNote(this._manifestSource, { ...DEFAULT_RAW_DATA_MESSAGES, ...this.messages })}

        ${renderLinkedEvents(this.allLinkedEvents, manifest)}
        ${renderUpdateComments(
          this.interactionEvents,
          eventEditors(this.event, this.trustedEditors)
        )}
        ${renderSuggestions(
          suggestedUpdates(this.event, this.interactionEvents, this.trustedEditors),
          {
            accepted: this._accepted,
            onToggle: (id) => this._toggleSuggestion(id),
            messages: { ...DEFAULT_SUGGESTION_MESSAGES, ...this.messages },
          }
        )}
        ${showTechnicalMeta ? renderRawData(event, { ...DEFAULT_RAW_DATA_MESSAGES, ...this.messages }) : ''}
        ${renderEditButton(event, this.editable, this._showInlineComposer, (ev) => this.handleEditRequest(ev), { ...DEFAULT_EDIT_MESSAGES, ...this.messages })}
        ${renderInlineComposer(event, this.editState)}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-view': NostrPostView;
  }
}
