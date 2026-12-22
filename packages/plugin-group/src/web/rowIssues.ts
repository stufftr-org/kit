/**
 * The issues of the fields in a group's rows (#705 review): each input fires `str-field-issues`
 * with its own, and an empty list clears only that input's. The group keeps the latest of each
 * and passes on their union, so row 2 clearing its issues doesn't clear row 1's on the group's frame
 */

export const FIELD_ISSUES_EVENT = 'str-field-issues';

export interface RowIssues {
  errors: string[];
  warnings: string[];
}

const texts = (list: unknown): string[] =>
  Array.isArray(list) ? list.filter((item): item is string => typeof item === 'string') : [];

/** Records an input's issues (dropping inputs no longer on the page); returns them all together */
export function combineIssues(
  byInput: Map<EventTarget, RowIssues>,
  from: EventTarget,
  detail: unknown
): RowIssues {
  const d = (detail ?? {}) as { errors?: unknown; warnings?: unknown };
  byInput.set(from, { errors: texts(d.errors), warnings: texts(d.warnings) });
  for (const input of [...byInput.keys()])
    if (typeof Node !== 'undefined' && input instanceof Node && !input.isConnected)
      byInput.delete(input);
  const all = [...byInput.values()];
  return {
    errors: [...new Set(all.flatMap((i) => i.errors))],
    warnings: [...new Set(all.flatMap((i) => i.warnings))],
  };
}
