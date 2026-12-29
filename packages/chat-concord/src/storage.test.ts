import { testAccount } from '@stufftr/test-fixtures/account';
import { describe, expect, it } from 'vitest';
import { memoryStorage, sealedStorage } from './storage';

describe('sealedStorage', () => {
  it('keeps no value readable, and opens them with the same signer', async () => {
    const { signer, pubkey } = testAccount();
    const inner = memoryStorage();
    const secret = JSON.stringify(['community_root 🔑']);
    await sealedStorage(inner, signer, pubkey).setItem('concord:list', secret);
    expect(await inner.getItem('concord:list')).toMatch(/^[0-9a-f]+$/);
    expect(await sealedStorage(inner, signer, pubkey).getItem('concord:list')).toBe(secret);
    const other = testAccount();
    const stranger = sealedStorage(inner, other.signer, other.pubkey);
    await expect(stranger.getItem('concord:list')).rejects.toThrow();
  });

  it('asks the signer once, and again after a no', async () => {
    const { signer, pubkey } = testAccount();
    let asked = 0;
    const encrypt = async (to: string, text: string) => {
      asked += 1;
      if (asked === 1) throw new Error('no');
      return signer.nip44.encrypt(to, text);
    };
    const storage = sealedStorage(memoryStorage(), { nip44: { ...signer.nip44, encrypt } }, pubkey);
    await expect(storage.setItem('a', '[1]')).rejects.toThrow('no');
    await Promise.all([storage.setItem('a', '[1]'), storage.setItem('b', '[2]')]);
    expect(asked).toBe(2);
  });

  it("keeps a value that isn't JSON, also as the first one", async () => {
    const { signer, pubkey } = testAccount();
    const inner = memoryStorage();
    await sealedStorage(inner, signer, pubkey).setItem('text', 'Fresh bread');
    expect(await sealedStorage(inner, signer, pubkey).getItem('text')).toBe('Fresh bread');
  });

  it("doesn't ask the signer until there is something to keep", async () => {
    const { signer, pubkey } = testAccount();
    let asked = 0;
    const encrypt = (to: string, text: string) => {
      asked += 1;
      return signer.nip44.encrypt(to, text);
    };
    const inner = memoryStorage();
    const storage = sealedStorage(inner, { nip44: { ...signer.nip44, encrypt } }, pubkey);
    const empty = JSON.stringify({ entries: [], tombstones: [] });
    await storage.setItem('list', empty);
    expect(await storage.getItem('list')).toBe(empty);
    expect([asked, await inner.getItem('list')]).toEqual([0, null]);
    await storage.setItem('keys', JSON.stringify({ entries: ['a'] }));
    expect(asked).toBe(1);
    // What waited is kept too, encrypted
    const again = sealedStorage(inner, signer, pubkey);
    expect(await again.getItem('list')).toBe(empty);
    expect(await inner.getItem('list')).toMatch(/^[0-9a-f]+$/);
  });
});
