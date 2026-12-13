import type {
  FieldMapBehavior,
  NostrPostManifest,
  NostrTarget,
  PostField,
  PublishFormat,
} from './types';

/** A field with one of its targets: the one a kind's event writes (`target`, also its only `mapTo`) */
export type ResolvedPostField = PostField & { target: NostrTarget };

export const getFieldTargets = (field: PostField): NostrTarget[] => field.mapTo;

export const getFieldMapBehavior = (field: PostField): FieldMapBehavior =>
  field.mapBehavior ?? 'first-active';

export const isStructuredContentKind = (kind: number): boolean => kind === 30078 || kind === 30079;

export const getUsedKinds = (manifest: NostrPostManifest): number[] => {
  const kinds = new Set<number>();
  for (const field of manifest.fields) {
    for (const target of getFieldTargets(field)) {
      kinds.add(target.kind);
    }
  }
  return [...kinds].sort((a, b) => a - b);
};

export const getManifestAvailableKinds = (manifest: NostrPostManifest): number[] => {
  if (manifest.publishFormats && manifest.publishFormats.length > 0) {
    const kinds = new Set<number>();
    for (const format of manifest.publishFormats) {
      for (const kind of format.kinds) kinds.add(kind);
    }
    return [...kinds].sort((a, b) => a - b);
  }

  return getUsedKinds(manifest);
};

export const getSelectablePublishFormats = (manifest: NostrPostManifest): PublishFormat[] =>
  (manifest.publishFormats ?? []).filter((format) => format.userSelectable !== false);

export const getDefaultPublishFormat = (manifest: NostrPostManifest): PublishFormat | undefined => {
  if (!manifest.publishFormats || manifest.publishFormats.length === 0) return undefined;
  return manifest.publishFormats.find((format) => format.default) ?? manifest.publishFormats[0];
};

const stableUniqueKinds = (kinds: number[]): number[] => {
  const seen = new Set<number>();
  const orderedKinds: number[] = [];

  for (const kind of kinds) {
    if (seen.has(kind)) continue;
    seen.add(kind);
    orderedKinds.push(kind);
  }

  return orderedKinds;
};

export const getActiveKinds = (
  manifest: NostrPostManifest,
  { activeKinds, selectedFormatId }: { activeKinds?: number[]; selectedFormatId?: string } = {}
): number[] => {
  if (activeKinds && activeKinds.length > 0) {
    return stableUniqueKinds(activeKinds);
  }

  if (manifest.publishFormats && manifest.publishFormats.length > 0) {
    const selected = selectedFormatId
      ? (manifest.publishFormats.find((format) => format.id === selectedFormatId) ??
        getDefaultPublishFormat(manifest))
      : getDefaultPublishFormat(manifest);
    if (selected) {
      return stableUniqueKinds(selected.kinds);
    }
  }

  return getManifestAvailableKinds(manifest);
};

export const getFieldsByKind = (
  manifest: NostrPostManifest,
  kind: number,
  activeKinds: number[] = [kind]
): ResolvedPostField[] => {
  const resolved: ResolvedPostField[] = [];

  for (const field of manifest.fields) {
    const activeTargets = getFieldTargets(field).filter((target) =>
      activeKinds.includes(target.kind)
    );
    if (activeTargets.length === 0) continue;

    // first-active: the first active kind, with all its targets (e.g. an `a` tag and the content)
    const writesKind =
      getFieldMapBehavior(field) === 'all-active' || activeTargets[0]?.kind === kind;
    const targetsForKind = writesKind ? activeTargets.filter((target) => target.kind === kind) : [];

    for (const target of targetsForKind) {
      resolved.push({ ...field, mapTo: [target], target });
    }
  }

  return resolved;
};
