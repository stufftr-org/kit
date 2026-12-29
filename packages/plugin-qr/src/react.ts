/** @stufftr/plugin-qr/react - QR codes as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type { StrQrInput as StrQrInputElement, StrQrView as StrQrViewElement } from './web';
import type { StrQr as StrQrElement } from './web/qr';

/** The input of a `StrQr` field */
export const StrQrInput = /* @__PURE__ */ fieldInput<StrQrInputElement>(
  'str-qr-input',
  () => import('./web')
);

/** A `StrQr` field’s value */
export const StrQrView = /* @__PURE__ */ strComponent<StrQrViewElement>(
  'str-qr-view',
  () => import('./web')
);

/** A QR code of any text */
export const StrQr = /* @__PURE__ */ strComponent<StrQrElement>('str-qr', () => import('./web/qr'));
