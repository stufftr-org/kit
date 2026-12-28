/**
 * <str-drop-zone>: where files are chosen or dropped. A Choose button (`label`) over a hint, in a
 * dashed area that takes dropped files. It opens the browser's file picker itself (`accept`,
 * `multiple`) and fires `files` (detail: File[]); with `pick="none"` the button fires `choose`
 * instead, for a caller that opens its own. No media logic: what the files are for is the
 * caller's. Parts: `button`.
 */

import { html } from 'lit';
import { customElement, property, query } from 'lit/decorators.js';
import { dropZoneStyles } from './dropZoneStyles';
import { takeDroppedFiles } from './fileDrop';
import { icon } from './icon';
import { StrElement } from './strElement';
import { strStyles } from './styles';

@customElement('str-drop-zone')
export class StrDropZone extends StrElement {
  static override styles = [...strStyles, dropZoneStyles];

  /** The button's text, e.g. "Choose photos or videos" */
  @property() label = '';
  /** Under it: dropping, where files go, limits */
  @property() hint = '';
  /** File types, as `<input type="file">` takes them */
  @property() accept = '';
  @property({ type: Boolean }) multiple = false;
  @property({ type: Boolean }) disabled = false;
  /** `none`: the button fires `choose`, the caller picks the files */
  @property() pick: 'files' | 'none' = 'files';

  _stop?: () => void;
  @query('input[type=file]') _input?: HTMLInputElement;

  _fire(name: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  _choose(): void {
    if (this.pick === 'none') this._fire('choose');
    else this._input?.click();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._stop = takeDroppedFiles(this, () =>
      this.disabled ? undefined : (files) => this._fire('files', files)
    );
  }

  override disconnectedCallback(): void {
    this._stop?.();
    super.disconnectedCallback();
  }

  override render() {
    return html`<div class="drop">
      ${icon('upload')}
      <button
        type="button"
        class="str-button str-filled str-small"
        part="button primary"
        ?disabled=${this.disabled}
        @click=${() => this._choose()}
      >
        ${this.label}
      </button>
      ${this.hint ? html`<span>${this.hint}</span>` : ''}
      <input
        type="file"
        accept=${this.accept}
        ?multiple=${this.multiple}
        @change=${(e: Event) => {
          const input = e.target as HTMLInputElement;
          const files = [...(input.files ?? [])];
          input.value = '';
          if (files.length > 0) this._fire('files', files);
        }}
      />
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-drop-zone': StrDropZone;
  }
}
