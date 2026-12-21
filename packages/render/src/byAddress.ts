/**
 * @stufftr/render - Manifests by address (#695, #696): a `StrPost` with `postType` draws that post
 * type, a `StrDashboard` with `src` that page. An address is `30078:<pubkey>:stufftr:<id>` or its
 * `naddr1…`. Manifests come from relays (the newest version), or from the app
 * (`registerManifestAt`, e.g. its own or a demo's, without relays). The parents their `extends`
 * names load the same way.
 */

import { decodeNaddr } from '@stufftr/core/nostr/nip19';
import type { Envelope } from '@stufftr/manifest/envelope';
import { resolveEnvelope } from '@stufftr/manifest/envelopeLoader';
import { eventToEnvelope } from '@stufftr/manifest/envelopeNostr';
import { registeredEnvelope } from '@stufftr/manifest/envelopeRegistry';
import { fetchParentEnvelope } from '@stufftr/manifest/lookup';
import { splitPostTypeRef } from '@stufftr/manifest/postTypeRef';
import { fetchEvents } from '@stufftr/signer';
import { type LoadedRender, loadForRender, RENDER_FORMATS } from './load';
import { postTypePart } from './postTypePart';

const registered = new Map<string, unknown>();
const loading = new Map<string, Promise<LoadedRender>>();

/** An address as `<kind>:<pubkey>:<d>`: an `naddr1…` decoded, anything else as it is */
const plainAddress = (address: string): string =>
  address.startsWith('naddr1') ? (decodeNaddr(address) ?? address) : address;

/** Makes a manifest known under an address (or a bare id), before relays are asked; returns its removal */
export function registerManifestAt(address: string, manifest: unknown): () => void {
  const key = plainAddress(address);
  registered.set(key, manifest);
  loading.delete(key);
  return () => {
    if (registered.get(key) === manifest) registered.delete(key);
    loading.delete(key);
  };
}

/** An address split: kind, author, `d` tag; undefined when it isn't one */
export function addressParts(
  address: string
): { kind: number; pubkey: string; d: string } | undefined {
  const [kind, pubkey, ...rest] = plainAddress(address).split(':');
  const d = rest.join(':');
  if (!kind || !/^\d+$/.test(kind) || !pubkey || !/^[0-9a-f]{64}$/.test(pubkey) || !d)
    return undefined;
  return { kind: Number(kind), pubkey, d };
}

/**
 * A manifest by address: the app's (here or in `@stufftr/manifest/registered`), else the newest
 * version on relays (its content, parsed). A bare id is the app's, else any author's (#698)
 */
export async function fetchManifestAt(
  address: string,
  relays?: string[]
): Promise<Envelope | undefined> {
  const key = plainAddress(address);
  if (registered.has(key)) return registered.get(key) as Envelope;
  const known = registeredEnvelope(key);
  if (known) return known;
  const parts = addressParts(key);
  if (!parts) return fetchParentEnvelope(key, relays).catch(() => undefined);
  const events = await fetchEvents(
    [{ kinds: [parts.kind], authors: [parts.pubkey], '#d': [parts.d] }],
    relays
  );
  const newest = [...events].sort((a, b) => b.created_at - a.created_at)[0];
  return newest ? eventToEnvelope(newest) : undefined;
}

const failed = (code: string): LoadedRender => ({
  fields: [],
  issues: [{ severity: 'fatal', code, path: '' }],
});

/** A post type placed inline in a dashboard (#701, Q36): its parents merged, the part taken */
async function loadPart(address: string, part: string, relays?: string[]): Promise<LoadedRender> {
  const resolve = (ref: string) => fetchManifestAt(ref, relays);
  const raw = await resolve(address);
  if (raw === undefined) return failed('not-found');
  const { merged } = await resolveEnvelope(raw, resolve, { formats: RENDER_FORMATS });
  if (!merged) return failed('not-found');
  const found = postTypePart(merged, part);
  return found.success ? loadForRender(found.data) : failed(`part-${found.error}`);
}

/**
 * A manifest by address, loaded for rendering, once per address. `<address>#<element id>` is the
 * `StrPost` element of the dashboard there, as a post type (`postTypePart`); an id that isn't a
 * `StrPost` gives the issue `part-not-a-post`, one that isn't there `part-not-found`
 */
export function loadManifestAt(address: string, relays?: string[]): Promise<LoadedRender> {
  const { address: whole, part } = splitPostTypeRef(address);
  const key = part ? `${plainAddress(whole)}#${part}` : plainAddress(address);
  const known = loading.get(key);
  if (known) return known;
  const loaded = part
    ? loadPart(plainAddress(whole), part, relays)
    : fetchManifestAt(key, relays).then((raw) =>
        raw === undefined
          ? failed('not-found')
          : loadForRender(raw, { resolve: (ref) => fetchManifestAt(ref, relays) })
      );
  loading.set(key, loaded);
  return loaded;
}
