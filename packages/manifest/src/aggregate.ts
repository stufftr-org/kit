/**
 * @stufftr/manifest/aggregate - Aggregations: numbers about posts, as data (#557 item 15)
 *
 * A fixed set of operations (Vega-Lite's: count, sum, mean, median, min, max, distinct), so any
 * client computes them the same way and nothing runs. Values on different scales (stars 1–5, a
 * score 1–10) are compared with `normalize`: each scaled to 0–1 by its field's range (its schema's
 * `minimum` and `maximum`), weighted. Formulas over the results are JSON Logic (`rules`).
 */

import { evaluateRule } from './rules';
import type { Aggregation, NostrPostManifest, PostField } from './types';
import { schemaNumber } from './valueSchema';

/** One post's values: by field id, and the manifest it was made with (its id) */
export interface AggregateRow {
  manifest?: string;
  values: Readonly<Record<string, unknown>>;
}

/** A result: one value, or one per group (`groupBy`) */
export type AggregateValue = number | undefined | Readonly<Record<string, number | undefined>>;

/** A field's range for `normalize`; default its schema's `minimum`/`maximum` */
export type FieldRange = (
  manifest: string | undefined,
  field: string
) => [number, number] | undefined;

export interface AggregateOptions {
  range?: FieldRange;
  /** The manifest's `constants`, for formulas */
  constants?: Readonly<Record<string, unknown>>;
}

const numeric = (value: unknown): number | undefined => {
  const n =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value)
        : NaN;
  return Number.isFinite(n) ? n : undefined;
};

const median = (sorted: number[]): number | undefined => {
  if (sorted.length === 0) return undefined;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

type OpAggregation = Extract<Aggregation, { op: string }>;
type Source = { manifest?: string; field: string; weight?: number };

/** One row's [value, weight] for one source field, scaled to 0–1 with `normalize` */
function rowValue(
  row: AggregateRow,
  source: Source,
  normalize: boolean | undefined,
  range: FieldRange | undefined
): [unknown, number][] {
  if (source.manifest !== undefined && row.manifest !== source.manifest) return [];
  const raw = row.values[source.field];
  if (raw === undefined || raw === null || raw === '') return [];
  const weight = source.weight ?? 1;
  if (!normalize) return [[raw, weight]];
  const n = numeric(raw);
  const bounds = range?.(source.manifest ?? row.manifest, source.field);
  if (n === undefined || !bounds || bounds[1] === bounds[0]) return [];
  return [[(n - bounds[0]) / (bounds[1] - bounds[0]), weight]];
}

/** [value, weight] of each row, for the aggregation's field or fields */
const weighted = (
  aggregation: OpAggregation,
  rows: readonly AggregateRow[],
  range: FieldRange | undefined
): [unknown, number][] => {
  const sources: Source[] =
    aggregation.fields ?? (aggregation.field ? [{ field: aggregation.field }] : []);
  return rows.flatMap((row) =>
    sources.flatMap((source) => rowValue(row, source, aggregation.normalize, range))
  );
};

function compute(
  aggregation: OpAggregation,
  rows: readonly AggregateRow[],
  range: FieldRange | undefined
): number | undefined {
  if (aggregation.op === 'count' && !aggregation.field && !aggregation.fields) return rows.length;
  const pairs = weighted(aggregation, rows, range);
  if (aggregation.op === 'count') return pairs.length;
  if (aggregation.op === 'distinct') return new Set(pairs.map(([v]) => JSON.stringify(v))).size;
  const numbers = pairs.flatMap(([v, w]) => {
    const n = numeric(v);
    return n === undefined ? [] : [[n, w] as [number, number]];
  });
  if (numbers.length === 0) return aggregation.op === 'sum' ? 0 : undefined;
  const values = numbers.map(([n]) => n);
  switch (aggregation.op) {
    case 'sum':
      return numbers.reduce((s, [n, w]) => s + n * w, 0);
    case 'mean': {
      const weights = numbers.reduce((s, [, w]) => s + w, 0);
      return weights === 0 ? undefined : numbers.reduce((s, [n, w]) => s + n * w, 0) / weights;
    }
    case 'median':
      return median([...values].sort((a, b) => a - b));
    case 'min':
      return Math.min(...values);
    case 'max':
      return Math.max(...values);
  }
  return undefined;
}

/** The rows by each value of the `groupBy` field (a list value counts in each of its groups) */
function groupRows(rows: readonly AggregateRow[], groupBy: string): Map<string, AggregateRow[]> {
  const groups = new Map<string, AggregateRow[]>();
  for (const row of rows) {
    const key = row.values[groupBy];
    if (key === undefined || key === null) continue;
    for (const k of [key].flat()) groups.set(String(k), [...(groups.get(String(k)) ?? []), row]);
  }
  return groups;
}

/**
 * Computes aggregations over posts, in order: a formula sees the results before it (by `as`)
 * and `constants`. Returns the results by `as`.
 */
export function aggregate(
  aggregations: readonly Aggregation[],
  rows: readonly AggregateRow[],
  options: AggregateOptions = {}
): Record<string, AggregateValue> {
  const results: Record<string, AggregateValue> = {};
  for (const aggregation of aggregations) {
    if ('formula' in aggregation) {
      const value = evaluateRule(aggregation.formula, { ...results, constants: options.constants });
      results[aggregation.as] = value.success ? numeric(value.data) : undefined;
    } else if (aggregation.groupBy) {
      const groups = groupRows(rows, aggregation.groupBy);
      results[aggregation.as] = Object.fromEntries(
        [...groups].map(([key, group]) => [key, compute(aggregation, group, options.range)])
      );
    } else {
      results[aggregation.as] = compute(aggregation, rows, options.range);
    }
  }
  return results;
}

/** A field's range from its schema (`minimum`, `maximum`), e.g. for `normalize` */
export const schemaRange = (field: PostField | undefined): [number, number] | undefined => {
  if (!field) return undefined;
  const min = schemaNumber(field, 'minimum');
  const max = schemaNumber(field, 'maximum');
  return min === undefined || max === undefined ? undefined : [min, max];
};

/** `range` for `aggregate` from known manifests (by id) */
export const manifestRanges =
  (manifests: readonly NostrPostManifest[]): FieldRange =>
  (manifest, field) =>
    schemaRange(
      manifests
        .find((m) => manifest === undefined || m.id === manifest)
        ?.fields.find((f) => f.id === field)
    );
