/**
 * @stufftr/web - <str-post-menu>
 *
 * A post's "⋯" menu (also a composer's, with only packages' items): copy the author's npub, the post's naddr or nevent (with the relays it was
 * found on) and its JSON, or open the raw-data panel (`rawEventData`, `@stufftr/posts`).
 * `StrPost`'s card shows it in every post's header; `hideParts` with `menu` turns it off. A post in
 * the test-mode log also gets "Publish for real", which opens <str-dry-run-publish>. Packages
 * add items of their own (`registerAction` at `event-menu`); "On this device" is one.
 * `no-<id>` on the menu or anything around it leaves an item out (`no-embed`, `no-local`).
 */

import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { type RawEventData, rawEventData } from '@stufftr/posts';
import { DRY_RUN_CHANGE_EVENT, getDryRunEntries, type SignedEvent } from '@stufftr/signer';
import { isWithin, StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import '@stufftr/ui/web/dialog';
import type { StrDialog } from '@stufftr/ui/web/dialog';
import './dryRunPublish';
import './localMenuItem';
import { type Action, actionsAt } from '@stufftr/plugins/actions';
import type { DryRunPublishMessages } from './dryRunPublishMessages';
import { DEFAULT_POST_MENU_MESSAGES, type PostMenuMessages } from './postMenuMessages';
import { type CopyTarget, copyText, renderMenuItems, renderRawPanel } from './postMenuPanel';
import { postMenuStyles } from './postMenuStyles';

/** A composer, for its own menu */
export interface MenuComposer {
  manifest?: unknown;
  manifestRef?: string;
}

/**
 * What an item's element gets: the post, or a composer's post type (it opens drafts itself); a
 * `composer-menu` item the composer itself (e.g. AI fill sets its form)
 */
const itemProperties = (item: Action, event?: SignedEvent, composer?: MenuComposer): object => {
  if (!composer) return { event };
  if (item.place === 'composer-menu') return { composer };
  const { manifest, manifestRef } = composer;
  const initial = manifestRef
    ? { 'manifest-ref': manifestRef }
    : manifest
      ? { manifest: JSON.stringify(manifest) }
      : {};
  return { noEdit: false, component: 'composer', initial };
};

/** An item's element, with its attributes and properties */
const renderItem = (item: Action, properties: object) => {
  if (!item.tagName) return nothing;
  const attributes = Object.entries(item.attributes ?? {}).map(([k, v]) => `${k}="${v}"`);
  const tag = unsafeStatic(item.tagName);
  return staticHtml`<${tag}
    ${unsafeStatic(attributes.join(' '))}
    ${ref((element) => void (element && Object.assign(element, properties)))}
  ></${tag}>`;
};

@customElement('str-post-menu')
export class NostrPostMenu extends StrElement {
  static override styles = [...strStyles, postMenuStyles];

  @property({ attribute: false }) event?: SignedEvent;
  /** The composer whose menu this is, instead of a post's */
  @property({ attribute: false }) composer?: MenuComposer;
  /** Where the event was found; default: the relays this session fetched it from */
  @property({ type: Array, attribute: false }) relays?: string[];
  /** Overrides of DEFAULT_POST_MENU_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<PostMenuMessages> = {};
  /** Overrides of the "Publish for real" panel's messages */
  @property({ type: Object, attribute: false })
  publishMessages: Partial<DryRunPublishMessages> = {};

  @state() _open = false;
  @state() _copied?: { target: CopyTarget; ok: boolean };
  /** Whether the post is in the test-mode log */
  @state() _logged = false;
  /** The "Publish for real" dialog is open: its panel is made fresh each time */
  @state() _publishOpen = false;
  /** The package's item whose dialog is open */
  @state() _item?: Action;
  @state() _counts: Record<string, number> = {};
  @query('str-dialog.raw-dialog') _dialog?: StrDialog;
  @query('str-dialog.publish-dialog') _publishDialog?: StrDialog;

  _onDryRunChange = () => {
    const id = this.event?.id;
    this._logged = !!id && getDryRunEntries().some((e) => e.event.id === id);
  };

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event')) this._onDryRunChange();
  }

  /** Closes the menu on a click outside it */
  _onDocumentClick = (event: MouseEvent) => {
    if (!event.composedPath().includes(this)) this._open = false;
  };

  override connectedCallback(): void {
    super.connectedCallback();
    document.addEventListener('click', this._onDocumentClick);
    window.addEventListener(DRY_RUN_CHANGE_EVENT, this._onDryRunChange);
  }

  override disconnectedCallback(): void {
    document.removeEventListener('click', this._onDocumentClick);
    window.removeEventListener(DRY_RUN_CHANGE_EVENT, this._onDryRunChange);
    super.disconnectedCallback();
  }

  get _messages(): PostMenuMessages {
    return { ...DEFAULT_POST_MENU_MESSAGES, ...this.messages };
  }

  _raw(event: SignedEvent): RawEventData {
    return rawEventData(event, this.relays);
  }

  async _copy(target: CopyTarget): Promise<void> {
    if (!this.event) return;
    const ok = await navigator.clipboard
      ?.writeText(copyText(this._raw(this.event), target))
      .then(() => true)
      .catch(() => false);
    this._copied = { target, ok: ok ?? false };
    setTimeout(() => {
      if (this._copied?.target === target) this._copied = undefined;
    }, 1500);
  }

  _toggle(): void {
    this._open = !this._open;
    if (!this._open) return;
    for (const { id, count } of actionsAt('event-menu')) {
      void count?.().then(
        (n) => {
          this._counts = { ...this._counts, [id]: n };
        },
        () => undefined
      );
    }
  }

  async _showItem(item: Action): Promise<void> {
    this._open = false;
    await item.load?.();
    this._item = item;
  }

  /** Packages' items: `event-menu`, and in a composer also `composer-menu` (`no-<id>` hides one) */
  _items(): Action[] {
    const items = [
      ...actionsAt('event-menu'),
      ...(this.composer ? actionsAt('composer-menu') : []),
    ];
    return items.filter((item) => !isWithin(this, `no-${item.id}`));
  }

  _showRaw(): void {
    this._open = false;
    this._dialog?.showModal();
  }

  override render() {
    const { event, composer } = this;
    if (!event && !composer) return nothing;
    const m = this._messages;
    const raw = event && this._raw(event);
    return html`
      <button
        type="button"
        class="str-icon-button"
        part="button"
        aria-label=${m.menu}
        title=${m.menu}
        aria-haspopup="menu"
        aria-expanded=${this._open ? 'true' : 'false'}
        @click=${() => this._toggle()}
      >
        ⋯
      </button>
      ${
        this._open
          ? renderMenuItems({
              raw,
              messages: m,
              copied: this._copied,
              onCopy: (target) => void this._copy(target),
              onRaw: () => this._showRaw(),
              items: this._items(),
              onItem: (item) => void this._showItem(item),
              counts: this._counts,
              onPublish: this._logged
                ? () => {
                    this._open = false;
                    this._publishOpen = true;
                    this._publishDialog?.showModal();
                  }
                : undefined,
            })
          : nothing
      }
      <str-dialog
        class="publish-dialog"
        exportparts="dialog, header, button"
        heading=${m.publishForReal}
        .messages=${{ close: m.close }}
        @close=${() => {
          this._publishOpen = false;
        }}
      >
        ${
          this._publishOpen && event
            ? html`<str-dry-run-publish
                event-id=${event.id}
                .messages=${this.publishMessages}
              ></str-dry-run-publish>`
            : nothing
        }
      </str-dialog>
      <str-dialog
        class="item-dialog"
        exportparts="dialog, header, button"
        heading=${this._item?.label ?? ''}
        .open=${!!this._item}
        .messages=${{ close: m.close }}
        @close=${() => {
          this._item = undefined;
        }}
        @outbox-edit=${() => {
          this._item = undefined;
        }}
        @str-action-done=${() => {
          this._item = undefined;
        }}
      >
        ${this._item ? renderItem(this._item, itemProperties(this._item, event, composer)) : nothing}
      </str-dialog>
      <str-dialog
        class="raw-dialog"
        exportparts="dialog, header, button"
        heading=${m.rawData}
        .messages=${{ close: m.close }}
      >
        ${raw ? renderRawPanel(raw, m) : nothing}
      </str-dialog>
    `;
  }
}

/** A post's menu, for a signed event (a preview has no id or signature yet) */
export const renderPostMenu = (
  event: DisplayableEvent,
  messages: Partial<PostMenuMessages> = {}
) =>
  typeof event.id === 'string' && typeof event.sig === 'string'
    ? html`<str-post-menu .event=${event as SignedEvent} .messages=${messages}></str-post-menu>`
    : nothing;

declare global {
  interface HTMLElementTagNameMap {
    'str-post-menu': NostrPostMenu;
  }
}
