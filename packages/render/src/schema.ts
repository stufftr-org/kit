/**
 * @stufftr/render - The spec schema stufftr's renderer reads: json-render's flat spec (`root`,
 * `elements` by id, `state`), with each element's `type`, `props`, `children`, named `slots`,
 * `on`, `visible`, `repeat` and `watch` (#692). It is json-render's React schema with one change:
 * `children` may be left out on an element that has none (json-render's own types and
 * `validateSpec` already treat it as optional).
 */

import { type BuiltInAction, defineSchema } from '@json-render/core';

/** The body format this renderer reads, as a manifest's `body` names it */
export const RENDER_FORMAT = 'json-render';

/**
 * The versions of the format this renderer reads, most preferred first: json-render changes
 * things in minor versions, so a body is read only in a version listed here (#694)
 */
export const RENDER_VERSIONS: readonly string[] = ['0.24'];

/** Actions every spec may use without a catalog entry (json-render's, run by the renderer) */
export const BUILT_IN_ACTIONS: readonly BuiltInAction[] = [
  {
    name: 'setState',
    description: 'Sets the value at statePath. Params: { statePath: string, value: any }',
  },
  {
    name: 'pushState',
    description:
      'Appends value to the array at statePath. Params: { statePath: string, value: any, clearStatePath?: string }. "$id" in value becomes a new id.',
  },
  {
    name: 'removeState',
    description:
      'Removes the item at index from the array at statePath. Params: { statePath: string, index: number }',
  },
  {
    name: 'validateForm',
    description:
      'Checks every field with checks and writes { valid, errors } to statePath (default /formValidation). Params: { statePath?: string }',
  },
];

/** The spec and catalog shapes, for `defineCatalog` */
export const renderSchema = defineSchema(
  (s) => ({
    spec: s.object({
      root: s.string(),
      elements: s.record(
        s.object({
          type: s.ref('catalog.components'),
          props: s.propsOf('catalog.components'),
          children: { ...s.array(s.string()), ...s.optional() },
          slots: { ...s.record(s.array(s.string())), ...s.optional() },
          on: { ...s.eventsOf('catalog.components'), ...s.optional() },
          visible: { ...s.any(), ...s.optional() },
          repeat: { ...s.any(), ...s.optional() },
          watch: { ...s.any(), ...s.optional() },
        })
      ),
      state: { ...s.record(s.any()), ...s.optional() },
    }),
    catalog: s.object({
      components: s.map({
        props: s.zod(),
        slots: s.array(s.string()),
        events: s.array(s.string()),
        description: s.string(),
      }),
      actions: s.map({
        params: s.zod(),
        description: s.string(),
      }),
    }),
  }),
  { builtInActions: [...BUILT_IN_ACTIONS] }
);
