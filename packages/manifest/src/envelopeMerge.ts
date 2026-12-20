/**
 * @stufftr/manifest/envelopeMerge - `extends` for envelopes (#694): one deep merge for every
 * manifest, as #684's dashboards had it.
 *
 * - Objects merge per key; `null` removes the key (an element, a prop).
 * - `body` entries merge by `format`; `fields` and `rules` by `id`.
 * - Arrays of element ids (`children`, a slot) replace the parent's, except where they hold
 *   `"..."`: the parent's ids go there. `"..."` means nothing in other arrays.
 * - Other arrays and values replace the parent's, and so do conditions (a rule's `check`, an
 *   element's `visible`): merging two JSON Logic objects would make a third condition.
 *
 * An element removed with `null` is taken out of every `children` and slot. One still named
 * elsewhere (the root, an `attachTo`, a `fields` entry, a rule's `var`) is an issue.
 *
 * The inverse follows the same rules: `ownChanges` writes an edited child as only its changes over
 * its parents (#697), and `inheritWarnings` names the parent's ids a child's id list drops.
 */

import { isObject, sameValue } from '@stufftr/core/helpers/json';
import type { BodyEntry, Envelope, Spec } from './envelope';

/** The marker for the parent's ids in an array of element ids */
export const PARENT_ITEMS = '...';

export interface MergeIssue {
  code: 'removed-in-use';
  /** JSON Pointer into the merged envelope */
  path: string;
  /** The removed element's id */
  detail: string;
}

/** Where a value sits: the key it's under, and the key above that */
interface Place {
  key: string;
  parentKey: string;
}

/** Conditions replace the parent's whole: two JSON Logic or visibility objects don't merge */
const WHOLE = new Set(['check', 'visible']);

const isIdList = ({ key, parentKey }: Place): boolean =>
  key === 'children' || parentKey === 'slots';

/** The key items of an array merge by: `body` entries by `format`, `fields` and `rules` by `id` */
const itemKey = (key: string): string | undefined =>
  key === 'body' ? 'format' : key === 'fields' || key === 'rules' ? 'id' : undefined;

/** Where an item of an array merged by key sits */
const ITEM: Place = { key: 'item', parentKey: '' };

function mergeIds(parent: unknown, child: readonly unknown[]): unknown[] {
  const inherited = Array.isArray(parent) ? parent : [];
  return child.flatMap((id) => (id === PARENT_ITEMS ? inherited : [id]));
}

function mergeByKey<T extends Record<string, unknown>>(
  parent: readonly T[],
  child: readonly T[],
  key: string
): T[] {
  const childBy = new Map(child.map((item) => [item[key], item]));
  const parentKeys = new Set(parent.map((item) => item[key]));
  return [
    ...parent.map((item) => {
      const over = childBy.get(item[key]);
      return over ? (mergeValue(item, over, ITEM) as T) : item;
    }),
    ...child.filter((item) => !parentKeys.has(item[key])),
  ];
}

function mergeObjects(
  parent: Record<string, unknown>,
  child: Record<string, unknown>,
  { key: parentKey }: Place
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...parent };
  for (const [key, value] of Object.entries(child)) {
    if (value === null) delete merged[key];
    else merged[key] = mergeValue(parent[key], value, { key, parentKey });
  }
  return merged;
}

function mergeValue(parent: unknown, child: unknown, place: Place): unknown {
  if (WHOLE.has(place.key)) return child;
  if (Array.isArray(child)) {
    if (isIdList(place)) return mergeIds(parent, child);
    const key = itemKey(place.key);
    return key && Array.isArray(parent) ? mergeByKey(parent, child, key) : child;
  }
  if (isObject(parent) && isObject(child)) return mergeObjects(parent, child, place);
  return child;
}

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
    const diff = changesOver(before, item, ITEM);
    return diff === SAME ? [] : [{ [key]: item[key], ...(diff as Record<string, unknown>) }];
  });
  return changes.length > 0 ? changes : SAME;
}

function arrayChanges(parent: unknown, edited: readonly unknown[], place: Place): unknown {
  if (isIdList(place)) return idsOver(parent, edited);
  const key = itemKey(place.key);
  return key && Array.isArray(parent) ? itemsOver(parent, edited, key) : edited;
}

