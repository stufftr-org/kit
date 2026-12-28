/**
 * <str-open-manifest>: "Open" on a manifest's own post (an `event-header` action), where the app
 * says how it opens one (`registerManifestOpener`). Part: `button`.
 */

import { MANIFEST_POST } from '@stufftr/manifest/manifestPost';
import { registerAction } from '@stufftr/plugins/actions';
import { manifestOpener } from '@stufftr/posts/browser';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { DEFAULT_OPEN_MANIFEST_MESSAGES, type OpenManifestMessages } from './openManifestMessages';

registerAction({
  id: 'str-open-manifest',
  place: 'event-header',
  tagName: 'str-open-manifest',
  matches: ({ id }) => id === MANIFEST_POST.id,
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
