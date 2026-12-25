/**
 * @stufftr/core/helpers/compare - Comparing for `sort` (#705: one tie-break, where several copies
 * differed on equal values)
 */

/** Text in code-unit order, as a tie-break: below 0, 0 or above 0, and 0 only for equal text */
export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Events newest first; of the same second, the lower id first (NIP-01's rule for which version of
 * a replaceable event stands)
 */
export const newestFirst = (
  a: { created_at: number; id: string },
  b: { created_at: number; id: string }
): number => b.created_at - a.created_at || compareText(a.id, b.id);
