import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPublicKeyCache } from './index';
import { pageSigner, pageSignerEncrypts } from './pageSigner';

const install = (nostr: unknown) => vi.stubGlobal('window', Object.assign(globalThis, { nostr }));
const event = { kind: 1, created_at: 1, tags: [], content: 'hi' };

afterEach(() => {
  clearPublicKeyCache();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(globalThis, 'nostr');
});

describe('pageSigner (#767)', () => {
  it('signs exactly the event, as the signed-in user, with a signer that came later', async () => {
    const signer = pageSigner();
    const signEvent = vi.fn(async (e: object) => ({ ...e, id: 'id', sig: 'sig' }));
    install({ getPublicKey: async () => 'me', signEvent });
    await signer.signEvent(event);
    expect(signEvent).toHaveBeenCalledWith({ ...event, pubkey: 'me' });
  });

  it('says so when the signer has no NIP-44', async () => {
    install({ getPublicKey: async () => 'me' });
    expect(pageSignerEncrypts()).toBe(false);
    await expect(pageSigner().nip44.encrypt('pk', 'text')).rejects.toThrow('NIP-44');
    await expect(pageSigner({ cantEncrypt: 'No' }).nip44.decrypt('pk', 'text')).rejects.toThrow(
      'No'
    );
  });
});
