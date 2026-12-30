/**
 * References with a role. A wiki entity can point to other entities in roles,
 * e.g. a beer's brands and the brewery it was brewed at. Every referenced
 * entity is a plain `a` tag, so `#a` queries find it. A field that names a
 * role (a `ref` field mapped to an `a` tag and to an infobox row) also writes
 * its row as NIP-54 wikilinks, `[Pivovar Z][pivovar-z-brewery]`, which any
 * wiki client shows as links; reading matches those links to the `a` tags.
 */

import { templateText } from '@stufftr/manifest/template';
import type { NostrTarget, PostField } from '@stufftr/manifest/types';
import { allowsSeveral, isListField } from '@stufftr/manifest/valueSchema';
import { escapeInline } from './djotText';
import { normalizeDTag } from './normalizeDTag';

const WIKI_KIND = 30818;

/** A referenced wiki entity, as the wiki-entity picker stores it */
export interface EntityRef {
  dTag: string;
  resolvedPubkey: string;
  externalIds: string[];
  displayName?: string;
  /** Read back from a row: the same page, as a link-only venue field holds it */
  wikiEntity?: { pubkey: string; dTag: string };
  name?: string;
}

/** A wikilink in an infobox cell: its target d-tag and its text */
export interface WikiLink {
  target: string;
  text: string;
}

const wikiTargets = (field: PostField): NostrTarget[] =>
  field.mapTo.filter((t) => t.kind === WIKI_KIND);

/**
 * A field mapped to an `a` tag and to an infobox row: its row names the role.
 * A `ref` field (picked entities) or a link-only venue field (venue pages).
 */
export const isRoleField = (field: PostField): boolean => {
  const targets = wikiTargets(field);
  return (
    targets.some((t) => t.target === 'tag' && t.tagName === 'a') &&
    targets.some((t) => t.target === 'table')
  );
};

type VenueLike = { name?: string; wikiEntity?: { pubkey?: string; dTag?: string } };

/** A venue with its wiki page, as a referenced entity named by the place */
const venueRef = (v: VenueLike): EntityRef[] => {
  const page = v.wikiEntity;
  if (typeof page?.dTag !== 'string' || typeof page.pubkey !== 'string') return [];
  const displayName = v.name?.split(',')[0]?.trim() || undefined;
  return [{ dTag: page.dTag, resolvedPubkey: page.pubkey, externalIds: [], displayName }];
};

/** The referenced entities in a field value: picked entities or venues with their pages, one or a list */
export const entityRefs = (value: unknown): EntityRef[] =>
  (Array.isArray(value) ? value : [value]).flatMap((v): EntityRef[] => {
    if (!v || typeof v !== 'object') return [];
    if (typeof (v as EntityRef).dTag === 'string') return [v as EntityRef];
    return venueRef(v as VenueLike);
  });

/** An infobox cell of wikilinks to the referenced entities: `[Pivovar Z][pivovar-z-brewery]` */
export function roleRowText(value: unknown): string {
  // One without a name or a page only keeps the page's ids (`i` tags): it has nothing to link
  return entityRefs(value)
    .map((ref) => ({ dTag: ref.dTag, text: templateText(ref) || ref.dTag }))
    .filter(({ text }) => text !== '')
    .map(({ dTag, text }) => `[${escapeInline(text)}][${dTag}]`)
    .join(', ');
}

/** The wikilink targets in role rows, so plain `a` tags pointing at them aren't read twice */
export function claimedDTags(roleLinks: WikiLink[][]): Set<string> {
  return new Set(roleLinks.flat().map((link) => link.target));
}

/** Address parts of the wiki `a` tags: `30818:<pubkey>:<d-tag>` */
function wikiAddresses(tags: string[][]): { pubkey: string; dTag: string }[] {
  return tags.flatMap((t) => {
    const match = t[0] === 'a' ? t[1]?.match(/^30818:([^:]+):(.+)$/) : null;
    return match ? [{ pubkey: match[1] as string, dTag: match[2] as string }] : [];
  });
}

/**
 * The entities a role row links to, with the pubkey of the version its `a`
 * tag names. Links without a matching `a` tag are skipped.
 */
export function refsFromLinks(links: WikiLink[], tags: string[][]): EntityRef[] {
  const addresses = wikiAddresses(tags);
  return links.flatMap((link) => {
    const address = addresses.find((a) => a.dTag === link.target);
    return address
      ? [
          {
            dTag: link.target,
            resolvedPubkey: address.pubkey,
            externalIds: [],
            displayName: link.text,
            // Also readable as a link-only venue (its wiki page)
            wikiEntity: { pubkey: address.pubkey, dTag: link.target },
            name: link.text,
          },
        ]
      : [];
  });
}

/**
 * A role field's value: its entities (the first only with `maxItems: 1`), a list as a list field
 * holds (#651); a field of one entity (`ref`) the first
 */
export function roleFieldValue(
  field: PostField,
  refs: EntityRef[]
): EntityRef | EntityRef[] | undefined {
  if (refs.length === 0) return undefined;
  if (allowsSeveral(field)) return refs;
  return isListField(field) ? refs.slice(0, 1) : refs[0];
}

/** Tags without the wiki `a` tags whose d-tag a role row claims */
export function withoutClaimed(tags: string[][], claimed: Set<string>): string[][] {
  if (claimed.size === 0) return tags;
  return tags.filter((t) => {
    const dTag = t[0] === 'a' ? t[1]?.match(/^30818:[^:]+:(.+)$/)?.[1] : undefined;
    return !(dTag && claimed.has(dTag));
  });
}

/** A wikilink target as a d-tag: NIP-54 normalizes it like `d` tags */
export const linkTarget = (reference: string): string => normalizeDTag(reference);
