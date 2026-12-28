/**
 * <str-chat-manifest>: a manifest somebody sent (#848), as a card with its name and "Open", which
 * hands it to the app (`registerManifestOpener`; without one there is no button). Nothing of it is
 * drawn or asked of a relay here. Its content, shown when there is no manifest: the message.
 * Parts: `card`, `button`.
 */

import { isPostType } from '@stufftr/manifest/envelopeNostr';
import { parseManifestATag, parseManifestDTag } from '@stufftr/manifest/nip78';
import { type LinkedManifest, manifestOpener, readManifestLink } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing, type PropertyValues } from 'lit';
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
      .str-card {
        display: grid;
        gap: var(--str-space-2);
        justify-items: start;
        padding: var(--str-space-3);
      }
      .text {
        overflow-wrap: anywhere;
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
    const manifest = 'manifest' in found ? found.manifest : undefined;
    const ref = 'address' in found ? parseManifestATag(found.address) : undefined;
    const name = manifest
      ? (manifest.metadata?.name ?? manifest.id)
      : parseManifestDTag(ref?.dTag ?? '');
    const what = !manifest ? m.manifest : isPostType(manifest) ? m.postType : m.page;
    const description = manifest?.metadata?.description;
    const open = manifestOpener();
    return html`<div class="str-card" part="card">
        <span class="str-badge">${what}</span>
        <strong class="text">${name || m.untitledManifest}</strong>
        ${description ? html`<span class="text">${description}</span>` : nothing}
        ${ref ? html`<span class="str-hint">${m.writtenBy(nameOf(ref.pubkey))}</span>` : nothing}
        ${
          open
            ? html`<button
                type="button"
                class="str-button str-tonal"
                part="button"
                @click=${() => open(found)}
              >
                ${m.openManifest}
              </button>`
            : nothing
        }
      </div>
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
