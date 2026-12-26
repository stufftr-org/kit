/**
 * @stufftr/web/row-visibility - Which fields of a group's row show (#907): the group draws its rows
 * itself, so it asks here for its fields' `visible`. `$item` reads the row the field is in, `$state`
 * the page (`/post/…`, `/host/…`) as everywhere. No elements: importing it loads none.
 */

import { isShown } from '@stufftr/json-render-lit/resolve';
import type { GroupRow } from '@stufftr/manifest/groupFields';
import type { GroupedField, PostField } from '@stufftr/manifest/types';
import { drawingRender } from './postsAround';

type Visible = Parameters<typeof isShown>[0];

/**
 * The ids of `fields` their `visible` hides in the row `row` (its place in the list: `index`) of the
 * group `element` draws. `values`: the post's, for a form outside a `<str-render>`
 */
export function hiddenInRow(
  element: Element,
  fields: readonly PostField[],
  row: GroupRow,
  index: number,
  values: Readonly<Record<string, unknown>> = {}
): string[] {
  const conditional = fields.filter((field) => (field as GroupedField).visible !== undefined);
  if (conditional.length === 0) return [];
  const state = drawingRender(element)?.runtime?.state() ?? { post: values };
  const context = { stateModel: state, repeatItem: row, repeatIndex: index };
  return conditional
    .filter((field) => !isShown((field as GroupedField).visible as Visible, context))
    .map((field) => field.id);
}
