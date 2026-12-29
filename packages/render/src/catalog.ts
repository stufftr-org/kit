/**
 * @stufftr/render - The catalog (#693): json-render's description of the components and actions
 * a spec may use, built from the contracts packages register as JSON Schema
 * (`registerComponent`, `registerField`, `registerAction`). No Zod here (Q24 on #698): drawing
 * reads the entries as they are; checking a spec compiles them with Zod's `z.fromJSONSchema` into
 * json-render's catalog only then (`catalogCheck`), so a page that only draws loads no Zod of ours.
 * No Zod schema is written per component.
 *
 * - An element `type` is the registry id in PascalCase (`str-date-picker` → `StrDatePicker`,
 *   `stars` → `StrStars`; `typeName`).
 * - A field's props are the props every field shares (`FIELD_PROPS`) and its plugin's own input;
 *   a component's are its `input`. Contracts are strict: an undeclared prop is an error.
 * - A stub without a contract isn't in the catalog until it has loaded (`loadSpecTypes`).
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { type ComponentVersion, FIRST_COMPONENT_VERSION } from '@stufftr/manifest/envelope';
import { FIELD_PROPS } from '@stufftr/manifest/fieldProps';
import type { Action } from '@stufftr/plugins/actions';
import type { Component } from '@stufftr/plugins/components';
import type { FieldPlugin } from '@stufftr/plugins/types';
import { typeName } from './components';

/** One component of the catalog, from a registered component or field */
export interface CatalogEntry {
  type: string;
  /** Its registry id */
  id: string;
  /** Its contract's version (the component's or field's `version`, default `"0.1"`; ADR-0024) */
  version: ComponentVersion;
  /** A field holds a post value; a view shows things (lists, layout, buttons) */
  kind: 'field' | 'view';
  /** Its props, a strict JSON Schema object */
  props: { type: 'object'; additionalProperties: false; properties: Record<string, JsonSchema> };
  /** Its slots: `default` for `children`, others named */
  slots: readonly string[];
  /** The events a spec may handle in `on` */
  events: readonly string[];
  scope?: 'post' | 'dashboard';
  description: string;
}

/** What the catalog is built from (default: what's registered, `registeredContracts`) */
export interface CatalogSource {
  components: readonly Component[];
  fields: readonly FieldPlugin[];
  actions: readonly Action[];
}

/** The built catalog: our entries by type (json-render's, compiled with Zod: `catalogCheck`) */
export interface BuiltCatalog {
  entries: ReadonlyMap<string, CatalogEntry>;
  /** Registered entries without a contract yet (stubs not loaded), by type */
  stubs: ReadonlyMap<string, { id: string; load: () => Promise<unknown> }>;
  /** The actions a spec may name (besides the built-in ones), with their params' contract */
  actions: ReadonlyMap<string, JsonSchema>;
}

/** The events of every field: its value changed */
const FIELD_EVENTS = ['change'];

/** `publish`: a post publishes its values (`StrPost`, #695) */
export const PUBLISH_ACTION = 'publish';
export const PUBLISH_PARAMS: JsonSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {},
};

const propertiesOf = (schema: JsonSchema | undefined): Record<string, JsonSchema> | undefined => {
  if (typeof schema !== 'object') return undefined;
  const properties = schema.properties;
  return typeof properties === 'object' && properties !== null
    ? (properties as Record<string, JsonSchema>)
    : undefined;
};

/**
 * Titles of props whose key doesn't read as English when split (UI finding 5 on #691); other keys
 * get theirs from the key: `hideEmpty` → "Hide empty".
 */
const PROP_TITLES: Readonly<Record<string, string>> = {
  alt: 'Alternative text',
  dTagSuffix: '"d" tag suffix',
  dTagTemplate: '"d" tag template',
  entityId: 'Entity',
  ids: 'IDs',
  itemHide: 'Hide in items',
  src: 'Address',
  wikiConfig: 'Wiki settings',
};

/** A prop's English title (JSON Schema `title`): from the table above, else from its key */
export const propTitle = (name: string): string => {
  const known = PROP_TITLES[name];
  if (known) return known;
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Each prop with a `title` for editors' labels, unless its contract gives one (`propTitle`) */
export const titled = (properties: Record<string, JsonSchema>): Record<string, JsonSchema> =>
  Object.fromEntries(
    Object.entries(properties).map(([name, schema]) => [
      name,
      typeof schema === 'object' ? { title: propTitle(name), ...schema } : schema,
    ])
  );

const strict = (properties: Record<string, JsonSchema>, required?: unknown) => ({
  type: 'object' as const,
  additionalProperties: false as const,
  properties: titled(properties),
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
    version: field.version ?? FIRST_COMPONENT_VERSION,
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
    description: fieldDescription(field),
  };
}

/** What a field is (its input's `description`), with the types of its values */
const fieldDescription = (field: FieldPlugin): string => {
  const values = `values of type ${[field.type].flat().join(' or ')}`;
  const own =
    typeof field.input === 'object' && typeof field.input.description === 'string'
      ? field.input.description
      : undefined;
  return own ? `${own} (a field, ${values})` : `A field (${field.id}), ${values}`;
};

/** A component's props: its `input`, strict */
export function componentEntry(component: Component): CatalogEntry | undefined {
  const own = propertiesOf(component.input);
  if (!own && component.input !== undefined) return undefined;
  if (!own && component.load) return undefined;
  const required = typeof component.input === 'object' ? component.input.required : undefined;
  return {
    type: typeName(component.id),
    id: component.id,
    version: component.version ?? FIRST_COMPONENT_VERSION,
    kind: 'view',
    props: strict(own ?? {}, required),
    slots: component.slots ?? [],
    events: Object.keys(component.events ?? {}),
    ...(component.scope ? { scope: component.scope } : {}),
    description:
      typeof component.input === 'object' && typeof component.input.description === 'string'
        ? component.input.description
        : component.id,
  };
}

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

  return { entries, stubs, actions };
}
