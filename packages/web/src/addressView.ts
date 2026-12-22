/**
 * @stufftr/web - <str-post-address>
 *
 * One event by its address (`.address`, `kind:<pubkey>:<d-tag>`; or an event id, for an event that
 * isn't addressable): loads its newest version and shows it with `.manifest` (`StrPost` in view mode). With `thread`, the event's own
 * page: its comments, reactions and update comments too (a <str-post-feed> of the one event).
 * Domain packages build their kind views on it with their manifest (a calendar event, an
 * article); an entity page (`<str-post-form>` of `@stufftr/web/render` with an `address`) shows its
 * card after the post's fields, without them (`excludeFields`).
 */

import { filterLatestAddressableEvents } from '@stufftr/core/nostr/nip33';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { isAddress, targetFilters } from '@stufftr/posts';
import { DEFAULT_RELAYS, type FetchFilter, fetchEvents, type SignedEvent } from '@stufftr/signer';
import { strExportParts } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import type { PostMenuMessages } from './postMenuMessages';
import './feed';
import { type FeedLayout, renderFeedThread } from './feedThread';
import './render/postElement';

/** An address, or an event's id (64 hex characters) */
const isTarget = (target: string): boolean => isAddress(target) || /^[0-9a-f]{64}$/.test(target);

@customElement('str-post-address')
export class NostrPostAddress extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        margin: 0.5rem 0;
      }
    `,
  ];

  @property() address = '';
  @property({ type: Array }) relays?: string[];
  /** How the event shows; without one, its kind's standard fields */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** With its comments, reactions and update comments (others' suggested changes) */
  @property({ type: Boolean }) thread = false;
  /**
   * An Edit button: its author republishes the event, anyone else suggests the changes as an
   * update comment (applied for the event's editors)
   */
  @property({ type: Boolean }) editable = false;
  /** Fields left out of the card (e.g. shown by the page around it) */
  @property({ type: Array, attribute: 'exclude-fields' }) excludeFields?: string[];
  /** Passed on to the post (`StrPost`'s): the raw data, the kind, editors, relays named */
  @property({ type: Boolean, attribute: 'show-tags' }) showTags = false;
  @property({ type: Boolean, attribute: 'show-kind' }) showKind = false;
  @property({ attribute: false }) trustedEditors?: string[];
  @property({ attribute: false }) manifestRelays?: boolean;
  @property({ attribute: false }) menuMessages?: Partial<PostMenuMessages>;

  @state() _event?: SignedEvent;
  /** The feed's filters: a new array only for a new address (the feed reloads on one) */
  _filters: FetchFilter[] = [];
  _loads = 0;

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('address')) {
      this._filters = isTarget(this.address) ? targetFilters([this.address]) : [];
    }
  }

  override updated(changed: Map<string, unknown>): void {
    if (this.thread) return;
    if (changed.has('address') || changed.has('relays') || changed.has('thread')) void this._load();
  }

  /** The newest version's thread: relays can hold several versions of the event */
  _layout: FeedLayout = (threads, ctx) => {
    const [latest] = filterLatestAddressableEvents(threads.map((thread) => thread.root));
    const thread = threads.find((t) => t.root === latest);
    return thread ? renderFeedThread(thread, ctx) : html``;
  };

  async _load(): Promise<void> {
    const load = ++this._loads;
    this._event = undefined;
    if (!isTarget(this.address)) return;
    const events = await fetchEvents(targetFilters([this.address]), this.relays ?? DEFAULT_RELAYS, {
      waitForAll: true,
    }).catch(() => []);
    if (load === this._loads) this._event = filterLatestAddressableEvents(events)[0];
  }

  override render() {
    return this._renderEvent();
  }

  _renderEvent() {
    if (this.thread) {
      return this._filters.length
        ? html`<str-post-feed
            exportparts=${strExportParts}
            .filters=${this._filters}
            .relays=${this.relays}
            .manifest=${this.manifest}
            .layout=${this._layout}
            .editable=${this.editable}
            .excludeFields=${this.excludeFields}
            .showTags=${this.showTags}
            .showKind=${this.showKind}
            .trustedEditors=${this.trustedEditors}
            .manifestRelays=${this.manifestRelays}
            .menuMessages=${this.menuMessages}
          ></str-post-feed>`
        : nothing;
    }
    return this._event
      ? html`<str-post-form
          exportparts=${strExportParts}
          .mode=${'view'}
          .event=${this._event}
          .relays=${this.relays}
          .editable=${this.editable}
          .hideFields=${this.excludeFields}
          .showTags=${this.showTags}
          .showKind=${this.showKind}
          .trustedEditors=${this.trustedEditors}
          .manifestRelays=${this.manifestRelays}
          .menuMessages=${this.menuMessages}
        ></str-post-form>`
      : nothing;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-address': NostrPostAddress;
  }
}
