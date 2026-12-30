/**
 * @stufftr/web - <str-post-menu>
 *
 * A post's "⋯" menu (also a composer's, with only packages' items): copy the author's npub, the post's naddr or nevent (with the relays it was
 * found on) and its JSON, or open the raw-data panel (`rawEventData`, `@stufftr/posts`).
 * `StrPost`'s card shows it in every post's header; `hideParts` with `menu` turns it off. A post in
 * the test-mode log also gets "Publish for real", which opens <str-dry-run-publish>. Packages
 * add items of their own (`registerAction` at `event-menu`); "On this device" is one. The reader's
 * own post gets "Delete…" (NIP-09, where it is: `deletePost` of `@stufftr/posts`; fires
 * `str-post-deleted` with `{ event, deletion }`), a composer's open draft "Delete draft…" (from the
 * outbox: `MenuComposer.deleteDraft`), each after a confirmation (Q40.4 on #560).
 * `edit` adds "Edit", which calls it. A manifest's event has the manifest's JSON to copy, and may be
 * one that isn't published yet (no `sig`): then what needs a published post is left out (#944).
 * `no-<id>` on the menu or anything around it leaves an item out (`no-embed`, `no-local`,
 * `no-edit`).
 */

import { asError } from '@stufftr/core/helpers/result';
import type { DisplayableEvent } from '@stufftr/core/nostr/event';
import { destinationOf } from '@stufftr/local/private';
import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { deletePost, isOwnPost, type RawEventData, rawEventData } from '@stufftr/posts';
import {
  DRY_RUN_CHANGE_EVENT,
  getDryRunEntries,
  knownPublicKey,
  type SignedEvent,
} from '@stufftr/signer';
import { isWithin, StrElement, strStyles } from '@stufftr/ui/web';
import { copyText as copyToClipboard } from '@stufftr/ui/web/copy';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import { ref } from 'lit/directives/ref.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import '@stufftr/ui/web/dialog';
import type { StrDialog } from '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/menu-button';
import '@stufftr/ui/web/confirm-dialog';
import './dryRunPublish';
import { PIN_POST_ACTION } from './appNav/pinMenus';
import './localMenuItem';
import { type Action, actionsAt, actionsFor, type MenuAction } from '@stufftr/plugins/actions';
import type { DryRunPublishMessages } from './dryRunPublishMessages';
import { DEFAULT_POST_MENU_MESSAGES, type PostMenuMessages } from './postMenuMessages';
import {
  type CopyTarget,
  copyText,
  renderMenuItems,
  renderRawPanel,
  renderUnsignedPanel,
} from './postMenuPanel';
import { postMenuStyles } from './postMenuStyles';

/** A composer, for its own menu */
export interface MenuComposer {
  manifest?: unknown;
  manifestRef?: string;
  /** The form's values now */
  readonly values?: Record<string, unknown>;
  /** The publish format its picker shows */
  format?: string | undefined;
  /** Files into its first field that takes them (`addFilesToComposer`) */
  addFiles?: (files: File[]) => Promise<boolean>;
  /** A file of the form that isn't uploaded yet, by its URL */
  fileOf?: (url: string) => Blob | undefined;
  /** An AI filled in parts of it: published with the label of ADR-0029 */
  aiDraft?: boolean | undefined;
  /** Other people's versions of the page being edited, e.g. a wiki page's, as form values */
  otherVersions?: () => Promise<{ pubkey: string; values: Record<string, unknown> }[]>;
  /** The Form / JSON switch of a composed post (#560) */
  json?: { readonly on: boolean; toggle: () => void };
  /** The events the composed post would publish, unsigned, or why it can't yet (#560) */
  unsigned?: () =>
    | { events: readonly { kind: number; tags: string[][]; content: string }[] }
    | { problems: readonly string[] };
  /** The private space an opened draft goes to ('' for everyone; undefined: the composer's) */
  space?: string;
  /** The draft it was opened from */
  draftId?: string | undefined;
  /** Becomes the editor of a manifest: a draft of one, or one given as JSON (#942) */
  openManifest?: (manifest: Record<string, unknown>) => void;
  /** Set while a draft is open: removes it from the outbox and starts the post anew (Q40.4) */
  deleteDraft?: () => Promise<void>;
}

