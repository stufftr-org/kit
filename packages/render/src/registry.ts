/**
 * @stufftr/render - The registered components, fields and actions as the catalog and as the
 * renderer's components (#693). The catalog is built again when something registers (a stub that
 * loaded, an app's own component).
 */

import type { FieldType, PostField } from '@stufftr/manifest/types';
import { listActions, onActionsChange } from '@stufftr/plugins/actions';
import { type Component, listComponents, onComponentsChange } from '@stufftr/plugins/components';
import { listFields, onFieldsChange } from '@stufftr/plugins/fields';
import type { FieldPlugin } from '@stufftr/plugins/types';
import { type BuiltCatalog, buildCatalog, type CatalogEntry, type CatalogSource } from './catalog';
import {
  type ComponentLookup,
  type PropertyContext,
  type RenderComponent,
  typeName,
} from './components';
import './renderComponents';

/** What's registered now */
export const registeredContracts = (): CatalogSource => ({
  components: listComponents(),
  fields: listFields(),
  actions: listActions(),
});

let cached: BuiltCatalog | undefined;
let watching = false;

/** The catalog of what's registered (built once, and again after a registration) */
export function registeredCatalog(): BuiltCatalog {
  if (!watching) {
    const reset = () => {
      cached = undefined;
    };
    onComponentsChange(reset);
    onFieldsChange(reset);
    onActionsChange(reset);
    watching = true;
  }
  cached ??= buildCatalog(registeredContracts());
  return cached;
}

/** The field type of a field element: its `type`, else the plugin's that fits its schema */
function fieldType(field: FieldPlugin, props: Readonly<Record<string, unknown>>): FieldType {
  if (typeof props.type === 'string') return props.type as FieldType;
  const types = [field.type].flat();
  const schema = props.schema as Record<string, unknown> | undefined;
  const list = schema?.type === 'array';
  return types.find((type) => type.endsWith('[]') === list) ?? (types[0] as FieldType);
}

const TEXTS = ['label', 'placeholder', 'description'] as const;
const OWN = new Set([
  'type',
  'schema',
  'required',
  'mapTo',
  'mapBehavior',
  'attachTo',
  'checks',
  'value',
  ...TEXTS,
]);

/**
 * The field a plugin's element takes (`.field`, a `PostField`) from an element's props: its
 * contract, texts and the plugin's own input
 */
export function postFieldOf(
  field: FieldPlugin,
  props: Readonly<Record<string, unknown>>,
  ctx: PropertyContext
): PostField {
  const input = Object.fromEntries(Object.entries(props).filter(([name]) => !OWN.has(name)));
  const metadata = Object.fromEntries(
    TEXTS.filter((name) => typeof props[name] === 'string').map((name) => [name, props[name]])
  );
  return {
    id: ctx.id,
    type: fieldType(field, props),
    uiPlugin: field.id,
    input: { ...input, ...(props.schema === undefined ? {} : { value: { schema: props.schema } }) },
    mapTo: (props.mapTo as PostField['mapTo'] | undefined) ?? [],
    ...(typeof props.mapBehavior === 'string'
      ? { mapBehavior: props.mapBehavior as PostField['mapBehavior'] }
      : {}),
    ...(props.required === true ? { required: true } : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    ...(typeof props.attachTo === 'string' ? { attachTo: props.attachTo } : {}),
  } as PostField;
}

/** The element every field is drawn in (`<str-field-frame>` of `/web`): label, hint, error */
export const FIELD_FRAME = 'str-field-frame';

const fieldComponent = (field: FieldPlugin, entry: CatalogEntry): RenderComponent => ({
  type: entry.type,
  // The frame draws the plugin's element in it, or a native input for a built-in field
  tagName: () => FIELD_FRAME,
  ...(field.load ? { load: field.load } : {}),
  props: Object.keys(entry.props.properties),
  slots: entry.slots,
  field: true,
  events: { value: 'str-value-changed', change: 'str-value-changed' },
  outputValue: (_output, event) =>
    ((event as CustomEvent).detail as { value?: unknown } | null)?.value,
  // The frame takes `.value`, `.field`, `.error` (#559) and `.mode`
  properties: (props, ctx) => ({
    value: props.value,
    mode: ctx.mode,
    field: ctx.field ?? postFieldOf(field, props, ctx),
    ...(ctx.errors?.[0] === undefined ? {} : { error: ctx.errors[0] }),
  }),
});

/** A list's lock from the host app (`/host/lockFilters`, #700), which wins over the manifest's */
function hostLock(component: Component, ctx: PropertyContext): Record<string, unknown> {
  const lock = (ctx.state.host as { lockFilters?: unknown } | undefined)?.lockFilters;
  const schema = component.input as { properties?: Record<string, unknown> } | undefined;
  return lock !== undefined && schema?.properties?.lockFilters ? { hostLockFilters: lock } : {};
}

const viewComponent = (component: Component, entry: CatalogEntry): RenderComponent => ({
  type: entry.type,
  tagName: () => component.tagName,
  ...(component.load ? { load: component.load } : {}),
  props: Object.keys(entry.props.properties),
  slots: entry.slots,
  events: component.events ?? {},
  ...(component.scope ? { scope: component.scope } : {}),
  ...(component.viewOnly ? { viewOnly: true } : {}),
  // A post or dashboard element also takes the mode it's drawn in (compose, edit, view)
  properties: (props: Readonly<Record<string, unknown>>, ctx: PropertyContext) => ({
    ...(component.properties?.(props, { id: ctx.id }) ?? props),
    ...(component.scope ? { mode: ctx.mode } : {}),
    ...hostLock(component, ctx),
  }),
});

/** The renderer's component of each type, from the registries and the catalog */
export const registryLookup: ComponentLookup = (type) => {
  const entry = registeredCatalog().entries.get(type);
  if (!entry) return undefined;
  if (entry.kind === 'field') {
    const field = listFields().find((f) => f.id === entry.id);
    return field ? fieldComponent(field, entry) : undefined;
  }
  const component = listComponents().find((c) => c.id === entry.id);
  return component ? viewComponent(component, entry) : undefined;
};

/**
 * The props a new element of `type` starts with in an editor (#697): a field plugin's element
 * starts as a field, its value type and an empty `mapTo` for the author to fill (the loader names
 * what's missing); other elements start empty
 */
export function newElementProps(type: string): Record<string, unknown> {
  const field = listFields().find((plugin) => typeName(plugin.id) === type);
  if (!field) return {};
  const valueType = [field.type].flat()[0];
  return { ...(valueType ? { type: valueType } : {}), mapTo: [] };
}
