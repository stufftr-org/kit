/** Template parts of <str-post-menu>: the menu's items (in its <str-menu-button>) and the raw-data panel */

import type { RawEventData } from '@stufftr/posts';
import type { EventFact } from '@stufftr/ui/web/event-data';
import '@stufftr/ui/web/event-data';
import type { Action } from '@stufftr/plugins/actions';
import { html, nothing, type TemplateResult } from 'lit';
import type { PostMenuMessages } from './postMenuMessages';

/** What can be copied, and its text */
export type CopyTarget = 'npub' | 'pointer' | 'json';

export const copyText = (raw: RawEventData, target: CopyTarget): string =>
  target === 'npub' ? raw.npub : target === 'pointer' ? raw.pointer : raw.json;

/** `naddr` or `nevent` */
const pointerPrefix = (raw: RawEventData): string => raw.pointer.split('1')[0] ?? '';

export interface MenuItemsOptions {
  /** The post's data; none in a composer's menu, which has only packages' items */
  raw?: RawEventData;
  messages: PostMenuMessages;
  /** The copy that just ran, and how it went */
  copied?: { target: CopyTarget; ok: boolean };
  /** Copies, keeping the menu open to say how it went */
  onCopy: (target: CopyTarget) => void;
  onRaw: () => void;
  /** Set when the post is in the test-mode log: publishes it for real */
  onPublish?: () => void;
  /** Packages' items (`registerAction` at `event-menu`) */
  items: readonly Action[];
  onItem: (item: Action) => void;
  /** Items' numbers, by id */
  counts: Readonly<Record<string, number>>;
  /** A composer's Form / JSON switch (#560) */
  json?: { readonly on: boolean; toggle: () => void };
  /** A composer's "Event to publish": opens its unsigned events (#560) */
  onUnsigned?: () => void;
  /** The reader's own post, or a composer's open draft: asks, then deletes it (Q40.4 on #560) */
  onDelete?: { label: string; run: () => void };
}

export const renderMenuItems = ({
  raw,
  messages: m,
  copied,
  onCopy,
  onRaw,
  onPublish,
  items,
  onItem,
  counts,
  json,
  onUnsigned,
  onDelete,
}: MenuItemsOptions): TemplateResult => {
  const item = (target: CopyTarget, label: string) => html`<button
    type="button"
    class="str-menu-item"
    role="menuitem"
    @click=${(e: Event) => {
      e.preventDefault();
      onCopy(target);
    }}
  >
    ${label}${
      copied?.target === target
        ? html`<span class="copied str-hint">${copied.ok ? m.copied : m.copyFailed}</span>`
        : nothing
    }
  </button>`;
  const view = (asJson: boolean, label: string) => html`<button
    type="button"
    class="str-menu-item"
    role="menuitemradio"
    aria-checked=${String(json?.on === asJson)}
    @click=${() => {
      if (json && json.on !== asJson) json.toggle();
    }}
  >
    ${json?.on === asJson ? '✓ ' : ''}${label}
  </button>`;
  return html`${json ? html`${view(false, m.asForm)}${view(true, m.asJson)}` : nothing}${
    onUnsigned
      ? html`<button type="button" class="str-menu-item" role="menuitem" @click=${onUnsigned}>
          ${m.unsignedEvent}
        </button>`
      : nothing
  }${
    raw
      ? html`${item('npub', m.copyNpub)} ${item('pointer', m.copyPointer(pointerPrefix(raw)))}
            ${item('json', m.copyJson)}
            <button type="button" class="str-menu-item" role="menuitem" @click=${onRaw}>
              ${m.rawData}
            </button>`
      : nothing
  }
    ${
      onPublish
        ? html`<button type="button" class="str-menu-item" role="menuitem" @click=${onPublish}>
            ${m.publishForReal}
          </button>`
        : nothing
    }
    ${items.map(
      (
        i
      ) => html`<button type="button" class="str-menu-item" role="menuitem" @click=${() => onItem(i)}>
        ${counts[i.id] ? `${i.label} (${counts[i.id]})` : i.label}
      </button>`
    )}${
      onDelete
        ? html`<button
            type="button"
            class="str-menu-item str-danger"
            role="menuitem"
            part="delete"
            @click=${onDelete.run}
          >
            ${onDelete.label}
          </button>`
        : nothing
    }`;
};

/** The raw-data panel: who, what, where it was found, every tag, the JSON and the signature */
export const renderRawPanel = (raw: RawEventData, m: PostMenuMessages): TemplateResult => {
  const facts: EventFact[] = [
    { label: m.author, value: raw.npub, code: true },
    { label: m.kind, value: String(raw.kind) },
    ...(raw.dTag === undefined ? [] : [{ label: m.dTag, value: raw.dTag, code: true }]),
    { label: m.pointer, value: raw.pointer, code: true, copy: m.copyPointer(pointerPrefix(raw)) },
    raw.relays.length > 0
      ? { label: m.relays, value: raw.relays, code: true }
      : { label: m.relays, value: m.noRelays },
  ];
  return html`<str-event-data
    exportparts="button"
    .facts=${facts}
    .tags=${raw.tags}
    .json=${raw.json}
    .signature=${raw.sig}
    .messages=${m}
  ></str-event-data>`;
};

/** A composer's events to publish, unsigned (no id or signature yet), or why there are none */
export const renderUnsignedPanel = (
  found:
    | { events: readonly { kind: number; tags: string[][]; content: string }[] }
    | { problems: readonly string[] },
  m: PostMenuMessages
): TemplateResult =>
  'problems' in found
    ? html`<ul class="str-message str-warning">${found.problems.map((p) => html`<li>${p}</li>`)}</ul>`
    : html`<p class="str-hint">${m.unsignedHint}</p>
        <pre class="str-code" part="code">${JSON.stringify(found.events, null, 2)}</pre>`;
