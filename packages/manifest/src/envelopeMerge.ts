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
 */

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

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where a value sits: the key it's under, and the key above that */
interface Place {
  key: string;
  parentKey: string;
}

/** Conditions replace the parent's whole: two JSON Logic or visibility objects don't merge */
const WHOLE = new Set(['check', 'visible']);

const isIdList = ({ key, parentKey }: Place): boolean =>
  key === 'children' || parentKey === 'slots';

function mergeIds(parent: unknown, child: readonly unknown[]): unknown[] {
  const inherited = Array.isArray(parent) ? parent : [];
  return child.flatMap((id) => (id === PARENT_ITEMS ? inherited : [id]));
}

function mergeByKey<T extends Record<string, unknown>>(
  parent: readonly T[],
  child: readonly T[],
  key: string,
  place: string
): T[] {
  const childBy = new Map(child.map((item) => [item[key], item]));
  const parentKeys = new Set(parent.map((item) => item[key]));
  return [
    ...parent.map((item) => {
      const over = childBy.get(item[key]);
      return over ? (mergeValue(item, over, { key: place, parentKey: '' }) as T) : item;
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
    if (!Array.isArray(parent)) return child;
    if (place.key === 'body') return mergeByKey(parent, child, 'format', 'entry');
    if (place.key === 'fields' || place.key === 'rules')
      return mergeByKey(parent, child, 'id', 'item');
    return child;
  }
  if (isObject(parent) && isObject(child)) return mergeObjects(parent, child, place);
  return child;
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
