/**
 * @stufftr/plugins/cells - The field plugins' texts in a group's table (#558): what
 * `@stufftr/manifest/groupCell` doesn't write itself, as the plugin writes it in a tag
 */

import type { CellCodec } from '@stufftr/manifest/groupCell';
import { getField } from './fields';

/** Reads and writes cells with the registered plugins (`deserializeValue`, `serializeValue`) */
export const pluginCells: CellCodec = {
  serialize: (value, field) => getField(field.uiPlugin)?.serializeValue?.(value, field),
  idsOf: (value, field) => getField(field.uiPlugin)?.ids?.all?.(value),
  fromThing: (thing, field) => getField(field.uiPlugin)?.ids?.from?.(thing),
  deserialize: (text, field) => getField(field.uiPlugin)?.deserializeValue?.(text, field),
};
