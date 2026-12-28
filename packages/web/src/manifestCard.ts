/**
 * <str-manifest-card>: what a manifest is, without drawing it: page or post type, name, description,
 * and "Open", which hands it to the app (`registerManifestOpener`; without one there is no button).
 * A manifest's own post shows as this in feeds and previews, and one sent in a chat too (#848).
 * `address`: where it is published, `manifest`: itself; known by its address only, it says who
 * wrote it. Parts: `card`, `button`.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { isPostType } from '@stufftr/manifest/envelopeNostr';
import { parseManifestATag, parseManifestDTag } from '@stufftr/manifest/nip78';
import { manifestOpener } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { css, html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_MANIFEST_CARD_MESSAGES, type ManifestCardMessages } from './manifestCardMessages';

@customElement('str-manifest-card')
export class StrManifestCard extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
      }
      .str-card {
        display: grid;
        gap: var(--str-space-2);
        justify-items: start;
        padding: var(--str-space-3);
        overflow-wrap: anywhere;
      }
    `,
  ];

  @property({ attribute: false }) manifest?: Envelope;
  @property() address = '';
  /** The writer's name, where only the address is known */
  @property() author = '';
  @property({ attribute: false }) messages?: Partial<ManifestCardMessages>;

  override render() {
    const { manifest, address } = this;
    const id = manifest?.id ?? parseManifestDTag(parseManifestATag(address)?.dTag ?? '');
    if (!manifest && !id) return nothing;
    const m = { ...DEFAULT_MANIFEST_CARD_MESSAGES, ...this.messages };
    const { name, description } = manifest?.metadata ?? {};
    const open = manifestOpener();
    return html`<div class="str-card" part="card">
      <span class="str-badge"
        >${!manifest ? m.manifest : isPostType(manifest) ? m.postType : m.page}</span
      >
      <strong>${name || id || m.untitled}</strong>
      ${description ? html`<span>${description}</span>` : nothing}
      ${this.author ? html`<span class="str-hint">${m.writtenBy(this.author)}</span>` : nothing}
      ${
        open
          ? html`<button
              type="button"
              class="str-button str-tonal"
              part="button"
              @click=${() => {
                if (address) open({ address });
                else if (manifest) open({ manifest });
              }}
            >
              ${m.open}
            </button>`
          : nothing
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-manifest-card': StrManifestCard;
  }
}
