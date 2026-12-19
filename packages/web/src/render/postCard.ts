/**
 * <str-post-card>: the frame `StrPost` draws around a post in view mode (#698, Q14): its author and
 * time, the private-space badge, the event's actions and the ⋯ menu in the header; the post's
 * fields (slotted: `StrPost`'s page) and its source; then its linked posts, the update comments
 * applied to it, others' suggested changes, the raw data and the Edit button. The card of
 * <str-post-view>, moved here with its modules (`viewActions`, `postMenu`, `viewLinked`, …).
 *
 * Takes `.event` (as shown, update comments applied) and `.original` (as published: the
 * suggestions and update comments are read from it), `.post` (its post type). Toggling a suggestion
 * fires `str-post-suggestions` (detail `{ accepted }`, the update comments shown applied), so
 * `StrPost` shows the post with them. Parts: `card`, `header`, `avatar`, `badge`, `content`.
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { eventEditors, suggestedUpdates } from '@stufftr/manifest/eventUpdates';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { authorDisplayName, fetchLinkedEvents, truncatePubkey } from '@stufftr/posts';
import type { NostrProfile } from '@stufftr/signer';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { baseStyles, NostrPostElement } from '../baseComponent';
import '@stufftr/local/web/spaces';
import { noteTextStyles } from '../noteTextStyles';
import { renderPostMenu } from '../postMenu';
import type { PostMenuMessages } from '../postMenuMessages';
import { fetchProfile, getPublicKey } from '../signer';
import { renderEventActions } from '../viewActions';
import {
  DEFAULT_EDIT_MESSAGES,
  type EditMessages,
  renderEditButton,
  renderInlineComposer,
} from '../viewEdit';
import { renderLinkedEvents } from '../viewLinked';
import { DEFAULT_RAW_DATA_MESSAGES, type RawDataMessages, renderRawData } from '../viewRawData';
import { DEFAULT_SOURCE_MESSAGES, renderSource, type SourceMessages } from '../viewSource';
import { viewStyle } from '../viewStyle';
import {
  DEFAULT_SUGGESTION_MESSAGES,
  renderSuggestions,
  type SuggestionMessages,
} from '../viewSuggestions';
import { renderUpdateComments } from '../viewUpdates';

/** Fired when the viewer shows others' suggested changes applied, or stops */
export const POST_SUGGESTIONS_EVENT = 'str-post-suggestions';

/** The card's text: the raw data's, the edit form's, the suggestions' and the source line's */
export type PostCardMessages = RawDataMessages & EditMessages & SuggestionMessages & SourceMessages;

@customElement('str-post-card')
export class StrPostCard extends NostrPostElement {
  static override styles = [baseStyles, noteTextStyles, viewStyle];

  /** The event as shown: with the update comments applied */
  @property({ attribute: false }) event?: DisplayableEvent;
  /** The event as published (default: `event`) */
  @property({ attribute: false }) original?: DisplayableEvent;
  @property({ attribute: false }) post?: NostrPostManifest;
  /** Linked events of a multi-event post (default: fetched by the post type's kinds) */
  @property({ attribute: false }) linkedEvents?: DisplayableEvent[];
  /** Replies, reactions and update comments of the event */
  @property({ attribute: false }) interactionEvents?: DisplayableEvent[];
  @property({ attribute: false }) trustedEditors?: string[];
  @property({ type: Boolean }) editable = false;
  /** The raw data ("All data": kind, author, id, time, tags, content) */
  @property({ type: Boolean }) showTags = false;
  /** The kind as a badge, and the raw data */
  @property({ type: Boolean }) showKind = false;
  @property({ type: Boolean }) hideMenu = false;
  @property({ attribute: false }) menuMessages?: Partial<PostMenuMessages>;
  @property({ attribute: false }) messages?: Partial<PostCardMessages>;
  /** The update comments shown applied */
  @property({ attribute: false }) accepted: ReadonlySet<string> = new Set();

  @state() _profile?: NostrProfile;
  @state() _fetchedLinked?: DisplayableEvent[];
  @state() _editing = false;
  @state() _editPubkey?: string;
  _profileOf?: string;
  _linkedOf?: string;

