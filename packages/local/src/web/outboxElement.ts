/**
 * @stufftr/local/web - <str-post-outbox>: the queue
 *
 * Each item with its thumbnail, title, state, size to upload, how long it has waited, its
 * time (timed posts), the reason it failed, and its actions: Upload now, Send now, Retry, Cancel
 * (a running upload or publish),
 * Edit (drafts: fires `outbox-edit` with the item, for the app to open its composer), Remove;
 * and "Send all now". Drafts can be opened to see them, where the page can draw them
 * (`setDraftPreview`; `@stufftr/web` does). Default: the browser outbox (`browserOutbox`) and the signer's pubkey.
 */

import { getPublicKey, isDryRun } from '@stufftr/signer';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { deviceId, OUTBOX_CHANGED_EVENT } from '../browser/device';
import { browserOutbox, ensureOutboxRunner, outboxConditions } from '../browser/runner';
import {
  filesElsewhere,
  isInterrupted,
  isLate,
  isSpaceOpen,
  itemActions,
  itemSpace,
  nowSeconds,
  type OutboxAction,
  type OutboxItem,
  type OutboxState,
  pendingBytes,
  waitingFor,
} from '../item';
import type { Outbox } from '../outbox';
import { onSpacesChange, openSpaceIds, spaces } from '../private/spaces';
import { changedElsewhere } from '../sync';
import { type DraftPreview, previewOf } from './draftPreview';
import { DEFAULT_OUTBOX_MESSAGES, type OutboxMessages } from './outboxMessages';
import { outboxStyles } from './outboxStyles';

/** Items waiting this long get the warning that browsers may clear them */
const OLD_SECONDS = 4 * 86400;

/** Actions that send the item */
const SENDING: readonly OutboxAction[] = ['upload-now', 'send-now', 'retry'];

/** Badge tone of each state */
const STATE_TONE: Record<OutboxState, string> = {
  draft: '',
  waiting: 'str-warning',
  uploading: 'str-info',
  publishing: 'str-info',
  published: 'str-success',
  failed: 'str-error',
};

@customElement('str-post-outbox')
export class NostrPostOutbox extends StrElement {
  static override styles = [...strStyles, outboxStyles];

  /** The outbox; default the browser's */
  @property({ attribute: false }) outbox?: Outbox;
  /** Whose items; default the signer's pubkey */
  @property() pubkey?: string;
  /** Leaves out drafts' Edit, where nothing opens them (`outbox-edit`) */
  @property({ type: Boolean, attribute: 'no-edit' }) noEdit = false;
  /** Overrides of DEFAULT_OUTBOX_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<OutboxMessages> = {};

  @state() _items: OutboxItem[] = [];
  /** Object URLs of thumbnails by file key */
  @state() _thumbs = new Map<string, string>();
  /** The drafts whose preview is open, by id */
  @state() _open: ReadonlySet<string> = new Set();
  _unsubscribe?: () => void;
  _stopSpaces?: () => void;
  _owner?: string;
  /** Signing in (nostr-login) or coming back to the page: the user's items may differ */
  _reload = () => void this._load();

  get _box(): Outbox {
    return this.outbox ?? browserOutbox();
  }

  get _m(): OutboxMessages {
    return { ...DEFAULT_OUTBOX_MESSAGES, ...this.messages };
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._unsubscribe = this._box.subscribe(() => void this._load());
    this._stopSpaces = onSpacesChange(() => this.requestUpdate());
    document.addEventListener('nlAuth', this._reload);
    window.addEventListener('focus', this._reload);
    window.addEventListener(OUTBOX_CHANGED_EVENT, this._reload);
    if (!this.outbox) ensureOutboxRunner();
    void this._load();
  }

  override disconnectedCallback(): void {
    this._unsubscribe?.();
    this._stopSpaces?.();
    document.removeEventListener('nlAuth', this._reload);
    window.removeEventListener('focus', this._reload);
    window.removeEventListener(OUTBOX_CHANGED_EVENT, this._reload);
    for (const url of this._thumbs.values()) URL.revokeObjectURL(url);
    this._thumbs = new Map();
    super.disconnectedCallback();
  }

  override updated(changed: Map<string, unknown>): void {
    if (changed.has('pubkey') || changed.has('outbox')) {
      if (changed.has('outbox') && changed.get('outbox') !== undefined) {
        this._unsubscribe?.();
        this._unsubscribe = this._box.subscribe(() => void this._load());
      }
      void this._load();
    }
  }

  async _load(): Promise<void> {
    this._owner = this.pubkey ?? (await getPublicKey().catch(() => undefined));
    this._items = this._owner ? await this._box.list(this._owner) : [];
    for (const item of this._items) {
      const image = item.uploads.find((u) => u.type.startsWith('image/'));
      if (!image || this._thumbs.has(image.fileKey)) continue;
      const file = await this._box.file(image.fileKey);
      if (file) this._thumbs = new Map(this._thumbs).set(image.fileKey, URL.createObjectURL(file));
    }
  }

