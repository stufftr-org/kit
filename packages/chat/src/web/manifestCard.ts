/**
 * <str-chat-manifest>: a manifest somebody sent (#848), shown as a list shows its post
 * (`<str-post-preview>`), with "Open" where the app says how (`registerManifestOpener`), and the
 * message as it was sent (its content) folded under it, or alone when there is no manifest after
 * all. Only what the message holds is read, nothing is asked of a relay.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { envelopeToEvent } from '@stufftr/manifest/envelopeNostr';
import { parseManifestATag, parseManifestDTag } from '@stufftr/manifest/nip78';
import { type LinkedManifest, manifestOpener, readManifestLink } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web/post-preview';
import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import type { SentManifest } from '../manifestIn';
import { nameOf } from '../people';
import type { ChatMessage } from '../types';

/** Known by its address only: its id is all there is to say */
const namedAt = (dTag: string): Envelope => {
  const id = parseManifestDTag(dTag) ?? '';
  return { id, version: '', metadata: { name: id }, body: [] };
};

@customElement('str-chat-manifest')
export class StrChatManifest extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        color: inherit;
      }
      /* A list's box for it, on the card's own colors */
      str-post-preview {
        width: 18rem;
        max-width: 100%;
        height: 5.5rem;
        color: var(--str-color-on-surface);
      }
      .str-button {
        margin-top: var(--str-space-2);
      }
      /* On the message's own color */
      summary {
        margin-top: var(--str-space-1);
        font-size: var(--str-text-xs);
        cursor: pointer;
      }
    `,
  ];

  @property({ attribute: false }) sent?: SentManifest;
  /** Who sent it, and when */
  @property({ attribute: false }) message?: Pick<ChatMessage, 'pubkey' | 'created_at'>;
  @property({ attribute: false }) messages: ChatMessages = DEFAULT_CHAT_MESSAGES;

  @state() _found?: LinkedManifest;

  override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has('sent')) void this._read();
  }

  async _read(): Promise<void> {
    const { sent } = this;
    this._found = sent && 'manifest' in sent ? sent : undefined;
    if (!sent || !('link' in sent)) return;
    const read = await readManifestLink(sent.link);
    if (this.sent === sent && read?.success) this._found = read.data;
  }

  override render() {
    const { _found: found, messages: m } = this;
    if (!found) return html`<slot></slot>`;
    const ref = 'address' in found ? parseManifestATag(found.address) : undefined;
    const manifest = 'manifest' in found ? found.manifest : namedAt(ref?.dTag ?? '');
    const pubkey = ref?.pubkey ?? this.message?.pubkey ?? '';
    const event = {
      ...envelopeToEvent(manifest, pubkey),
      created_at: this.message?.created_at ?? 0,
      id: `sent-${manifest.id}`,
      sig: '',
    };
    const opener = manifestOpener();
    const open = () => opener?.(found);
    // A published one: when its author wrote it isn't known here
    return html`<str-post-preview
        exportparts="card"
        .event=${event}
        .ctx=${{ displayName: nameOf }}
        .time=${ref ? '' : undefined}
        @str-open=${open}
      ></str-post-preview>
      ${
        opener
          ? html`<button
              type="button"
              class="str-button str-tonal str-small"
              part="button"
              @click=${open}
            >
              ${m.openManifest}
            </button>`
          : nothing
      }
      <details>
        <summary>${m.asSent}</summary>
        <slot></slot>
      </details>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-chat-manifest': StrChatManifest;
  }
}
