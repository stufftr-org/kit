import { StrElement, strStyles } from '@stufftr/ui/web';
import { html, nothing } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { referenceList, referenceTag } from '../core';
import { referenceViewStyles } from './referenceStyles';

@customElement('str-reference-view')
export class StrReferenceView extends StrElement {
  static override styles = [...strStyles, referenceViewStyles];

  /** The items: URLs and NIP-21 URIs (#651); older JSON values are read too */
  @property({ attribute: false })
  value: unknown = [];

  override render() {
    const urls = referenceList(this.value).filter((item) => referenceTag(item)?.[0] === 'r');
    if (!urls.length) return nothing;

    return html`
      <div class="list">
        ${urls.map((url) => html`<a href=${url} target="_blank" rel="noopener">${url}</a>`)}
      </div>
    `;
  }
}
