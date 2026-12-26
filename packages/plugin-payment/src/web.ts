/**
 * @stufftr/plugin-payment/web
 *
 * Importing this module:
 * 1. Defines <str-lightning>, <str-payment-qr>, <str-payment-view> and <str-payment-input>
 * 2. Registers the `payment` field plugin (with tag names)
 *    with `registerField` of `@stufftr/plugins/fields`
 */

import { paymentPlugin } from './core';

import './web/lightning';
import './web/paymentField';
import './web/paymentQr';
import { registerField } from '@stufftr/plugins/fields';

registerField({
  ...paymentPlugin,
  inputTagName: 'str-payment-input',
  viewTagName: 'str-payment-view',
});

export { paymentPlugin } from './core';
export { StrLightning, type PaymentStatus } from './web/lightning';
export { DEFAULT_LIGHTNING_MESSAGES, type LightningMessages } from './web/lightningMessages';
export { targetLabel } from './web/lightningParts';
export { StrPaymentInput, StrPaymentView } from './web/paymentField';
export { DEFAULT_PAYMENT_MESSAGES, type PaymentMessages } from './web/paymentMessages';
export { StrPaymentQr } from './web/paymentQr';
