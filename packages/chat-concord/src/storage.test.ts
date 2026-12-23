import { describe, expect, it } from 'vitest';
import { memoryStorage, sealedStorage } from './storage';
import { testAccount } from './testAccount';

describe('sealedStorage', () => {
  it('keeps no value readable, and opens them with the same signer', async () => {
    const { signer, pubkey } = testAccount();
    const inner = memoryStorage();
    const secret = 'community_root 🔑';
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
    await expect(storage.setItem('a', '1')).rejects.toThrow('no');
    await Promise.all([storage.setItem('a', '1'), storage.setItem('b', '2')]);
    expect(asked).toBe(2);
  });
});
