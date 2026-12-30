/** @stufftr/plugin-payment/react - Payments as React components */

import { fieldInput, strComponent } from '@stufftr/ui/react';
import type {
  StrPaymentInput as StrPaymentInputElement,
  StrPaymentView as StrPaymentViewElement,
} from './web';
import type { StrLightning as StrLightningElement } from './web/lightning';
import type { StrPaymentQr as StrPaymentQrElement } from './web/paymentQr';
import type { StrZap as StrZapElement } from './web/zap';

/** The input of a `StrPayment` field */
export const StrPaymentInput = /* @__PURE__ */ fieldInput<StrPaymentInputElement>(
  'str-payment-input',
  () => import('./web')
);

/** A `StrPayment` field’s value */
export const StrPaymentView = /* @__PURE__ */ strComponent<StrPaymentViewElement>(
  'str-payment-view',
  () => import('./web')
);

/** Pays a Lightning address */
export const StrLightning = /* @__PURE__ */ strComponent<StrLightningElement>(
  'str-lightning',
  () => import('./web/lightning')
);

/** A payment’s QR code */
export const StrPaymentQr = /* @__PURE__ */ strComponent<StrPaymentQrElement>(
  'str-payment-qr',
  () => import('./web/paymentQr')
);

/** A button to zap a post, a person or a page, and who zapped it */
export const StrZap = /* @__PURE__ */ strComponent<StrZapElement>(
  'str-zap',
  () => import('./web/zap')
);
