/**
 * <str-post-card>: the frame `StrPost` draws around a post in view mode (#698, Q14): its author and
 * time, the private-space badge, the event's actions and the ⋯ menu in the header; the post's
 * fields (slotted: `StrPost`'s page) and its source; then its linked posts, the update comments
 * applied to it, others' suggested changes, the raw data and the Edit button (`viewActions`,
 * `postMenu`, `viewLinked`, …).
 *
 * Takes `.event` (as shown, update comments applied) and `.original` (as published: the
 * suggestions and update comments are read from it), `.post` (its post type). Toggling a suggestion
 * fires `str-post-suggestions` (detail `{ accepted }`, the update comments shown applied), so
 * `StrPost` shows the post with them. Parts: `card`, `header`, `avatar`, `badge`, `content`.
 */

import { pictureUrl } from '@stufftr/core/helpers/url';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { dTagOf } from '@stufftr/core/nostr/tags';
import { eventEditors, isUpdateComment, suggestedUpdates } from '@stufftr/manifest/eventUpdates';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import {
  authorDisplayName,
  fetchLinkedEvents,
  loadUpdateNames,
  truncatePubkey,
  withUpdates,
} from '@stufftr/posts';
import type { NostrProfile } from '@stufftr/signer';
import { isWithin } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { baseStyles, NostrPostElement } from '../baseComponent';
import { openComposerItem } from '../composerFiles';
import '../openManifest';
import '@stufftr/local/web/spaces';
import { noteTextStyles } from '../noteTextStyles';
import { type PostDeletedDetail, renderPostMenu } from '../postMenu';
import { DEFAULT_POST_MENU_MESSAGES, type PostMenuMessages } from '../postMenuMessages';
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
import {
  DEFAULT_SOURCE_MESSAGES,
  renderAiDraft,
  renderSource,
  type SourceMessages,
} from '../viewSource';
import { viewStyle } from '../viewStyle';
import {
  DEFAULT_SUGGESTION_MESSAGES,
  renderSuggestions,
  type SuggestionMessages,
} from '../viewSuggestions';
import { renderUpdateComments } from '../viewUpdates';