/** What `str-post-deleted` carries: the post, and the deletion request published */
export interface PostDeletedDetail {
  event: SignedEvent;
  deletion: SignedEvent;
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

/** Whether an item does something at once instead of opening its element */
const isMenuAction = (item: Action): item is MenuAction =>
  item.place === 'event-menu' && !item.tagName && !!item.run;

/** An item's element, with its attributes and properties; `given`: those it only starts with */
const renderItem = (item: Action, properties: object, given: () => object) => {
  if (!item.tagName) return nothing;
  const attributes = Object.entries(item.attributes ?? {}).map(([k, v]) => `${k}="${v}"`);
  const tag = unsafeStatic(item.tagName);
  return staticHtml`<${tag}
    ${unsafeStatic(attributes.join(' '))}
    ${ref((element) => void (element && Object.assign(element, properties, given())))}
  ></${tag}>`;
};

/** The dialog's content: the post's raw data, or the composer's unsigned events */
function rawContent(
  raw: RawEventData | undefined,
  unsigned: (() => Parameters<typeof renderUnsignedPanel>[0]) | undefined,
  m: PostMenuMessages
): TemplateResult | typeof nothing {
  if (raw) return renderRawPanel(raw, m);
  return unsigned ? renderUnsignedPanel(unsigned(), m) : nothing;
}

@customElement('str-post-menu')
export class NostrPostMenu extends StrElement {
  static override styles = [...strStyles, postMenuStyles];

  @property({ attribute: false }) event?: SignedEvent;
  /** The composer whose menu this is, instead of a post's */
  @property({ attribute: false }) composer?: MenuComposer;
  /** Opens the post's editor: with it the menu has "Edit" */
  @property({ attribute: false }) edit?: () => void;
  /** The post type the post is shown with: what its header offers isn't in the menu again */
  @property({ attribute: false }) manifest?: NostrPostManifest;
  /** Where the event was found; default: the relays this session fetched it from */
  @property({ type: Array, attribute: false }) relays?: string[];
  /** Overrides of DEFAULT_POST_MENU_MESSAGES (e.g. translations) */
  @property({ type: Object, attribute: false }) messages: Partial<PostMenuMessages> = {};
  /** Overrides of the "Publish for real" panel's messages */
  @property({ type: Object, attribute: false })
  publishMessages: Partial<DryRunPublishMessages> = {};

  @state() _copied?: { target: CopyTarget; ok: boolean };
  /** Whether the post is in the test-mode log */
  @state() _logged = false;
  /** The "Publish for real" dialog is open: its panel is made fresh each time */
  @state() _publishOpen = false;
  /** The raw-data / unsigned-event dialog is open: its content is built only then (#705 review) */
  @state() _rawOpen = false;
  /** The package's item whose dialog is open */
  @state() _item?: Action;
  /** Why the item that ran couldn't do it */
  @state() _itemProblem?: string;
  /** What `openItem` gave its element */
  _itemProperties: object = {};
  @state() _counts: Record<string, number> = {};
  /** What the packages' items say about the post */
  @state() _notes: Record<string, string> = {};
  /** The reader wrote the post (known when the menu opens) */
  @state() _own = false;
  /** Asking before deleting */
  @state() _asking = false;
  @state() _deleting = false;
  @state() _problem?: string;
  @query('str-dialog.raw-dialog') _dialog?: StrDialog;
  @query('str-dialog.publish-dialog') _publishDialog?: StrDialog;

