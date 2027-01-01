/** @stufftr/plugin-payment - What went wrong with a Lightning payment */

import type { Result } from '@stufftr/plugins/types';

export interface LightningError {
  code:
    | 'invalid-target'
    | 'no-lightning'
    | 'network'
    | 'service'
    | 'amount'
    | 'bad-response'
    | 'bad-invoice';
  message: string;
}

/** A Lightning failure */
export const lightningFail = (
  code: LightningError['code'],
  message: string
): Result<never, LightningError> => ({
  success: false,
  error: { code, message },
});