  get _m(): PostCardMessages {
    return {
      ...DEFAULT_RAW_DATA_MESSAGES,
      ...DEFAULT_EDIT_MESSAGES,
      ...DEFAULT_SUGGESTION_MESSAGES,
      ...DEFAULT_SOURCE_MESSAGES,
      ...this.messages,
    };
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event') || changed.has('post')) {
      void this._loadProfile();
      if (!this.linkedEvents) void this._loadLinked();
    }
  }

  async _loadProfile(): Promise<void> {
    const pubkey = this.event?.pubkey;
    if (!pubkey || this._profileOf === pubkey) return;
    this._profileOf = pubkey;
    const profile = await fetchProfile(pubkey);
    if (this.event?.pubkey === pubkey) this._profile = profile;
  }

  /** Linked events (e.g. NIP-78 data) referencing the event, when its post type has several kinds */
  async _loadLinked(): Promise<void> {
    const { original: event = this.event, post } = this;
    const key = `${event?.id}:${post?.id}`;
    if (!event || !post || this._linkedOf === key) return;
    this._linkedOf = key;
    const linked = await fetchLinkedEvents(event, post);
    if (linked.length > 0 && (this.original ?? this.event) === event) this._fetchedLinked = linked;
  }

  _toggle(id: string): void {
    const accepted = new Set(this.accepted);
    if (!accepted.delete(id)) accepted.add(id);
    this.accepted = accepted;
    this.dispatchCustomEvent(POST_SUGGESTIONS_EVENT, { accepted });
  }

  _editRequest(event: DisplayableEvent): void {
    const dTag = event.tags.find((t) => t[0] === 'd')?.[1];
    const sent = this.dispatchCustomEvent(
      'str-post-edit-request',
      { event, dTag },
      { cancelable: true }
    );
    if (sent.defaultPrevented) return;
    this._editing = !this._editing;
    // The author republishes an addressable event; others' edits are update comments
    if (this._editing && this._editPubkey === undefined) {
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

  _header(event: DisplayableEvent) {
    const { kind, created_at, pubkey } = event;
    const technical = this.showKind || this.showTags;
    const picture = this._profile?.picture;
    return html`<div class="view-header" part="header">
      ${this.showKind ? html`<span class="str-badge str-primary" part="badge">Kind ${kind}</span>` : nothing}
      ${
        picture
          ? html`<img class="view-avatar str-avatar" part="avatar" src=${picture} alt="" loading="lazy" referrerpolicy="no-referrer" />`
          : nothing
      }
      <span class="view-author" title=${pubkey}>${authorDisplayName(this._profile, pubkey)}</span>
      ${technical ? html`<span class="view-pubkey" title=${pubkey}>${truncatePubkey(pubkey)}</span>` : nothing}
      <span class="view-timestamp">${new Date(created_at * 1000).toLocaleString()}</span>
      <str-post-private .event=${event}></str-post-private>
      ${renderEventActions(event, this.post)}
      ${this.hideMenu ? nothing : renderPostMenu(event, this.menuMessages)}
    </div>`;
  }

  override render() {
    const event = this.event;
    if (!event) return nothing;
    const original = this.original ?? event;
    const m = this._m;
    const linked = this.linkedEvents ?? this._fetchedLinked ?? [];
    return html`<div class="view str-card str-outlined" part="card">
      ${this._header(event)}
      <div class="view-content" part="content">
        <slot></slot>
        ${renderSource(event.tags, m)}
      </div>
      ${this.post ? renderLinkedEvents(linked, this.post) : nothing}
      ${renderUpdateComments(this.interactionEvents, eventEditors(original, this.trustedEditors))}
      ${renderSuggestions(suggestedUpdates(original, this.interactionEvents, this.trustedEditors), {
        accepted: this.accepted,
        onToggle: (id) => this._toggle(id),
        messages: m,
      })}
      ${this.showKind || this.showTags ? renderRawData(event, m) : nothing}
      ${renderEditButton(event, this.editable, this._editing, (ev) => this._editRequest(ev), m)}
      ${renderInlineComposer(event, {
        showInlineComposer: this._editing,
        editPubkey: this._editPubkey,
        effectiveManifest: this.post,
        onComposerClose: () => {
          this._editing = false;
        },
        onError: (message) => this.showError(message),
        messages: m,
      })}
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-card': StrPostCard;
  }
}
