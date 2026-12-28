/**
 * <str-chat-manifest>: a manifest somebody sent (#848) as its card (`<str-manifest-card>`), and the
 * message as it was sent (its content) folded under it, or alone when there is no manifest after
 * all. Only what the message holds is read, nothing is asked of a relay.
 */

import { parseManifestATag } from '@stufftr/manifest/nip78';
import { type LinkedManifest, readManifestLink } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/web/manifest-card';
import { css, html, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { type ChatMessages, DEFAULT_CHAT_MESSAGES } from '../chatMessages';
import type { SentManifest } from '../manifestIn';
import { nameOf } from '../people';

@customElement('str-chat-manifest')
export class StrChatManifest extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        color: inherit;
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
    const address = 'address' in found ? found.address : '';
    const author = parseManifestATag(address)?.pubkey;
    return html`<str-manifest-card
        exportparts="card, button"
        .manifest=${'manifest' in found ? found.manifest : undefined}
        .address=${address}
        .author=${author ? nameOf(author) : ''}
        .messages=${m.manifestCard}
      ></str-manifest-card>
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
