/** Bytes as base64 text and back (core has no DOM or Node types for `btoa` and `atob`) */

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUES = new Map([...LETTERS].map((letter, value) => [letter, value]));

export const toBase64 = (bytes: ArrayLike<number>): string => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a = 0, b = 0, c = 0] = [bytes[i], bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += LETTERS[(n >> 18) & 63];
    out += LETTERS[(n >> 12) & 63];
    out += i + 1 < bytes.length ? LETTERS[(n >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? LETTERS[n & 63] : '=';
  }
  return out;
};

/** Throws when `text` isn't base64; the padding may be missing */
export const fromBase64 = (text: string): Uint8Array<ArrayBuffer> => {
  const letters = text.replace(/=+$/, '');
  const bytes = new Uint8Array(Math.floor((letters.length * 3) / 4));
  let bits = 0;
  let at = 0;
  for (let i = 0; i < letters.length; i++) {
    const value = VALUES.get(letters[i] as string);
    if (value === undefined) throw new Error('Not base64');
    bits = ((bits << 6) | value) & 0xffffff;
    // Each letter after a group's first ends a byte
    if (i % 4 > 0) bytes[at++] = (bits >> (6 - 2 * (i % 4))) & 0xff;
  }
  return bytes;
};
