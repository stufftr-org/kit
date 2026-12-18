/**
 * @stufftr/render - `extends` in a composer (#697): what's inherited, and the child written as
 * only its changes over its parents (`ownChanges`), so that merging them again
 * (`mergeEnvelope` of `@stufftr/manifest/envelopeMerge`) gives what was edited. The merge's rules
 * apply: objects per key (`null` removes one), `body` entries by `format`, `fields` and `rules`
 * by `id`, id lists (`children`, slots) with `"..."` for the parent's ids, other arrays and
 * conditions (`check`, `visible`) whole.
 */

import type { Envelope, Spec } from '@stufftr/manifest/envelope';
import { PARENT_ITEMS } from '@stufftr/manifest/envelopeMerge';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b))
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => Object.hasOwn(b, key) && sameValue(a[key], b[key]))
    );
  }
  return false;
};

interface Place {
  key: string;
  parentKey: string;
}

const WHOLE = new Set(['check', 'visible']);
const isIdList = ({ key, parentKey }: Place) => key === 'children' || parentKey === 'slots';
/** Nothing changed */
const SAME = Symbol('same');

/** An id list as the child writes it: the parent's run of ids as `"..."` where it's kept whole */
function idsOver(parent: unknown, edited: readonly unknown[]): unknown[] {
  const inherited = Array.isArray(parent) ? parent : [];
  if (inherited.length === 0) return [...edited];
  for (let at = 0; at + inherited.length <= edited.length; at++) {
    if (inherited.every((id, i) => edited[at + i] === id)) {
      return [...edited.slice(0, at), PARENT_ITEMS, ...edited.slice(at + inherited.length)];
    }
  }
  return [...edited];
}

/** Items merged by a key (`format`, `id`): the changed and new ones */
function itemsOver(
  parent: readonly unknown[],
  edited: readonly unknown[],
  key: string
): unknown[] | typeof SAME {
  const byKey = new Map(parent.filter(isObject).map((item) => [item[key], item]));
  const changes = edited.flatMap((item) => {
    if (!isObject(item)) return [item];
    const before = byKey.get(item[key]);
    if (!before) return [item];
    const diff = changesOver(before, item, { key: 'item', parentKey: '' });
    return diff === SAME ? [] : [{ [key]: item[key], ...(diff as Record<string, unknown>) }];
  });
  return changes.length > 0 ? changes : SAME;
}

/** The key items of an array merge by (`body` by `format`, `fields` and `rules` by `id`) */
const itemKey = (key: string): string | undefined =>
  key === 'body' ? 'format' : key === 'fields' || key === 'rules' ? 'id' : undefined;

function arrayChanges(parent: unknown, edited: readonly unknown[], place: Place): unknown {
  if (isIdList(place)) return idsOver(parent, edited);
  const key = itemKey(place.key);
  return key && Array.isArray(parent) ? itemsOver(parent, edited, key) : edited;
}

function changesOver(parent: unknown, edited: unknown, place: Place): unknown {
  if (sameValue(parent, edited)) return SAME;
  if (WHOLE.has(place.key)) return edited;
  if (Array.isArray(edited)) return arrayChanges(parent, edited, place);
  if (!isObject(parent) || !isObject(edited)) return edited;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(edited)) {
    const diff = changesOver(parent[key], value, { key, parentKey: place.key });
    if (diff !== SAME) out[key] = diff;
  }
  for (const key of Object.keys(parent)) if (!Object.hasOwn(edited, key)) out[key] = null;
  return Object.keys(out).length > 0 ? out : SAME;
}

/**
 * The child envelope as only its changes over its merged parents: its own `id`, `version`,
 * `$schema` and `extends`, and what differs from the parents
 */
export function ownChanges(
  parent: Envelope,
  edited: Envelope,
  extendsRef: string | string[]
): Partial<Envelope> {
  const { $schema, id, version, extends: _old, ...rest } = edited;
  const { $schema: _s, id: _i, version: _v, extends: _p, ...inherited } = parent;
  const diff = changesOver(inherited, rest, { key: '', parentKey: '' });
  return {
    ...($schema === undefined ? {} : { $schema }),
    id,
    version,
    extends: extendsRef,
    ...(diff === SAME ? {} : (diff as Partial<Envelope>)),
  };
}

export interface ElementOrigin {
  /** From the parents, unchanged */
  inherited: Set<string>;
  /** From the parents, changed by the child */
  changed: Set<string>;
  /** The child's own */
  added: Set<string>;
}

/** Where each element of the edited spec comes from */
export function elementOrigins(parent: Spec | undefined, edited: Spec): ElementOrigin {
  const origin: ElementOrigin = { inherited: new Set(), changed: new Set(), added: new Set() };
  for (const [id, element] of Object.entries(edited.elements)) {
    const before = parent?.elements[id];
    if (!before) origin.added.add(id);
    else if (sameValue(before, element)) origin.inherited.add(id);
    else origin.changed.add(id);
  }
  return origin;
}

export interface InheritWarning {
  code: 'drops-inherited' | 'dots-ignored';
  /** JSON Pointer into the child */
  path: string;
  /** The parent's ids it leaves out (`drops-inherited`) */
  ids?: string[];
}

/**
 * Warnings for a child's arrays: an id list without `"..."` that leaves out some of the parent's
 * ids (`drops-inherited`), and `"..."` in an array where it means nothing (`dots-ignored`)
 */
/** An id list's warning: the parent's ids it leaves out without `"..."` */
function droppedIds(before: unknown, value: readonly unknown[], path: string): InheritWarning[] {
  if (value.includes(PARENT_ITEMS)) return [];
  const inherited = Array.isArray(before) ? before : [];
  const ids = inherited.filter((id): id is string => typeof id === 'string' && !value.includes(id));
  return ids.length > 0 ? [{ code: 'drops-inherited', path, ids }] : [];
}

/** The parent's item an item merges onto (by `format` or `id`), if any */
function matchOf(before: unknown, item: unknown, key: string | undefined): unknown {
  if (!key || !isObject(item) || !Array.isArray(before)) return undefined;
  return before.find((b) => isObject(b) && b[key] === item[key]);
}

function warningsIn(before: unknown, value: unknown, path: string, place: Place): InheritWarning[] {
  if (Array.isArray(value)) {
    if (isIdList(place)) return droppedIds(before, value, path);
    const key = itemKey(place.key);
    return [
      ...(value.includes(PARENT_ITEMS) ? [{ code: 'dots-ignored' as const, path }] : []),
      ...value.flatMap((item, i) =>
        warningsIn(matchOf(before, item, key), item, `${path}/${i}`, {
          key: 'item',
          parentKey: place.key,
        })
      ),
    ];
  }
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([key, item]) =>
    warningsIn(isObject(before) ? before[key] : undefined, item, `${path}/${key}`, {
      key,
      parentKey: place.key,
    })
  );
}

export function inheritWarnings(parent: Envelope, child: Partial<Envelope>): InheritWarning[] {
  return warningsIn(parent, child, '', { key: '', parentKey: '' });
}