/** What `mergeValue(parent, …, place)` needs to give `edited`; `SAME` when nothing */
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
 * The inverse of `mergeEnvelope` (#697): the child envelope as only its changes over its merged
 * parents (its own `id`, `version`, `$schema` and `extends`, and what differs from the parents),
 * so that merging it again gives `edited`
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

export interface InheritWarning {
  code: 'drops-inherited' | 'dots-ignored';
  /** JSON Pointer into the child */
  path: string;
  /** The parent's ids it leaves out (`drops-inherited`) */
  ids?: string[];
}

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

/**
 * Warnings for a child's arrays: an id list without `"..."` that leaves out some of the parent's
 * ids (`drops-inherited`), and `"..."` in an array where it means nothing (`dots-ignored`)
 */
export function inheritWarnings(parent: Envelope, child: Partial<Envelope>): InheritWarning[] {
  return warningsIn(parent, child, '', { key: '', parentKey: '' });
}

/** The ids of elements a child removes (`"elements": { "id": null }`), per body format */
function removedElements(child: Partial<Envelope>): Map<string, Set<string>> {
  const removed = new Map<string, Set<string>>();
  for (const entry of child.body ?? []) {
    const elements = (entry as Partial<BodyEntry>).spec?.elements as
      | Record<string, unknown>
      | undefined;
    const ids = Object.entries(elements ?? {})
      .filter(([, element]) => element === null)
      .map(([id]) => id);
    if (ids.length > 0) removed.set(entry.format, new Set(ids));
  }
  return removed;
}

/** The spec without the removed ids in its `children` and slots */
function withoutIds(spec: Spec, removed: ReadonlySet<string>): Spec {
  const keep = (ids: readonly string[]) => ids.filter((id) => !removed.has(id));
  const elements = Object.fromEntries(
    Object.entries(spec.elements).map(([id, element]) => [
      id,
      {
        ...element,
        ...(element.children ? { children: keep(element.children) } : {}),
        ...(element.slots
          ? {
              slots: Object.fromEntries(
                Object.entries(element.slots).map(([slot, ids]) => [slot, keep(ids)])
              ),
            }
          : {}),
      },
    ])
  );
  return { ...spec, elements };
}

/** The `var`s a JSON Logic rule reads */
export function ruleVars(rule: unknown): string[] {
  if (Array.isArray(rule)) return rule.flatMap(ruleVars);
  if (!isObject(rule)) return [];
  return Object.entries(rule).flatMap(([op, arg]) => {
    if (op !== 'var') return ruleVars(arg);
    const name = Array.isArray(arg) ? arg[0] : arg;
    return typeof name === 'string' ? [name.split('.')[0] ?? name] : [];
  });
}

/** Where a removed element is still named */
function usesOf(merged: Envelope, removed: ReadonlyMap<string, ReadonlySet<string>>): MergeIssue[] {
  const issues: MergeIssue[] = [];
  const gone = new Set([...removed.values()].flatMap((ids) => [...ids]));
  merged.fields?.forEach((field, i) => {
    if (gone.has(field.id))
      issues.push({ code: 'removed-in-use', path: `/fields/${i}`, detail: field.id });
    if (typeof field.attachTo === 'string' && gone.has(field.attachTo)) {
      issues.push({
        code: 'removed-in-use',
        path: `/fields/${i}/attachTo`,
        detail: field.attachTo,
      });
    }
  });
  merged.rules?.forEach((rule, i) => {
    for (const name of ruleVars(rule.check).filter((v) => gone.has(v))) {
      issues.push({ code: 'removed-in-use', path: `/rules/${i}/check`, detail: name });
    }
  });
  merged.body.forEach((entry, b) => {
    const ids = removed.get(entry.format);
    if (!ids) return;
    if (ids.has(entry.spec.root)) {
      issues.push({
        code: 'removed-in-use',
        path: `/body/${b}/spec/root`,
        detail: entry.spec.root,
      });
    }
    for (const [id, element] of Object.entries(entry.spec.elements)) {
      const attachTo = element.props?.attachTo;
      if (typeof attachTo === 'string' && ids.has(attachTo)) {
        const path = `/body/${b}/spec/elements/${id}/props/attachTo`;
        issues.push({ code: 'removed-in-use', path, detail: attachTo });
      }
    }
  });
  return issues;
}

/** A child envelope over its parent (`extends` resolved: the parent already merged over its own) */
export function mergeEnvelope(
  parent: Envelope,
  child: Partial<Envelope>
): { envelope: Envelope; issues: MergeIssue[] } {
  const { extends: _extends, ...own } = child;
  const merged = mergeValue(parent, own, { key: '', parentKey: '' }) as Envelope;
  const removed = removedElements(child);
  const body = merged.body.map((entry) => {
    const ids = removed.get(entry.format);
    return ids ? { ...entry, spec: withoutIds(entry.spec, ids) } : entry;
  });
  const { extends: _parents, ...envelope } = { ...merged, body };
  return { envelope, issues: usesOf(envelope, removed) };
}

/** Parents merged left to right (the rightmost wins), then the child over them */
export function mergeEnvelopes(
  parents: readonly Envelope[],
  child: Partial<Envelope>
): { envelope: Envelope; issues: MergeIssue[] } {
  const [first, ...rest] = parents;
  if (!first) return { envelope: child as Envelope, issues: [] };
  const issues: MergeIssue[] = [];
  let base = first;
  for (const next of rest) {
    const merged = mergeEnvelope(base, next);
    base = merged.envelope;
    issues.push(...merged.issues);
  }
  const merged = mergeEnvelope(base, child);
  return { envelope: merged.envelope, issues: [...issues, ...merged.issues] };
}
