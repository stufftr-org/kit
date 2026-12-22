/**
 * @stufftr/wiki - A list of wiki entities (`StrEntities`, #698): the wiki pages of one type that
 * link the viewed page, as format 2's sections with `dTagSuffix` and `role` listed them (a
 * brewery's beers, the breweries a venue is the taproom of). Framework-free: which events
 * belong in the list; `<str-entity-list>` (`/web`) shows them with the shared list code.
 */

import { parseAddress } from '@stufftr/core/nostr/address';
import { dTagOf } from '@stufftr/core/nostr/tags';
import {
  type ListSource,
  listLinkFilters,
  listTagFilters,
  strings,
} from '@stufftr/manifest/listFilters';
import { infoboxRowLinks, WIKI_KIND } from './nip54';

/** What a `StrEntities` element takes besides a list's props */
export interface EntityListRule {
  /** The pages' kind: default wiki pages (30818) */
  kind?: number;
  /** Only pages whose d-tag ends with it: pages of one entity type (`-beer`) */
  dTagSuffix?: string;
  /** Only pages whose infobox row with this key (a field's id) links the viewed page */
  role?: string;
  /** The viewed page's links (`/host/event/links`): its role rows name its d-tag */
  links?: unknown;
}

/** The d-tags of the wiki pages among the links (`30818:<pubkey>:<d-tag>`) */
export const linkedPageTags = (links: unknown): string[] =>
  strings(links).flatMap((link) => {
    const parts = parseAddress(link);
    return parts?.kind === WIKI_KIND && parts.d ? [parts.d] : [];
  });

/** Whether an event is one of the list's entities: its kind, d-tag suffix and role */
export function entityListMatches(
  rule: EntityListRule
): (event: { kind: number; content: string; tags: readonly string[][] }) => boolean {
  const kind = rule.kind ?? WIKI_KIND;
  const pages = linkedPageTags(rule.links);
  return (event) => {
    if (event.kind !== kind) return false;
    const dTag = dTagOf(event) ?? '';
    if (rule.dTagSuffix && !dTag.endsWith(rule.dTagSuffix)) return false;
    if (!rule.role) return true;
    const linked = infoboxRowLinks(event.content, rule.role);
    return pages.some((page) => linked.includes(page));
  };
}

/** The relay filters of the list, as a feed takes them */
export const entityListFilters = (source: ListSource & { kind?: number }) => ({
  kinds: [source.kind ?? WIKI_KIND],
  tagFilters: listTagFilters(source),
  linkFilters: listLinkFilters(source),
});
