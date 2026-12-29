import { getCryptoBackend } from '@applesauce/concord/helpers';
import { testAccount } from '@stufftr/test-fixtures/account';
import { describe, expect, it, vi } from 'vitest';
import { rememberSignatures, rememberValid } from './signatures';

const bytes = (value: number) => new Uint8Array(32).fill(value);

describe('checking signatures', () => {
  it('happens once for the same signature, message and key', () => {
    const verify = vi.fn(() => true);
    const remembering = rememberValid(verify);
    expect(remembering(bytes(1), bytes(2), bytes(3))).toBe(true);
    expect(remembering(bytes(1), bytes(2), bytes(3))).toBe(true);
    expect(verify).toHaveBeenCalledTimes(1);
    // The same signature under something else says nothing
    remembering(bytes(1), bytes(4), bytes(3));
    remembering(bytes(1), bytes(2), bytes(4));
    expect(verify).toHaveBeenCalledTimes(3);
  });

  it('never remembers an invalid one, and only so many', () => {
    const verify = vi.fn((signature: Uint8Array) => signature[0] !== 9);
    const remembering = rememberValid(verify, 2);
    expect(remembering(bytes(9), bytes(0), bytes(0))).toBe(false);
    expect(remembering(bytes(9), bytes(0), bytes(0))).toBe(false);
    expect(verify).toHaveBeenCalledTimes(2);
    for (const n of [1, 2, 3, 1]) remembering(bytes(n), bytes(0), bytes(0));
    expect(verify).toHaveBeenCalledTimes(6);
  });

  it('still finds a changed event invalid', async () => {
    rememberSignatures();
    const { verifyEvent } = getCryptoBackend();
    const unsigned = { kind: 1, content: 'Bread', tags: [], created_at: 1 };
    const event = await testAccount().signer.signEvent(unsigned);
    const copy = (change: object) => ({ ...JSON.parse(JSON.stringify(event)), ...change });
    expect(verifyEvent(copy({}))).toBe(true);
    expect(verifyEvent(copy({}))).toBe(true);
    expect(verifyEvent(copy({ content: 'Cake' }))).toBe(false);
    expect(verifyEvent(copy({ sig: '0'.repeat(128) }))).toBe(false);
  });
});
