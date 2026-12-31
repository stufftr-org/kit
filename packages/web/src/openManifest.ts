/**
 * <str-open-manifest>: "Open" on a manifest's own post (an `event-header` action), where the app
 * says how it opens one (`registerManifestOpener`): with any post type that shows a manifest's
 * name, e.g. a store's page of one (#851). Part: `button`.
 */

import { NIP78_KIND } from '@stufftr/manifest/nip78';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { registerAction } from '@stufftr/plugins/actions';
import { manifestOpener } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_OPEN_MANIFEST_MESSAGES, type OpenManifestMessages } from './openManifestMessages';

const showsManifests = ({ fields }: NostrPostManifest): boolean =>
  fields.some(({ mapTo }) =>
    mapTo.some((t) => t.kind === NIP78_KIND && 'path' in t && t.path === 'metadata.name')
  );

registerAction({
  id: 'str-open-manifest',
  place: 'event-header',
  tagName: 'str-open-manifest',
  matches: showsManifests,
});

@customElement('str-open-manifest')
export class StrOpenManifest extends StrElement {
  static override styles = [...strStyles];

  /** Where it is published */
  @property() target = '';
  @property({ attribute: false }) messages?: Partial<OpenManifestMessages>;

  override render() {
    const open = manifestOpener();
    if (!open || !this.target) return nothing;
    return html`<button
      type="button"
      class="str-button str-tonal str-small"
      part="button"
      @click=${() => open({ address: this.target })}
    >
      ${{ ...DEFAULT_OPEN_MANIFEST_MESSAGES, ...this.messages }.open}
    </button>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-open-manifest': StrOpenManifest;
  }
}
