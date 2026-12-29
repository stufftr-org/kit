// @vitest-environment happy-dom
/** Drafts of manifests, known at the address they will have (#942) */
import { memoryStorage } from '@stufftr/local';
import { browserOutbox } from '@stufftr/local/browser';
import { fetchManifestAt } from '@stufftr/manifest/lookup';
import { setKnownPublicKey } from '@stufftr/signer';
import { afterEach, expect, it, vi } from 'vitest';
import { saveDraftItem } from './drafts';
import {
  followManifestDrafts,
  isManifestDraft,
  MANIFEST_DRAFT,
  manifestDraftOf,
  manifestDrafts,
  saveManifestDraft,
} from './manifestDrafts';

vi.mock('@stufftr/local/browser', async (original) => {
  const real = await original<typeof import('@stufftr/local/browser')>();
  const { createOutbox } = await import('@stufftr/local');
  const box = createOutbox(memoryStorage());
  return { ...real, browserOutbox: () => box };
});

const me = 'a'.repeat(64);
const address = `30078:${me}:stufftr:gigs`;
const manifest = (name: string) => ({ id: 'gigs', version: '1.0.0', metadata: { name }, body: [] });
const save = (name: string, draftId?: string) =>
  saveDraftItem(browserOutbox(), {
    pubkey: me,
    manifest: MANIFEST_DRAFT,
    formData: manifest(name),
    title: name,
    ...(draftId ? { draftId } : {}),
  });
afterEach(() => setKnownPublicKey(undefined));

it('is read at its address by its author, again when saved again, and no more when removed', async () => {
  setKnownPublicKey(me);
  const item = await save('Gigs');
  expect(item.title).toBe('Gigs');
  expect(manifestDraftOf(item)?.address).toBe(address);
  await followManifestDrafts();
  expect((await fetchManifestAt(address))?.metadata?.name).toBe('Gigs');
  await save('Gigs in Prague', item.id);
  await vi.waitFor(() =>
    expect(manifestDrafts()[0]?.manifest.metadata?.name).toBe('Gigs in Prague')
  );
  await browserOutbox().remove(item.id);
  await vi.waitFor(() => expect(isManifestDraft(address)).toBe(false));
});

it('is not known to somebody else signed in here', async () => {
  setKnownPublicKey(me);
  await save('Gigs');
  await vi.waitFor(() => expect(isManifestDraft(address)).toBe(true));
  setKnownPublicKey('c'.repeat(64));
  await vi.waitFor(() => expect(isManifestDraft(address)).toBe(false));
});

it('keeps one a link brought, for whoever is signed in', async () => {
  expect(await saveManifestDraft(manifest('Gigs') as never)).toBeUndefined();
  setKnownPublicKey(me);
  expect(await saveManifestDraft({ ...manifest('Linked'), id: 'linked' } as never)).toBe(
    `30078:${me}:stufftr:linked`
  );
  await vi.waitFor(() => expect(isManifestDraft(`30078:${me}:stufftr:linked`)).toBe(true));
});

it('without an id it has no address yet', () => {
  const draft = { manifest: MANIFEST_DRAFT, formData: { body: [] } };
  expect(manifestDraftOf({ id: '1', pubkey: me, draft })).toBeUndefined();
});
