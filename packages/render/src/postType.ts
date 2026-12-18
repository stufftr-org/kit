/**
 * @stufftr/render - Post types by address (#695): a `StrPost` with `postType` loads that manifest
 * (`30078:<pubkey>:stufftr:<id>`) and draws its body. Manifests come from relays (the newest
 * version), or from the app (`registerPostType`, e.g. its own or a demo's, without relays).
 * Parents its `extends` names load the same way.
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { fetchEvents } from '@stufftr/signer';
import { type LoadedRender, loadForRender } from './load';

const registered = new Map<string, unknown>();
const loading = new Map<string, Promise<LoadedRender>>();

/** Makes a manifest known under an address (or a bare id), before relays are asked; returns its removal */
export function registerPostType(address: string, manifest: unknown): () => void {
  registered.set(address, manifest);
  loading.delete(address);
  return () => {
    if (registered.get(address) === manifest) registered.delete(address);
    loading.delete(address);
  };
}

/** A manifest's address split: kind, author, `d` tag; undefined when it isn't one */
export function addressParts(
  address: string
): { kind: number; pubkey: string; d: string } | undefined {
  const [kind, pubkey, ...rest] = address.split(':');
  const d = rest.join(':');
  if (!kind || !/^\d+$/.test(kind) || !pubkey || !/^[0-9a-f]{64}$/.test(pubkey) || !d)
    return undefined;
  return { kind: Number(kind), pubkey, d };
}

/** A manifest by address: the app's, else the newest version on relays (its content, parsed) */
export async function fetchPostType(
  address: string,
  relays?: string[]
): Promise<Envelope | undefined> {
  if (registered.has(address)) return registered.get(address) as Envelope;
  const parts = addressParts(address);
  if (!parts) return undefined;
  const events = await fetchEvents(
    [{ kinds: [parts.kind], authors: [parts.pubkey], '#d': [parts.d] }],
    relays
  );
  const newest = [...events].sort((a, b) => b.created_at - a.created_at)[0];
  if (!newest) return undefined;
  try {
    return JSON.parse(newest.content) as Envelope;
  } catch {
    return undefined;
  }
}

/** A post type loaded for rendering, once per address */
export function loadPostType(address: string, relays?: string[]): Promise<LoadedRender> {
  const known = loading.get(address);
  if (known) return known;
  const loaded = fetchPostType(address, relays).then((raw) =>
    raw === undefined
      ? { fields: [], issues: [{ severity: 'fatal' as const, code: 'not-found', path: '' }] }
      : loadForRender(raw, { resolve: (ref) => fetchPostType(ref, relays) })
  );
  loading.set(address, loaded);
  return loaded;
}