/** Fired when the viewer shows others' suggested changes applied, or stops */
const POST_SUGGESTIONS_EVENT = 'str-post-suggestions';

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
  /** The post type the page is drawn with, by id or address: its editor's too */
  @property({ attribute: false }) postType?: string;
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
  /** The parts left out (`hideParts` of the `StrPost` around it: `author`, `menu`, …) */
  @property({ attribute: false }) hiddenParts: ReadonlySet<string> = new Set();
  @property({ attribute: false }) menuMessages?: Partial<PostMenuMessages>;
  @property({ attribute: false }) messages?: Partial<PostCardMessages>;
  /** The update comments shown applied */
  @property({ attribute: false }) accepted: ReadonlySet<string> = new Set();

  @state() _profile?: NostrProfile;
  @state() _fetchedLinked?: DisplayableEvent[];
  @state() _names?: ReadonlyMap<string, string>;
  @state() _editing = false;
  @state() _editPubkey?: string;
  /** Its author deleted it from its menu (Q40.4 on #560) */
  @state() _deleted = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.addEventListener('str-post-deleted', this._onDeleted);
  }

  override disconnectedCallback(): void {
    this.removeEventListener('str-post-deleted', this._onDeleted);
    super.disconnectedCallback();
  }

  /** Only this card's post: a quoted or embedded post's card inside fires the same event (#705 review) */
  _onDeleted = (e: Event): void => {
    const deleted = (e as CustomEvent<Partial<PostDeletedDetail> | undefined>).detail?.event?.id;
    const own = [this.event?.id, this.original?.id];
    if (deleted !== undefined && own.includes(deleted)) this._deleted = true;
  };
  /** Who edits is being asked of the signer */
  _editor?: Promise<void>;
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
    if (changed.has('event') && changed.get('event') !== undefined) {
      // Another post: what was said of the one before doesn't carry over (#705 review)
      this._deleted = false;
      this._editing = false;
      this._fetchedLinked = undefined;
    }
    if (changed.has('event') || changed.has('post')) {
      void this._loadProfile();
      if (!this.linkedEvents) void this._loadLinked();
    }
    if (
      changed.has('interactionEvents') &&
      this.interactionEvents?.some((e) => isUpdateComment(e.content))
    )
      void this._loadNames();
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
    if ((this.original ?? this.event) === event)
      this._fetchedLinked = linked.length > 0 ? linked : undefined;
  }

  /** The names of pages and people its update comments link */
  async _loadNames(): Promise<void> {
    const comments = this.interactionEvents;
    const names = await loadUpdateNames(comments ?? []);
    if (this.interactionEvents === comments) this._names = names;
  }

  _toggle(id: string): void {
    const accepted = new Set(this.accepted);
    if (!accepted.delete(id)) accepted.add(id);
    this.accepted = accepted;
    this.dispatchCustomEvent(POST_SUGGESTIONS_EVENT, { accepted });
  }

  _editRequest(event: DisplayableEvent): void {
    const dTag = dTagOf(event);
    const sent = this.dispatchCustomEvent(
      'str-post-edit-request',
      { event, dTag },
      { cancelable: true }
    );
    if (sent.defaultPrevented) return;
    this._editing = !this._editing;
    if (this._editing) void this._showEditor();
    // The author republishes an addressable event; others' edits are update comments
    if (this._editing && this._editPubkey === undefined) {
      this._editor = getPublicKey().then(
        (pk) => {
          this._editPubkey = pk;
        },
        () => {
          this._editPubkey = '';
        }
      );
    }
  }

  /**
   * Opens its editor, as its Edit button does; with `item`, that item of the form's "⋯" menu too
   * (`ai-fill`), given `properties`. False when the app edits the post itself
   */
  async openEditor(item?: string, properties?: object): Promise<boolean> {
    const event = this.event;
    if (event && !this._editing) this._editRequest(event);
    if (!this._editing) return false;
    await this._editor;
    await this.updateComplete;
    const form = this.renderRoot.querySelector<HTMLElement>('.view-inline-composer str-post');
    if (item && form) await openComposerItem(form, item, properties);
    return !!form;
  }

  /** Brings the form into view: it is below the post, and the menu that opens it above (#1006) */
  async _showEditor(): Promise<void> {
    await this.updateComplete;
    await this._editor;
    await this.updateComplete;
    this.renderRoot.querySelector('.view-inline-composer')?.scrollIntoView({ block: 'start' });
  }

  /** Whether the ⋯ menu has Edit: else the card has a button for it, if it is `editable` */
  _hasMenuEdit(event: DisplayableEvent): boolean {
    const hasMenu = !this.hiddenParts.has('menu') && !!event.sig;
    return hasMenu && !!this._menuEdit(event) && !isWithin(this, 'no-edit');
  }

  _author(event: DisplayableEvent) {
    const { created_at, pubkey } = event;
    const technical = this.showKind || this.showTags;
    const picture = pictureUrl(this._profile?.picture);
    return html`${
      picture
        ? html`<img class="view-avatar str-avatar" part="avatar" src=${picture} alt="" loading="lazy" referrerpolicy="no-referrer" />`
        : nothing
    }
      <span class="view-author" title=${pubkey}>${authorDisplayName(this._profile, pubkey)}</span>
      ${technical ? html`<span class="view-pubkey" title=${pubkey}>${truncatePubkey(pubkey)}</span>` : nothing}
      <span class="view-timestamp">${new Date(created_at * 1000).toLocaleString()}</span>`;
  }

  _header(event: DisplayableEvent) {
    const shows = (part: string) => !this.hiddenParts.has(part);
    // Only the items wrap: ⋯ stays in the top right corner (#691, round 7)
    return html`<div class="view-header" part="header">
      <div class="view-header-items">
        ${this.showKind ? html`<span class="str-badge str-primary" part="badge">Kind ${event.kind}</span>` : nothing}
        ${shows('author') ? this._author(event) : nothing}
        ${shows('private') ? html`<str-post-private .event=${event}></str-post-private>` : nothing}
        ${shows('actions') ? renderEventActions(event, this.post) : nothing}
      </div>
      ${shows('menu') ? renderPostMenu(event, this.menuMessages, this._menuEdit(event), this.post) : nothing}
    </div>`;
  }

  /** "Edit" in the ⋯ menu, for every post it knows the post type of (#944) */
  _menuEdit(event: DisplayableEvent): (() => void) | undefined {
    if (!this.post || this.hiddenParts.has('edit')) return undefined;
    return () => this._editRequest(event);
  }

  override render() {
    const event = this.event;
    if (!event) return nothing;
    const original = this.original ?? event;
    const m = this._m;
    const linked = this.linkedEvents ?? this._fetchedLinked ?? [];
    const shows = (part: string) => !this.hiddenParts.has(part);
    if (this._deleted) {
      const text = { ...DEFAULT_POST_MENU_MESSAGES, ...this.menuMessages }.deleted;
      return html`<p class="str-message str-info" part="deleted" role="status">${text}</p>`;
    }
    return html`<div class="view str-card str-outlined" part="card">
      ${this._header(event)}
      <div class="view-content" part="content">
        <slot></slot>
        ${shows('source') ? [renderSource(event.tags, m), renderAiDraft(event.tags, m)] : nothing}
      </div>
      ${this.post && shows('linked') ? renderLinkedEvents(linked, this.post) : nothing}
      ${shows('updates') ? renderUpdateComments(this.interactionEvents, eventEditors(original, this.trustedEditors), this._context(original)) : nothing}
      ${shows('suggestions') ? this._suggestions(original) : nothing}
      ${(this.showKind || this.showTags) && shows('raw') ? renderRawData(event, m) : nothing}
      ${shows('edit') ? this._edit(event) : nothing}
    </div>`;
  }

  _context = (event: DisplayableEvent) => ({ event, manifest: this.post, names: this._names });

  _suggestions(original: DisplayableEvent) {
    // They were made for the post as its editors have it
    const { post, interactionEvents: comments, trustedEditors } = this;
    const edited = withUpdates(original, post, comments, trustedEditors);
    return renderSuggestions(
      suggestedUpdates(original, this.interactionEvents, this.trustedEditors),
      {
        accepted: this.accepted,
        onToggle: (id) => this._toggle(id),
        messages: this._m,
        context: this._context(edited),
      }
    );
  }

  _edit(event: DisplayableEvent) {
    const m = this._m;
    return html`
      ${renderEditButton(event, this.editable && !this._hasMenuEdit(event), this._editing, (ev) => this._editRequest(ev), m)}
      ${renderInlineComposer(event, {
        showInlineComposer: this._editing,
        editPubkey: this._editPubkey,
        effectiveManifest: this.post,
        postType: this.postType,
        onComposerClose: () => {
          this._editing = false;
        },
        onError: (message) => this.showError(message),
        messages: m,
      })}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-card': StrPostCard;
  }
}
