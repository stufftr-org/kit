/**
 * @stufftr/manifest/groupTags - The tags of groups' fields (#558): what relays find a group's rows
 * by (a band's wiki page as `a`, a person as `p` with a role), written once per row and taken out
 * again when reading, so the post's other fields don't read them as theirs
 */

import type { NostrTag } from '@stufftr/core/nostr/event';
import { groupFields, groupRows, groupValue, ownTargets } from './groupFields';
import type { ResolvedPostField } from './manifestMappings';
import { NAMESPACE } from './nip78';
import { refAddresses } from './refValues';
import type { NostrTarget, PostField } from './types';
import { baseType } from './valueSchema';

/** A group's fields with a tag on a kind, each with its target */
export const groupTagFields = (field: PostField, kind: number): ResolvedPostField[] =>
  groupFields(field).flatMap((sub) =>
    ownTargets(sub)
      .filter((target) => target.kind === kind && target.target === 'tag' && target.tagName)
      .map((target) => ({ ...sub, mapTo: [target], target }))
  );

/** A tag made by a plugin, with the target's fixed elements where it ends before them */
export const withTagExtra = (tag: NostrTag, target: NostrTarget): NostrTag =>
  tag[0] === target.tagName
    ? [...tag, ...(target.tagExtra ?? []).slice(Math.max(0, tag.length - 2))]
    : tag;

const pubkeyOf = (value: unknown): string | undefined => {
  const pubkey = typeof value === 'object' && value !== null ? Reflect.get(value, 'pubkey') : value;
  return typeof pubkey === 'string' ? pubkey : undefined;
};

/** What a person's `p` tag knows besides the table: the relay, and a role the table leaves out */
export function withTagDetails(
  groups: readonly PostField[],
  values: Readonly<Record<string, unknown>>,
  event: { kind: number; tags: string[][] }
): Record<string, unknown> {
  const people = new Map(event.tags.flatMap((t) => (t[0] === 'p' && t[1] ? [[t[1], t]] : [])));
  const detailed = (value: unknown, fixedRole: string | undefined): unknown => {
    if (Array.isArray(value)) return value.map((item) => detailed(item, fixedRole));
    const tag = people.get(pubkeyOf(value) ?? '');
    if (!tag || typeof value !== 'object') return value;
    const role = tag[3] && tag[3] !== fixedRole ? { role: tag[3] } : {};
    return { ...(tag[2] ? { relay: tag[2] } : {}), ...role, ...value };
  };
  return Object.fromEntries(
    groups.map((field) => {
      const tagged = groupTagFields(field, event.kind).filter(
        (s) => baseType(s.type) === 'profile'
      );
      const rows = groupRows(values[field.id]).map((row) => ({
        ...row,
        ...Object.fromEntries(
          tagged
            .filter((sub) => row[sub.id] !== undefined)
            .map((sub) => [sub.id, detailed(row[sub.id], sub.target.tagExtra?.[1])])
        ),
      }));
      return [field.id, groupValue(field, rows)];
    })
  );
}

/**
 * The tags without those of the groups' rows: an `a` tag marked with the group
 * (`stufftr:lineup.band`) or pointing to a page in it, a `p` tag of a person in it. Other tags (a
 * row's hashtag) may be another field's too and stay.
 */
export function withoutGroupTags(
  tags: string[][],
  groups: readonly PostField[],
  values: Readonly<Record<string, unknown>>,
  kind: number
): string[][] {
  const tagged = groups.flatMap((field) =>
    groupTagFields(field, kind).map((sub) => ({
      mark: `${NAMESPACE}:${field.id}.${sub.id}`,
      tagName: sub.target.tagName,
      cells: groupRows(values[field.id]).flatMap((row) => row[sub.id] ?? []),
    }))
  );
  const pages = tagged.filter((t) => t.tagName === 'a');
  const marks = new Set(pages.map((t) => t.mark));
  const addresses = new Set(pages.flatMap((t) => refAddresses(t.cells)));
  const people = new Set(
    tagged.filter((t) => t.tagName === 'p').flatMap((t) => t.cells.map(pubkeyOf))
  );
  const isGroups = ([name, value = '', , mark = '']: string[]) =>
    (name === 'a' && (addresses.has(value) || marks.has(mark))) ||
    (name === 'p' && people.has(value));
  return tags.filter((tag) => !isGroups(tag));
}
