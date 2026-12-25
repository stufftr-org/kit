/** @stufftr/manifest/fieldType - The short form (`type`) a value's schema stands for (#651) */

import { FORMAT_DEFS_ID } from './formatDefs';
import type { FieldType } from './types';

/** The short form a schema stands for (`type`), for a field written with only its schema */
export function typeFromSchema(schema: unknown): FieldType {
  if (typeof schema !== 'object' || schema === null) return 'string';
  const s = schema as Record<string, unknown>;
  const ref = typeof s.$ref === 'string' ? s.$ref : '';
  const def = ref.startsWith(`${FORMAT_DEFS_ID}#/$defs/`) ? ref.split('/').pop() : undefined;
  if (def === 'geo' || def === 'ref' || def === 'date' || def === 'profile') return def;
  if (Array.isArray(s.enum)) return 'enum';
  const type = Array.isArray(s.type) ? s.type[0] : s.type;
  if (type === 'array') {
    const item = typeFromSchema(s.items);
    return (item.endsWith('[]') ? item : `${item}[]`) as FieldType;
  }
  if (type === 'number' || type === 'integer') return 'number';
  if (type === 'boolean') return 'boolean';
  if (type === 'object') return 'object';
  return 'string';
}