  _onDryRunChange = () => {
    const id = this.event?.id;
    this._logged = !!id && getDryRunEntries().some((e) => e.event.id === id);
  };

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('event')) this._onDryRunChange();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(DRY_RUN_CHANGE_EVENT, this._onDryRunChange);
  }

  override disconnectedCallback(): void {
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
    const ok = await copyToClipboard(copyText(this.event, this._raw(this.event), target));
    this._copied = { target, ok };
    setTimeout(() => {
      if (this._copied?.target === target) this._copied = undefined;
    }, 1500);
  }

  /** The menu opened: the packages' items' numbers and notes, and whether the reader wrote the post */
  _onOpen(): void {
    // Items may have come or gone since it was drawn
    this.requestUpdate();
    const { event } = this;
    this._own = !!event?.sig && isOwnPost(event);
    this._notes = {};
    for (const { id, note } of event ? this._items() : []) {
      if (event)
        void note?.(event).then(
          (text) => text && this._addNote(event, id, text),
          () => undefined
        );
    }
    for (const { id, count } of actionsAt('event-menu')) {
      void count?.().then(
        (n) => {
          this._counts = { ...this._counts, [id]: n };
        },
        () => undefined
      );
    }
  }

  _addNote(event: SignedEvent, id: string, text: string): void {
    if (event === this.event) this._notes = { ...this._notes, [id]: text };
  }

  /** `openItem`'s properties, once: the user may change what the element started with */
  _takeProperties(): object {
    const given = this._itemProperties;
    this._itemProperties = {};
    return given;
  }

  /** Opens a package's item by its id, with more properties for its element; false: not here */
  async openItem(id: string, properties: object = {}): Promise<boolean> {
    const item = this._items().find((i) => i.id === id);
    if (item) await this._showItem(item, properties);
    return !!item;
  }

  async _showItem(item: Action, properties: object = {}): Promise<void> {
    this._itemProblem = undefined;
    const { event } = this;
    if (event && isMenuAction(item)) {
      try {
        await item.run({ event, menu: this });
        return;
      } catch (error) {
        this._itemProblem = asError(error).message;
      }
    }
    await item.load?.();
    this._itemProperties = properties;
    this._item = item;
  }

  /** Packages' items: `event-menu`, and in a composer also `composer-menu` (`no-<id>` hides one) */
  _items(): Action[] {
    const items = [
      ...actionsAt('event-menu'),
      ...(this.composer ? actionsAt('composer-menu') : []),
    ];
    const { event, manifest } = this;
    // A snippet names a post by its address or id: nothing to embed before it's published
    const unsigned = !this.composer && !event?.sig;
    const isPublished = !this.composer && !!event?.sig;
    const isPublic = !!event?.sig && destinationOf(event) === '';
    const inHeader = manifest ? actionsFor('event-header', manifest).map((a) => a.tagName) : [];
    return items.filter(
      (item) =>
        !isWithin(this, `no-${item.id}`) &&
        !(unsigned && item.id === 'embed') &&
        (isPublished || item.id !== PIN_POST_ACTION) &&
        (isPublic || !item.publicOnly) &&
        // What acts on a post isn't in a composer's menu
        (!!event || !isMenuAction(item)) &&
        (!event || (item.offered?.({ event, menu: this }) ?? true)) &&
        !(item.tagName && inHeader.includes(item.tagName))
    );
  }

  /** The events a composer, or a post that isn't published yet, would publish */
  _unsigned(): MenuComposer['unsigned'] {
    const { event, composer } = this;
    if (composer) return composer.unsigned;
    if (!event || event.sig) return undefined;
    const { kind, tags, content } = event;
    return () => ({ events: [{ kind, tags, content }] });
  }

  /** What "Copy … JSON" is called; none in a composer's menu */
  _jsonLabel(m: PostMenuMessages): string | undefined {
    if (!this.event) return undefined;
    return manifestOfEvent(this.event) ? m.copyManifest : m.copyJson;
  }

  /** "Edit", or "Suggest changes" where it is known that the reader didn't write the post (#1006) */
  _editItem(m: PostMenuMessages): { label: string; run: () => void } | undefined {
    const { event, edit } = this;
    if (!edit || isWithin(this, 'no-edit')) return undefined;
    // Changing somebody else's manifest makes one of one's own (#944)
    const isTheirs = !!event && !this._own && !!knownPublicKey() && !manifestOfEvent(event);
    return { label: isTheirs ? m.suggest : m.edit, run: edit };
  }

  async _showRaw(): Promise<void> {
    this._rawOpen = true;
    // Drawn with the content as it is now, then opened
    await this.updateComplete;
    this._dialog?.showModal();
  }

  /** "Delete…", for the reader's own post or a composer's open draft */
  _deleteItem(m: PostMenuMessages): { label: string; run: () => void } | undefined {
    const ask = () => {
      this._problem = undefined;
      this._asking = true;
    };
    if (this.composer?.deleteDraft) return { label: m.deleteDraft, run: ask };
    return this.event && this._own ? { label: m.deletePost, run: ask } : undefined;
  }

  /** Confirmed: the draft removed, or the post's deletion request published */
  async _delete(): Promise<void> {
    const { event, composer } = this;
    this._deleting = true;
    try {
      if (composer?.deleteDraft) {
        await composer.deleteDraft();
        this._asking = false;
        return;
      }
      if (!event) return;
      const sent = await deletePost(event, this.relays);
      if (!sent.success) {
        this._problem = this._messages.deleteFailed(sent.error.message);
        return;
      }
      this._asking = false;
      this.dispatchEvent(
        new CustomEvent<PostDeletedDetail>('str-post-deleted', {
          detail: { event, deletion: sent.data },
          bubbles: true,
          composed: true,
        })
      );
    } catch (error) {
      this._problem = this._messages.deleteFailed(
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      this._deleting = false;
    }
  }

  override render() {
    const { event, composer } = this;
    if (!event && !composer) return nothing;
    const m = this._messages;
    const raw = event?.sig ? this._raw(event) : undefined;
    const unsigned = this._unsigned();
    return html`
      <str-menu-button
        exportparts="button, menu"
        label=${m.menu}
        @str-open=${() => this._onOpen()}
      >
        ${renderMenuItems({
          raw,
          jsonLabel: this._jsonLabel(m),
          onEdit: this._editItem(m),
          messages: m,
          copied: this._copied,
          onCopy: (target) => void this._copy(target),
          onRaw: () => void this._showRaw(),
          items: this._items(),
          onItem: (item) => void this._showItem(item),
          counts: this._counts,
          notes: this._notes,
          ...(composer?.json ? { json: composer.json } : {}),
          ...(unsigned ? { onUnsigned: () => void this._showRaw() } : {}),
          onDelete: this._deleteItem(m),
          onPublish: this._logged
            ? () => {
                this._publishOpen = true;
                this._publishDialog?.showModal();
              }
            : undefined,
        })}
      </str-menu-button>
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
        ${
          this._itemProblem
            ? html`<p class="str-message str-error" role="alert">${this._itemProblem}</p>`
            : this._item
              ? renderItem(this._item, itemProperties(this._item, event, composer), () =>
                  this._takeProperties()
                )
              : nothing
        }
      </str-dialog>
      <str-confirm-dialog
        exportparts="dialog, header, button"
        .open=${this._asking}
        heading=${composer?.deleteDraft ? m.deleteDraftHeading : m.deleteHeading}
        message=${this._problem ?? (composer?.deleteDraft ? m.deleteDraftMessage : m.deleteMessage)}
        confirm-label=${m.deleteConfirm}
        variant="danger"
        ?busy=${this._deleting}
        cancel-label=${m.cancel}
        @str-confirm=${() => void this._delete()}
        @str-cancel=${() => {
          this._asking = false;
        }}
      ></str-confirm-dialog>
      <str-dialog
        class="raw-dialog"
        exportparts="dialog, header, button"
        heading=${raw ? m.rawData : m.unsignedEvent}
        .messages=${{ close: m.close }}
        @close=${() => {
          this._rawOpen = false;
        }}
      >
        ${this._rawOpen ? rawContent(raw, unsigned, m) : nothing}
      </str-dialog>
    `;
  }
}

/** A post's menu, for a signed event (a preview has no id or signature yet) */
export const renderPostMenu = (
  event: DisplayableEvent,
  messages: Partial<PostMenuMessages> = {},
  edit?: () => void,
  manifest?: NostrPostManifest
) =>
  typeof event.id === 'string' && typeof event.sig === 'string'
    ? html`<str-post-menu .event=${event as SignedEvent} .messages=${messages} .edit=${edit} .manifest=${manifest}></str-post-menu>`
    : nothing;

declare global {
  interface HTMLElementTagNameMap {
    'str-post-menu': NostrPostMenu;
  }
}
