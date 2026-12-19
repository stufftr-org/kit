/**
 * @stufftr/render - The catalog (#693): json-render's description of the components and actions
 * a spec may use, built from the contracts packages register as JSON Schema
 * (`registerComponent`, `registerField`, `registerAction`) with Zod's `z.fromJSONSchema`; no Zod
 * schema is written per component.
 *
 * - An element `type` is the registry id in PascalCase (`str-date-picker` → `StrDatePicker`,
 *   `stars` → `StrStars`; `typeName`).
 * - A field's props are the props every field shares (`FIELD_PROPS`) and its plugin's own input;
 *   a component's are its `input`. Contracts are strict: an undeclared prop is an error.
 * - A stub without a contract isn't in the catalog until it has loaded (`loadSpecTypes`).
 */

import { type Catalog, defineCatalog } from '@json-render/core';
import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { FIELD_PROPS } from '@stufftr/manifest/fieldProps';
import type { Action } from '@stufftr/plugins/actions';
import type { Component } from '@stufftr/plugins/components';
import type { FieldPlugin } from '@stufftr/plugins/types';
import { z } from 'zod';
import { typeName } from './components';
import { renderSchema } from './schema';

// No `new Function`: the catalog is built under a strict CSP (no `unsafe-eval`) too
z.config({ jitless: true });

/** One component of the catalog, from a registered component or field */
export interface CatalogEntry {
  type: string;
  /** Its registry id */
  id: string;
  /** A field holds a post value; a view shows things (lists, layout, buttons) */
  kind: 'field' | 'view';
  /** Its props, a strict JSON Schema object */
  props: { type: 'object'; additionalProperties: false; properties: Record<string, JsonSchema> };
  /** Its slots: `default` for `children`, others named */
  slots: readonly string[];
  /** The events a spec may handle in `on` */
  events: readonly string[];
  scope?: 'post' | 'dashboard';
  /** The posts it is meant for, by their kinds (`Component.fits`) */
  fits?: { kinds: readonly number[] };
  description: string;
}

/** What the catalog is built from (default: what's registered, `registeredContracts`) */
export interface CatalogSource {
  components: readonly Component[];
  fields: readonly FieldPlugin[];
  actions: readonly Action[];
}

/** The built catalog: json-render's, and our entries by type */
export interface BuiltCatalog {
  catalog: Catalog;
  entries: ReadonlyMap<string, CatalogEntry>;
  /** Registered entries without a contract yet (stubs not loaded), by type */
  stubs: ReadonlyMap<string, { id: string; load: () => Promise<unknown> }>;
  /** The actions a spec may name (besides the built-in ones), with their params' contract */
  actions: ReadonlyMap<string, JsonSchema>;
}

interface CatalogDefinition {
  components: Record<
    string,
    { props: z.ZodType; slots: string[]; events: string[]; description: string }
  >;
  actions: Record<string, { params: z.ZodType; description: string }>;
}

/** The events of every field: its value changed */
const FIELD_EVENTS = ['change'];

/** `publish`: a post publishes its values (`StrPost`, #695) */
export const PUBLISH_ACTION = 'publish';
const PUBLISH_PARAMS: JsonSchema = { type: 'object', additionalProperties: false, properties: {} };

const propertiesOf = (schema: JsonSchema | undefined): Record<string, JsonSchema> | undefined => {
  if (typeof schema !== 'object') return undefined;
  const properties = schema.properties;
  return typeof properties === 'object' && properties !== null
    ? (properties as Record<string, JsonSchema>)
    : undefined;
};

const strict = (properties: Record<string, JsonSchema>, required?: unknown) => ({
  type: 'object' as const,
  additionalProperties: false as const,
  properties,
  ...(Array.isArray(required) && required.length > 0 ? { required } : {}),
});

/** A field's props: the shared field props, its plugin's input, its value as the plugin takes it */
export function fieldEntry(field: FieldPlugin): CatalogEntry | undefined {
  const own = propertiesOf(field.input);
  if (!own) return undefined;
  const { value, ...input } = own;
  const shared = FIELD_PROPS.value;
  const required = typeof field.input === 'object' ? field.input.required : undefined;
  return {
    type: typeName(field.id),
    id: field.id,
    kind: 'field',
    props: strict(
      {
        ...input,
        ...FIELD_PROPS,
        value:
          typeof value === 'object' && typeof shared === 'object'
            ? { ...value, ...shared }
            : (shared ?? {}),
      },
      Array.isArray(required) ? required.filter((name) => name !== 'value') : undefined
    ),
    slots: [],
    events: FIELD_EVENTS,
    ...(field.fits ? { fits: field.fits } : {}),
    description: `A field (${field.id}), values of type ${[field.type].flat().join(' or ')}`,
  };
}

/** A component's props: its `input`, strict */
export function componentEntry(component: Component): CatalogEntry | undefined {
  const own = propertiesOf(component.input);
  if (!own && component.input !== undefined) return undefined;
  if (!own && component.load) return undefined;
  const required = typeof component.input === 'object' ? component.input.required : undefined;
  return {
    type: typeName(component.id),
    id: component.id,
    kind: 'view',
    props: strict(own ?? {}, required),
    slots: component.slots ?? [],
    events: Object.keys(component.events ?? {}),
    ...(component.scope ? { scope: component.scope } : {}),
    ...(component.fits ? { fits: component.fits } : {}),
    description:
      typeof component.input === 'object' && typeof component.input.description === 'string'
        ? component.input.description
        : component.id,
  };
}

const zod = (schema: JsonSchema): z.ZodType => z.fromJSONSchema(schema as never) as z.ZodType;

/** Builds the catalog from the given contracts */
export function buildCatalog(source: CatalogSource): BuiltCatalog {
  const entries = new Map<string, CatalogEntry>();
  const stubs = new Map<string, { id: string; load: () => Promise<unknown> }>();
  const add = (entry: CatalogEntry | undefined, id: string, load?: () => Promise<unknown>) => {
    if (entry) entries.set(entry.type, entry);
    else if (load) stubs.set(typeName(id), { id, load });
  };
  // Fields after components: a field and a component of one type would clash (#693 renamed them)
  for (const component of source.components)
    add(componentEntry(component), component.id, component.load);
  for (const field of source.fields) add(fieldEntry(field), field.id, field.load);
  for (const type of entries.keys()) stubs.delete(type);

  const actions = new Map<string, JsonSchema>([[PUBLISH_ACTION, PUBLISH_PARAMS]]);
  for (const action of source.actions) {
    if (action.field) continue; // A field action runs on its field, not from `on`
    actions.set(action.id, action.input ?? { type: 'object' });
  }

  const definition: CatalogDefinition = {
    components: Object.fromEntries(
      [...entries.values()].map((entry) => [
        entry.type,
        {
          props: zod(entry.props),
          slots: [...entry.slots],
          events: [...entry.events],
          description: entry.description,
        },
      ])
    ),
    actions: Object.fromEntries(
      [...actions].map(([name, params]) => [
        name,
        { params: zod(params), description: name === PUBLISH_ACTION ? 'Publishes the post' : name },
      ])
    ),
  };
  const catalog = defineCatalog(renderSchema, definition) as unknown as Catalog;
  return { catalog, entries, stubs, actions };
}
