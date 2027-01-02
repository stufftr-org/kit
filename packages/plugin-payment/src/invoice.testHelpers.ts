/** Invoices (BOLT11) for tests: readable and with a right checksum, but signed by nobody */

import { bech32 } from '@scure/base';

/** A number as `length` words of 5 bits */
const wordsOf = (value: number, length: number): number[] =>
  Array.from({ length }, (_, i) => Math.floor(value / 32 ** (length - 1 - i)) % 32);

/** `amount`: as in the prefix (`210n` is 21 sats); `at`: seconds; `expiry`: seconds after it */
export const testInvoice = ({
  amount = '210n',
  network = 'bc',
  at = Math.floor(Date.now() / 1000),
  expiry,
}: {
  amount?: string;
  network?: string;
  at?: number;
  expiry?: number;
} = {}): string =>
  bech32.encode(
    `ln${network}${amount}`,
    [
      ...wordsOf(at, 7),
      // Tag 6: when it runs out, in 4 words
      ...(expiry === undefined ? [] : [6, 0, 4, ...wordsOf(expiry, 4)]),
      ...Array<number>(104).fill(0),
    ],
    false
  );
