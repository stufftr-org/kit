/** Template parts of <str-post-menu>: the menu's items (in its <str-menu-button>) and the raw-data panel */

import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import type { RawEventData } from '@stufftr/posts';
import type { EventFact } from '@stufftr/ui/web/event-data';
import '@stufftr/ui/web/event-data';
import type { Action } from '@stufftr/plugins/actions';
import type { SignedEvent } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import type { PostMenuMessages } from './postMenuMessages';

/** What can be copied, and its text */
export type CopyTarget = 'npub' | 'pointer' | 'json';

/** `json` of a manifest's event is the manifest: what one pastes elsewhere (#944) */
export const copyText = (event: SignedEvent, raw: RawEventData, target: CopyTarget): string => {
  if (target !== 'json') return target === 'npub' ? raw.npub : raw.pointer;
  const manifest = manifestOfEvent(event);
  return manifest ? JSON.stringify(manifest, null, 2) : raw.json;
};

/** `naddr` or `nevent` */
const pointerPrefix = (raw: RawEventData): string => raw.pointer.split('1')[0] ?? '';

export interface MenuItemsOptions {
  /** The post's data; none in a composer's menu, nor of a post that isn't signed yet */
  raw?: RawEventData;
  /** The post's JSON to copy, by what it is called */
  jsonLabel?: string;
  /** Opens the post's editor, or the form to suggest changes to somebody else's */
  onEdit?: { label: string; run: () => void };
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
  /** What items say about the post after their label, by id */
  notes: Readonly<Record<string, string>>;
  /** A composer's Form / JSON switch (#560) */
  json?: { readonly on: boolean; toggle: () => void };
  /** "Event to publish" of a composer or an unsigned post: opens the unsigned events (#560) */
  onUnsigned?: () => void;
  /** The reader's own post, or a composer's open draft: asks, then deletes it (Q40.4 on #560) */
  onDelete?: { label: string; run: () => void };
}

export const renderMenuItems = ({
  raw,
  jsonLabel,
  onEdit,
  messages: m,
  copied,
  onCopy,
  onRaw,
  onPublish,
  items,
  onItem,
  counts,
  notes,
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
  return html`${
    onEdit
      ? html`<button type="button" class="str-menu-item" role="menuitem" part="edit" @click=${onEdit.run}>
          ${onEdit.label}
        </button>`
      : nothing
  }${json ? html`${view(false, m.asForm)}${view(true, m.asJson)}` : nothing}${
    onUnsigned
      ? html`<button type="button" class="str-menu-item" role="menuitem" @click=${onUnsigned}>
          ${m.unsignedEvent}
        </button>`
      : nothing
  }${
    raw
      ? html`${item('npub', m.copyNpub)} ${item('pointer', m.copyPointer(pointerPrefix(raw)))}`
      : nothing
  }${jsonLabel ? item('json', jsonLabel) : nothing}${
    raw
      ? html`<button type="button" class="str-menu-item" role="menuitem" @click=${onRaw}>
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
        ${counts[i.id] ? `${i.label} (${counts[i.id]})` : i.label}${
          notes[i.id] ? html`<span class="copied str-hint">${notes[i.id]}</span>` : nothing
        }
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
