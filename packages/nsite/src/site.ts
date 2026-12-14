/** Site events (NIP-5A): their tags, aggregate hash and addresses. Pure, but for the hashing. */

import type { NostrTag, UnsignedNostrEvent } from '@stufftr/core/nostr/event';
import { sha256Hex } from '@stufftr/signer';

/** A named site: addressable, `d` is its name */
export const NAMED_SITE_KIND = 35128;
/** A site as it was at one moment: can't change */
export const SITE_SNAPSHOT_KIND = 5128;
export const DEFAULT_GATEWAY = 'nsite.lol';

/** A file of a site: its path (`/index.html`) and hash */
export interface SitePath {
  path: string;
  sha256: string;
}

export interface SiteInfo {
  title?: string;
  description?: string;
  servers?: readonly string[];
}

/** A site's name is part of its host name: 1–13 of a–z, 0–9 and -, not ending with - */
export const isSiteName = (name: string): boolean => /^[a-z0-9-]{0,12}[a-z0-9]$/.test(name);

/** The site's aggregate hash: the same for the same files, whoever deployed them */
export const aggregateHash = (paths: readonly SitePath[]): Promise<string> =>
  sha256Hex(
    new TextEncoder().encode(
      paths
        .map(({ path, sha256 }) => `${sha256} ${path}\n`)
        .sort()
        .join('')
    )
  );

const contentTags = (paths: readonly SitePath[], x: string, info: SiteInfo): NostrTag[] => [
  ...paths.map(({ path, sha256 }): NostrTag => ['path', path, sha256]),
  ['x', x, 'aggregate'],
  ...(info.servers ?? []).map((server): NostrTag => ['server', server]),
  ...(info.title ? [['title', info.title] as NostrTag] : []),
  ...(info.description ? [['description', info.description] as NostrTag] : []),
];

/** NIP-31: what clients that don't know site events show (#476) */
const altTag = (name: string, info: SiteInfo): NostrTag => [
  'alt',
  `Website: ${info.title ?? name}`,
];

/** A site event before signing */
export type SiteTemplate = Omit<UnsignedNostrEvent, 'pubkey'>;

const now = () => Math.floor(Date.now() / 1000);

/** A named site's event, to sign */
export const siteTemplate = (
  name: string,
  paths: readonly SitePath[],
  x: string,
  info: SiteInfo = {}
): SiteTemplate => ({
  kind: NAMED_SITE_KIND,
  created_at: now(),
  tags: [['d', name], ...contentTags(paths, x, info), altTag(name, info)],
  content: '',
});

/** A snapshot of `pubkey`'s named site, to sign */
export const snapshotTemplate = (
  pubkey: string,
  name: string,
  paths: readonly SitePath[],
  x: string,
  info: SiteInfo = {}
): SiteTemplate => ({
  kind: SITE_SNAPSHOT_KIND,
  created_at: now(),
  tags: [
    ['a', `${NAMED_SITE_KIND}:${pubkey}:${name}`],
    ...contentTags(paths, x, info),
    altTag(name, info),
  ],
  content: '',
});

/** The files a site event lists */
export const sitePaths = (event: { tags: readonly (readonly string[])[] }): SitePath[] =>
  event.tags.flatMap(([tag, path, sha256]) =>
    tag === 'path' && path && sha256 ? [{ path, sha256 }] : []
  );

const base36 = (hex: string): string => BigInt(`0x${hex}`).toString(36).padStart(50, '0');

export const siteUrl = (pubkey: string, name: string, gateway = DEFAULT_GATEWAY): string =>
  `https://${base36(pubkey)}${name}.${gateway}/`;

export const snapshotUrl = (id: string, gateway = DEFAULT_GATEWAY): string =>
  `https://v${base36(id)}.${gateway}/`;
