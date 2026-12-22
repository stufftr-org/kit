/**
 * @stufftr/map - What a map's search and sources show, as plain data for any UI: one list of
 * results (one keyboard path through all groups) and the lines about what isn't there
 */

import type { MapMessages } from './mapMessages';
import type { MapSource } from './mapSource';
import type { SearchGroup, SourceState } from './mapStore';
import type { SearchHit } from './placeSearch';

export interface FoundResult {
  id: string;
  hit: SearchHit;
  /** The group's name, shown with the result */
  group: string;
}

const groupLabel = ({ id, label }: SearchGroup, text: MapMessages): string =>
  label ?? text.groups[id] ?? id;

export const searchResults = (groups: readonly SearchGroup[], text: MapMessages): FoundResult[] =>
  groups.flatMap((group) =>
    group.hits.map((hit, index) => ({
      id: `${group.id}:${index}:${hit.item.id}`,
      hit,
      group: groupLabel(group, text),
    }))
  );

export function searchStatus(
  groups: readonly SearchGroup[],
  canSubmit: boolean,
  text: MapMessages
): string[] {
  const loading = groups.some((group) => group.loading);
  const failed = groups.filter((group) => group.error);
  const empty =
    groups.length > 0 && !loading && groups.every((g) => g.hits.length === 0 && !g.error);
  return [
    ...(loading ? [text.searching] : []),
    ...failed.map((group) => text.searchFailed(groupLabel(group, text))),
    ...(empty ? [text.nothingFound] : []),
    ...(canSubmit && !loading ? [text.pressEnter] : []),
  ];
}

/** What to say about the sources: loading, failed, or not asked for so large an area */
export function sourceStatus(
  sources: readonly MapSource[],
  states: Readonly<Record<string, SourceState>>,
  text: MapMessages
): { lines: string[]; failed: boolean } {
  const shown = sources.flatMap((source) => {
    const state = states[source.id];
    return state && !state.hidden ? [{ name: source.label ?? source.id, state }] : [];
  });
  return {
    lines: shown.flatMap(({ name, state }) => {
      if (state.loading) return [text.loading(name)];
      if (state.error) return [text.sourceFailed(name)];
      return state.zoomIn ? [text.zoomIn(name)] : [];
    }),
    failed: shown.some(({ state }) => state.error && !state.loading),
  };
}
