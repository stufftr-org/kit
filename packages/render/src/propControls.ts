/**
 * @stufftr/render - The control a composer shows for a prop, from its contract (#697): a choice
 * for an `enum`, a text, number or checkbox for plain values, JSON for the rest and for a value
 * bound to state (`$state`, `$bindState`, …). Parsing what was typed back is here too.
 */

import type { Result } from '@stufftr/core/helpers/result';

export type ControlKind = 'choice' | 'text' | 'number' | 'checkbox' | 'json';

type Schema = Record<string, unknown>;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A schema's plain type, if it has one (an `anyOf` of one plain type and expressions too) */
function plainType(schema: Schema): string | undefined {
  if (typeof schema.type === 'string') return schema.type;
  const options = Array.isArray(schema.anyOf) ? (schema.anyOf as Schema[]) : [];
  const types = options.map((option) => option.type).filter((type) => typeof type === 'string');
  return types.length === 1 ? (types[0] as string) : undefined;
}

/** The control for a prop's value */
export function controlKind(schema: Schema, value: unknown): ControlKind {
  if (isObject(value) || Array.isArray(value)) return 'json';
  if (Array.isArray(schema.enum) && schema.enum.every((item) => typeof item === 'string'))
    return 'choice';
  // Without a contract (a type not registered here), the value's own type
  const type =
    plainType(schema) ?? (value === undefined || value === null ? undefined : typeof value);
  if (type === 'string') return 'text';
  if (type === 'integer' || type === 'number') return 'number';
  if (type === 'boolean') return 'checkbox';
  return 'json';
}

/** A value as its control shows it */
export const controlText = (kind: ControlKind, value: unknown): string =>
  value === undefined ? '' : kind === 'json' ? JSON.stringify(value, null, 2) : String(value);

/** What was typed, as the prop's value (`undefined`: the prop is removed) */
export function parseControl(
  kind: ControlKind,
  text: string,
  checked = false
): Result<unknown, string> {
  if (kind === 'checkbox') return { success: true, data: checked ? true : undefined };
  if (text.trim() === '') return { success: true, data: undefined };
  if (kind === 'number') {
    const number = Number(text);
    return Number.isFinite(number)
      ? { success: true, data: number }
      : { success: false, error: text };
  }
  if (kind !== 'json') return { success: true, data: text };
  try {
    return { success: true, data: JSON.parse(text) as unknown };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : text };
  }
}
