/**
 * @stufftr/manifest/structureIssues - The checks JSON Schema can't say, as load issues (#651)
 *
 * One validator: `loadManifest` reports what `validateManifest` finds besides the format's schema
 * (an `attachTo` naming a missing field or itself, a `tag` target without `tagName`, a `table`
 * target off kind 30818, a kind outside 0–65535, several default formats, a format kind no field
 * maps to, enum options), and a composer checks the same for a manifest written in code.
 */

import type { ManifestIssue } from './loader';
import { validateManifest } from './manifest';
import type { NostrPostManifest } from './types';

/** `validateManifest` codes the format's schema or the loader already reports */
const COVERED = new Set([
  'MISSING_MANIFEST_ID',
  'MISSING_FIELDS',
  'MISSING_VERSION',
  'MISSING_FIELD_ID',
  'MISSING_UI_PLUGIN',
  'MISSING_MAP_TARGET',
  'INVALID_FIELD_METADATA',
  'DUPLICATE_FIELD_ID',
]);

/** `fields.<id>.mapTo` → `/fields/<index>/mapTo`, `publishFormats.0.kinds` → `/publishFormats/0/kinds` */
function pointerOf(manifest: NostrPostManifest, field: string): string {
  const [head, key, ...rest] = field.split('.');
  if (head === 'fields' && key !== undefined) {
    const index = manifest.fields.findIndex((f) => f.id === key);
    return ['', 'fields', index < 0 ? key : String(index), ...rest].join('/');
  }
  return `/${field.split('.').join('/')}`;
}

/** The structure codes, as issue codes (`structure`, with the code as `detail`) */
export const STRUCTURE_CODE = 'structure';

/** What `validateManifest` finds that the schema doesn't, as `event` issues */
export function structureIssues(manifest: NostrPostManifest): ManifestIssue[] {
  if (!Array.isArray(manifest.fields)) return [];
  const checked = validateManifest(manifest);
  if (checked.success) return [];
  return checked.error
    .filter((error) => !COVERED.has(error.code))
    .map((error) => ({
      severity: 'event' as const,
      code: STRUCTURE_CODE,
      path: pointerOf(manifest, error.field),
      detail: error.code,
    }));
}
