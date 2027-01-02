/**
 * @stufftr/plugin-payment - Checking an invoice before it is shown or paid (#740)
 *
 * The service makes the invoice, so what it says is compared with what the payer chose. The wallet
 * is given only an invoice over that amount, on Bitcoin's main network, that hasn't run out.
 */

import type { Result } from '@stufftr/plugins/types';
import { parseBolt11 } from 'applesauce-common/helpers/bolt11';
import { type LightningError, lightningFail } from './lightningError';
import { bolt11AmountMsat } from './zap';

/** How long an invoice that doesn't say runs (BOLT11), in seconds */
const DEFAULT_EXPIRY = 3600;

/** When it runs out (seconds); undefined for text that isn't an invoice */
const expiryOf = (invoice: string): number | undefined => {
  try {
    const { timestamp, expiry } = parseBolt11(invoice);
    return Number.isFinite(expiry) ? expiry : timestamp + DEFAULT_EXPIRY;
  } catch {
    return undefined;
  }
};

/**
 * Whether an invoice (BOLT11, `lightning:` before it allowed) may be shown or paid for this amount
 * (millisatoshis): it is one, on Bitcoin's main network, over exactly this amount, and hasn't run
 * out. `now`: seconds. Errors have the code `bad-invoice`
 */
export const checkInvoice = (
  invoice: string,
  amountMsat: number,
  now = Math.floor(Date.now() / 1000)
): Result<void, LightningError> => {
  const text = invoice.trim().replace(/^lightning:/i, '');
  const expiry = expiryOf(text);
  if (expiry === undefined)
    return lightningFail('bad-invoice', 'The service sent an invoice that can’t be read');
  if (!/^lnbc(?!rt)/i.test(text))
    return lightningFail('bad-invoice', 'The invoice is for a test network, not for real Bitcoin');
  const asked = bolt11AmountMsat(text);
  if (asked === undefined) return lightningFail('bad-invoice', 'The invoice names no amount');
  if (asked !== amountMsat)
    return lightningFail(
      'bad-invoice',
      `The invoice is over ${asked / 1000} sats, not ${amountMsat / 1000}. Nothing was paid`
    );
  if (expiry <= now) return lightningFail('bad-invoice', 'The invoice has run out');
  return { success: true, data: undefined };
};
