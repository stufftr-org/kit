import { siteOf, webUrl } from '@stufftr/core/helpers/url';
import { subjectIds } from '@stufftr/core/nostr/nip73';

/** A link for an external ID on an entity's `i` tag: NIP-73 URLs or our namespaces (NOSTR_CONVENTIONS.md) */
export interface ExternalIdLink {
  url: string;
  /** Who the link points to, e.g. "OpenStreetMap" */
  provider: string;
}

/** Link for an external ID of a known kind (`osm:node:123`, `gplace:…`, `gcid:…`, URLs); undefined otherwise */
export function externalIdLink(id: string): ExternalIdLink | undefined {
  const osm = id.match(/^osm:(node|way|relation):(\d+)$/);
  if (osm)
    return { url: `https://www.openstreetmap.org/${osm[1]}/${osm[2]}`, provider: 'OpenStreetMap' };
  // A Google place by its CID (from a pasted Google Maps link)
  const cid = id.match(/^gcid:(\d+)$/)?.[1];
  if (cid) return { url: `https://maps.google.com/?cid=${cid}`, provider: 'Google Maps' };
  if (id.startsWith('gplace:')) {
    const placeId = encodeURIComponent(id.slice('gplace:'.length));
    return {
      url: `https://www.google.com/maps/place/?q=place_id:${placeId}`,
      provider: 'Google Maps',
    };
  }
  const url = webUrl(id);
  return url ? { url, provider: siteOf(url) } : undefined;
}

/**
 * An entity's links to external pages: its `i` tags of known kinds and its
 * `r` (URL reference) tags. Duplicates removed.
 */
export function entityLinks(tags: string[][]): ExternalIdLink[] {
  const about = subjectIds(tags);
  const links = tags
    .filter((t) => (t[0] === 'r' && t[1]) || (t[0] === 'i' && about.includes(t[1] ?? '')))
    .map((t) => externalIdLink(t[1] as string))
    .filter((link): link is ExternalIdLink => !!link);
  return links.filter((link, i) => links.findIndex((l) => l.url === link.url) === i);
}
