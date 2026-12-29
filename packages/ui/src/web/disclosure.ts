/**
 * <str-disclosure>: content behind a header that opens and closes it, e.g. optional fields of a
 * post (`StrDisclosure`, #698). `label` is the header; `open` whether the content shows; the
 * content is its children (the default slot). `openWith`: opens once this value isn't empty, e.g. what a
 * file filled in the field behind it; it doesn't close by itself. Fires `str-toggle` (detail `{ open }`) when the user
 * opens or closes it. Drawn by Ignite UI's expansion panel (ADR-0021), with its keyboard handling;
 * until that has loaded, as `<details>`. It folds in a form; with `mode="view"` (a post shown, not
 * composed) its content shows as it is, without the header. `fold-in="view"`: the other way round. Parts: `container`, `header`, `content`.
 */

import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { disclosureStyles } from './disclosureStyles';
import { igniteScope } from './ignite/scope';
import { StrElement } from './strElement';
import { strStyles } from './styles';

const isFilled = (value: unknown): boolean => (Array.isArray(value) ? value.length > 0 : !!value);

@customElement('str-disclosure')
export class StrDisclosure extends StrElement {
  static override styles = [...strStyles, disclosureStyles];

  @property() label = '';
  @property({ type: Boolean, reflect: true }) open = false;
  /** A value of the content: filled, it opens, so it isn't overlooked */
  @property({ attribute: false }) openWith?: unknown;
  /** `view`: the content as it is, no header (what a post's reader sees) */
  @property({ reflect: true }) mode = '';

  /** `view`: it folds on a page being read, e.g. a list there, and not in a form */
  @property({ attribute: 'fold-in', reflect: true }) foldIn = '';

  _scope = igniteScope(this, 'expansionPanel');

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('openWith') && isFilled(this.openWith) && !isFilled(changed.get('openWith')))
      this.open = true;
  }

  _toggled(open: boolean): void {
    if (open === this.open) return;
    this.open = open;
    this.dispatchEvent(
      new CustomEvent('str-toggle', { detail: { open }, bubbles: true, composed: true })
    );
  }

  override render() {
    if ((this.mode === 'view') !== (this.foldIn === 'view')) return html`<slot></slot>`;
    if (!this._scope.ready) {
      return html`<details
        part="container"
        ?open=${this.open}
        @toggle=${(e: Event) => this._toggled((e.target as HTMLDetailsElement).open)}
      >
        <summary part="header">${this.label}</summary>
        <div class="content" part="content"><slot></slot></div>
      </details>`;
    }
    return this._scope.render(html`<igc-expansion-panel
      part="container"
      exportparts="header, content"
      ?open=${this.open}
      @igcOpened=${() => this._toggled(true)}
      @igcClosed=${() => this._toggled(false)}
    >
      <span slot="title">${this.label}</span>
      <slot></slot>
    </igc-expansion-panel>`);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-disclosure': StrDisclosure;
  }
}
