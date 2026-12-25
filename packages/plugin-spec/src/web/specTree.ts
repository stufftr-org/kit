/** A spec's elements as a tree's items, from its root (each once, as drawing reaches it) */

import type { Spec } from '@stufftr/manifest/envelope';
import type { TreeItem } from '@stufftr/ui/web/tree';

export function specTreeItems(spec: Spec, label: (id: string, type: string) => string): TreeItem[] {
  const seen = new Set<string>();
  const item = (id: string, slot?: string): TreeItem | undefined => {
    const element = spec.elements[id];
    if (!element || seen.has(id)) return undefined;
    seen.add(id);
    const children = [
      ...(element.children ?? []).map((child) => item(child)),
      ...Object.entries(element.slots ?? {}).flatMap(([name, ids]) =>
        ids.map((child) => item(child, name))
      ),
    ].filter((child): child is TreeItem => child !== undefined);
    return {
      id,
      label: label(id, element.type),
      ...(slot ? { note: slot } : {}),
      ...(children.length > 0 ? { children } : {}),
    };
  };
  const root = item(spec.root);
  return root ? [root] : [];
}