  _act(item: OutboxItem, action: OutboxAction): void {
    if (action === 'remove') void this._box.remove(item.id);
    else if (action === 'cancel') void this._box.cancel(item.id);
    else if (action === 'edit') {
      this.dispatchEvent(
        new CustomEvent('outbox-edit', { detail: item, bubbles: true, composed: true })
      );
    } else void this._box.run(item.id, { ...outboxConditions(), force: true });
  }

  _sendAll(): void {
    if (this._owner) void this._box.runAll(this._owner, { ...outboxConditions(), force: true });
  }

  /** Where a private post goes, or why it waits */
  _space(item: OutboxItem): string[] {
    const id = itemSpace(item);
    if (id === undefined) return [];
    const m = this._m;
    if (isDryRun()) return [m.spaceInTestMode];
    const space = isSpaceOpen(item, openSpaceIds()) && spaces().find((s) => s.id === id);
    return [space ? m.toSpace(space.name) : m.spaceNotOpen];
  }

  _meta(item: OutboxItem, now: number, about?: string) {
    const m = this._m;
    const parts: string[] = [isInterrupted(item, now) ? m.interrupted : m.states[item.state]];
    if (about) parts.push(about);
    const bytes = pendingBytes(item);
    if (bytes > 0) parts.push(m.size(bytes));
    if (item.sendAt !== undefined) parts.push(m.sendAt(new Date(item.sendAt * 1000)));
    else if (item.state !== 'draft') parts.push(m.waited(waitingFor(item, now)));
    if (bytes > 0 && item.wifiOnly && item.state === 'waiting') parts.push(m.onWifi);
    if (item.state !== 'draft') parts.push(...this._space(item));
    if (item.signLater && item.events.length === 0) parts.push(m.signLater);
    const device = deviceId();
    if (filesElsewhere(item, device)) parts.push(m.filesElsewhere);
    if (changedElsewhere(item, device)) parts.push(m.changedElsewhere);
    const [state, ...rest] = parts;
    return html`<div class="meta">
      <span class="str-badge ${STATE_TONE[item.state]}" part="badge">${state}</span>
      ${rest.join(' · ')}
      ${isLate(item, now) ? html` · <span class="late">${m.late}</span>` : nothing}
    </div>`;
  }

  _preview(id: string, { view }: DraftPreview) {
    const toggle = (e: Event) => {
      const open = new Set(this._open);
      if ((e.currentTarget as HTMLDetailsElement).open) open.add(id);
      else open.delete(id);
      this._open = open;
    };
    return html`<details class="preview" part="content" @toggle=${toggle}>
      <summary part="label">${this._m.preview}</summary>
      ${this._open.has(id) ? view() : nothing}
    </details>`;
  }

  _row(item: OutboxItem, now: number) {
    const m = this._m;
    const preview = previewOf(item);
    const canSend = isSpaceOpen(item, openSpaceIds());
    const image = item.uploads.find((u) => u.type.startsWith('image/'));
    const thumb = image ? this._thumbs.get(image.fileKey) : undefined;
    return html`<li class="str-list-item" part="card">
      ${thumb ? html`<img class="thumb" part="media" src=${thumb} alt="" />` : nothing}
      <div class="body">
        <div class="title">${item.title || m.untitled}</div>
        ${this._meta(item, now, preview?.about)}
        ${item.error ? html`<div class="str-field-error" part="error">${item.error}</div>` : nothing}
        ${preview ? this._preview(item.id, preview) : nothing}
        <div class="actions str-toolbar" part="actions">
          ${itemActions(item, now)
            .filter((action) => !((this.noEdit || item.draft?.owner) && action === 'edit'))
            // Sent once its private space is open here
            .filter((action) => canSend || !SENDING.includes(action))
            .map(
              (action) => html`<button
              type="button"
              class="str-button str-small ${action === 'remove' ? 'str-danger str-text' : ''}"
              part="button"
              @click=${() => this._act(item, action)}
            >
              ${m.actions[action]}
            </button>`
            )}
        </div>
      </div>
    </li>`;
  }

  override render() {
    const m = this._m;
    const now = nowSeconds();
    const open = openSpaceIds();
    const canSend = this._items.some(
      (i) => (i.state === 'waiting' || i.state === 'failed') && isSpaceOpen(i, open)
    );
    const old = this._items.some((i) => waitingFor(i, now) > OLD_SECONDS);
    return html`
      <div class="head" part="header">
        <h3 class="str-title" part="title">${m.heading}</h3>
        ${
          canSend
            ? html`<button
                type="button"
                class="str-button str-filled str-small"
                part="button primary"
                @click=${() => this._sendAll()}
              >
                ${m.sendAll}
              </button>`
            : nothing
        }
      </div>
      ${
        this._items.length === 0
          ? html`<div class="empty str-empty">${m.empty}</div>`
          : html`<ul class="str-list">${this._items.map((item) => this._row(item, now))}</ul>`
      }
      ${old ? html`<p class="str-message str-warning">${m.oldWarning}</p>` : nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-post-outbox': NostrPostOutbox;
  }
}
