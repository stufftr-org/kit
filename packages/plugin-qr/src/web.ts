/**
 * @stufftr/plugin-qr/web
 *
 * Importing this module:
 * 1. Defines <str-qr>, <str-qr-view> and <str-qr-input>
 * 2. Registers the `qr` field plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 */

import { qrPlugin } from './core';

import './web/qr';
import './web/qrField';
import { registerField } from '@stufftr/plugins/fields';

registerField({
  ...qrPlugin,
  inputTagName: 'str-qr-input',
  viewTagName: 'str-qr-view',
});

export { qrPlugin } from './core';
export { StrQr, qrWidthRem, shortText } from './web/qr';
export { StrQrInput, StrQrView } from './web/qrField';
export { DEFAULT_QR_MESSAGES, type QrMessages } from './web/qrMessages';
