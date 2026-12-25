/** The checkboxes under <str-media-input>'s drop zone: what new files wait for */

import { rememberEncryptedFiles, rememberUploadLater } from '@stufftr/local/browser';
import { html, nothing } from 'lit';
import type { MediaMessages } from '../mediaMessages';

const option = (options: {
  part: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) => html`
  <label class="upload-later str-checkbox" part=${options.part}>
    <input
      type="checkbox"
      .checked=${options.checked}
      @change=${(e: Event) => options.onChange((e.target as HTMLInputElement).checked)}
    />
    ${options.label}
  </label>
  <span class="str-hint" part="hint">${options.hint}</span>
`;

export interface WaitOptions {
  messages: MediaMessages;
  /** Each choice as it is now; undefined where it isn't offered */
  uploadLater?: boolean;
  encryptFiles?: boolean;
  /** Said instead of the Wi-Fi choice's hint */
  note: string;
  onChange: (choice: 'uploadLater' | 'encryptFiles', on: boolean) => void;
}

/** "Upload later, on wifi" (#282) and "Encrypt, for a private space" (#790), where offered */
export const renderWaitOptions = ({ messages: m, note, onChange, ...now }: WaitOptions) => html`
  ${
    now.uploadLater === undefined
      ? nothing
      : option({
          part: 'upload-later',
          label: m.uploadLater,
          hint: note || (now.uploadLater ? m.uploadLaterHint : ''),
          checked: now.uploadLater,
          onChange: (on) => {
            onChange('uploadLater', on);
            rememberUploadLater(on);
          },
        })
  }
  ${
    now.encryptFiles === undefined
      ? nothing
      : option({
          part: 'encrypt-files',
          label: m.encryptFiles,
          hint: now.encryptFiles ? m.encryptFilesHint : '',
          checked: now.encryptFiles,
          onChange: (on) => {
            onChange('encryptFiles', on);
            rememberEncryptedFiles(on);
          },
        })
  }
`;
