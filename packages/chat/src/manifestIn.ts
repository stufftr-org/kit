/**
 * A manifest sent in a message (#848): as JSON, also inside an AI's answer, as an app's link that
 * holds it, or as a published one's address. Only read, nothing is asked of a relay.
 */

import { type Envelope, isManifestJson, MAX_SPEC_TEXT } from '@stufftr/manifest/envelope';
import { findJsonObject } from '@stufftr/manifest/formJson';
import { canonicalAddress } from '@stufftr/manifest/lookup';
import { parseManifestATag } from '@stufftr/manifest/nip78';

/** What a message holds: the manifest itself, or a link to read with `readManifestLink` */
export type SentManifest = { manifest: Envelope } | { link: string };

const LINK = /https?:\/\/[^\s<>()"]*#(?:[^\s<>()"]*&)?manifest=[^\s<>()"]+/;
const NADDR = /naddr1[02-9ac-hj-np-z]+/;

/** The manifest JSON holds, when it isn't larger than manifests may be */
export function manifestInJson(text: string): Envelope | undefined {
  if (text.length > MAX_SPEC_TEXT || !text.includes('"body"')) return undefined;
  const found = findJsonObject(text);
  return found.success && isManifestJson(found.data) ? found.data : undefined;
}

export function manifestIn(text: string): SentManifest | undefined {
  const manifest = manifestInJson(text);
  if (manifest) return { manifest };
  const [link] = LINK.exec(text) ?? [];
  if (link) return { link };
  const [naddr] = NADDR.exec(text) ?? [];
  const isManifest = naddr && parseManifestATag(canonicalAddress(naddr))?.pubkey;
  return isManifest ? { link: `#manifest=${naddr}` } : undefined;
}
