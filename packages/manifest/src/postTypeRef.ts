/**
 * @stufftr/manifest - How a post names its post type (#701, Q36): a published post manifest by its
 * address (`["a", "30078:<pubkey>:stufftr:<id>"]`), or a post type placed inline in a dashboard,
 * `<dashboard address>#<element id>`: the dashboard's plain `a` tag and a NIP-32 label naming the
 * element (`["L", "stufftr.part"]`, `["l", "<element id>", "stufftr.part"]`). Every `a` stays a
 * real address; apps that don't know the label show the dashboard as the post's manifest.
 */

import { formatAddress, parseAddress } from '@stufftr/core/nostr/address';
import type { NostrTag } from '@stufftr/core/nostr/event';
import { NIP78_KIND } from './nip78';

/** NIP-32 namespace of the label naming the part of a dashboard a post's type is */
export const PART_LABEL_NAMESPACE = 'stufftr.part';

/** A post type's reference split: the manifest's address, and the element when it is a part */
export function splitPostTypeRef(ref: string): { address: string; part?: string } {
  const at = ref.indexOf('#');
  if (at < 0) return { address: ref };
  const part = ref.slice(at + 1);
  return part ? { address: ref.slice(0, at), part } : { address: ref.slice(0, at) };
}

/**
 * A published manifest's address as `30078:<pubkey>:<d>` (an `naddr1…` too, #705), with its
 * `#<part>` when it names a post type placed inline; else undefined
 */
export function publishedManifest(ref: string | undefined): string | undefined {
  if (!ref) return undefined;
  const { address, part } = splitPostTypeRef(ref);
  const parsed = parseAddress(address);
  if (parsed?.kind !== NIP78_KIND || !parsed.d) return undefined;
  return part ? `${formatAddress(parsed)}#${part}` : formatAddress(parsed);
}

/** The tags a post names its post type with: the `a` tag, and the part's label */
export function postTypeRefTags(ref: string): NostrTag[] {
  const { address, part } = splitPostTypeRef(ref);
  return [
    ['a', address],
    ...(part
      ? ([
          ['L', PART_LABEL_NAMESPACE],
          ['l', part, PART_LABEL_NAMESPACE],
        ] as NostrTag[])
      : []),
  ];
}

/** The part a post's labels name, if any */
export const partLabelOf = (tags: readonly (readonly string[])[]): string | undefined =>
  tags.find((tag) => tag[0] === 'l' && tag[2] === PART_LABEL_NAMESPACE && tag[1])?.[1];

/** `address` with the part a post's labels name: `<address>#<part>`, else the address */
export function withPartOf(address: string, tags: readonly (readonly string[])[]): string {
  const part = partLabelOf(tags);
  return part ? `${address}#${part}` : address;
}
