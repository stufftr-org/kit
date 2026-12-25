/**
 * <str-field-action-panel> - a field action that has a choice (FieldAction `setting`, e.g. the
 * media plugin's photo quality): its icon button opens a panel in the page's top layer with a
 * drop zone whose button runs the action and that takes files (`onDropFiles`), and the choice,
 * each option with what it means (`<str-drop-zone>`, `<str-choice-list>` of `@stufftr/ui`).
 * Above the choice, "On Wi-Fi only" where the post offers it (`uploadLater`, #691), and "Encrypt, for
 * a private space" where it can go to one (`encryptFiles`, #790). The
 * text field's toolbar keeps only icons. Escape or a click outside closes it (`<str-popover-panel>`
 * of `@stufftr/ui`, `light-dismiss`).
 */

import {
  prefersEncryptedFiles,
  prefersUploadLater,
  rememberEncryptedFiles,
  rememberUploadLater,
  UPLOAD_LATER_EVENT,
} from '@stufftr/local/browser';
import type { FieldActionSetting } from '@stufftr/plugins/types';
import { iconOrText, StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/choice-list';
import '@stufftr/ui/web/drop-zone';
import '@stufftr/ui/web/popover-panel';
import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { fieldActionStyles } from './fieldActionStyles';

/** A field action bound to its field (the field frame's toolbar, `fieldToolbar`) */
export interface PanelFieldAction {
  icon: string;
  label: string;
  runLabel?: string;
  setting: FieldActionSetting;
  run: () => void | Promise<void>;
  dropLabel?: string;
  dropFiles?: (files: File[]) => void | Promise<void>;
  uploadLater?: SwitchText;
  encryptFiles?: SwitchText;
}

interface SwitchText {
  label: string;
  hint?: string;
}

@customElement('str-field-action-panel')
export class StrFieldActionPanel extends StrElement {
  static override styles = [...strStyles, fieldActionStyles];

  @property({ attribute: false }) action?: PanelFieldAction;

  /** The option picked here; until then the setting's value */
  @state() _value = '';
  @state() _open = false;
  /** "On Wi-Fi only": one setting with the post's ▾ menu, followed here */
  @state() _uploadLater = prefersUploadLater();
  /** "Encrypt, for a private space", with the media field's checkbox (#790) */
  @state() _encryptFiles = prefersEncryptedFiles();

  override connectedCallback(): void {
    super.connectedCallback();
    window.addEventListener(UPLOAD_LATER_EVENT, this._followUploadLater);
    this._followUploadLater();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    window.removeEventListener(UPLOAD_LATER_EVENT, this._followUploadLater);
  }

  _followUploadLater = (): void => {
    this._uploadLater = prefersUploadLater();
    this._encryptFiles = prefersEncryptedFiles();
  };

  _close(): void {
    this._open = false;
  }

  _run(): void {
    this._close();
    void this.action?.run();
  }

  /** Files as if dropped, when the action takes them (`addFilesToComposer`: shared files) */
  get addFiles(): ((files: File[]) => void | Promise<void>) | undefined {
    const drop = this.action?.dropFiles;
    return drop ? (files) => drop(files) : undefined;
  }

  _dropped(files: File[]): void {
    if (!this.action?.dropFiles) return;
    this._close();
    void this.action.dropFiles(files);
  }

  _pick(value: string): void {
    this._value = value;
    this.action?.setting.onChange(value);
  }

  /** A switch for what new files wait for */
  _renderSwitch(
    part: string,
    { label, hint }: SwitchText,
    on: boolean,
    remember: (on: boolean) => boolean
  ) {
    return html`<label class="str-checkbox" part=${part}>
        <input
          type="checkbox"
          .checked=${on}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            // Storage refused it: the box shows what the setting is
            if (!remember(input.checked)) input.checked = on;
          }}
        />
        ${label}
      </label>
      ${on && hint ? html`<span class="str-hint" part="hint">${hint}</span>` : nothing}`;
  }

  override render() {
    const action = this.action;
    if (!action) return nothing;
    const { setting } = action;
    const selected = this._value || setting.value;
    return html`
      <button
        type="button"
        class="field-action str-icon-button"
        part="button"
        title=${action.label}
        aria-label=${action.label}
        aria-haspopup="dialog"
        aria-expanded=${this._open ? 'true' : 'false'}
        id="action"
        @click=${() => {
          this._open = !this._open;
        }}
      >${iconOrText(action.icon)}</button>
      <str-popover-panel
        class="panel"
        part="menu"
        role="dialog"
        aria-label=${action.label}
        anchor="action"
        align="start"
        light-dismiss
        ?open=${this._open}
        @str-popover-panel-close=${this._close}
      >
        <str-drop-zone
          pick="none"
          label=${action.runLabel ?? action.label}
          hint=${action.dropFiles ? (action.dropLabel ?? '') : ''}
          @choose=${this._run}
          @files=${(e: CustomEvent<File[]>) => this._dropped(e.detail)}
        ></str-drop-zone>
        ${action.uploadLater ? this._renderSwitch('upload-later', action.uploadLater, this._uploadLater, rememberUploadLater) : nothing}
        ${action.encryptFiles ? this._renderSwitch('encrypt-files', action.encryptFiles, this._encryptFiles, rememberEncryptedFiles) : nothing}
        <str-choice-list
          label=${setting.label}
          hint=${setting.hint ?? ''}
          value=${selected}
          .options=${setting.options}
          @change=${(e: CustomEvent<string>) => this._pick(e.detail)}
        ></str-choice-list>
      </str-popover-panel>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-field-action-panel': StrFieldActionPanel;
  }
}
