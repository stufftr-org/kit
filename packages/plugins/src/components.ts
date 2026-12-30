/**
 * @stufftr/plugins/components - Components: elements a dashboard places by registry id (ADR-0010,
 * ADR-0016), with their contract: `input` (their attributes) and `output`, as JSON Schema. Each
 * platform registers its own implementation under the same id.
 *
 * In a manifest's body (a json-render spec, #691) an element's `type` is the id in PascalCase,
 * `Str` and the rest of the id without `str-` (`str-date-picker` → `StrDatePicker`; #693). Inputs
 * a spec may bind to state are marked `x-bindable: true` in `input`; contracts are strict
 * (`additionalProperties: false`). `stores` says where the reader's own data may be kept and who
 * reads it (ADR-0033); an input that names some of it (`stores: 'open'`), such as which chat is
 * open, takes values the manifest may not read: the state path it is bound to gives them to such
 * inputs only, the rest of the manifest sees `true`. The element shows such a value and never
 * sends it. A stub carries only `id` and `load`: its contract registers
 * when it loads.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';
import { mayRead, type StoreData, type Stores } from '@stufftr/core/helpers/stores';
import { BINDABLE } from '@stufftr/manifest/fieldProps';

export interface Component {
  /** Its registry id, as data names it; renaming one is a breaking change */
  id: string;
  /**
   * Its contract's version (default `"0.1"`, a string like `"0.2"`), raised by a breaking change to `input` (ADR-0024): a
   * manifest records the version it was written for (`components`), and older props are migrated
   * (`registerPropsMigration`, `@stufftr/plugins/propsMigrations`) before drawing
   */
  version?: string;
  /** Its inputs (attributes), JSON Schema */
  input?: JsonSchema;
  /** What it gives out (events, values), JSON Schema */
  output?: JsonSchema;
  /**
   * The reader's own data it stores or shows: where it may go, how copies are merged, who reads it
   * (ADR-0033). An input's schema names the data it takes: `stores: '<name>'`
   */
  stores?: Stores;
  /** Data several components share, by the id its package registered it with, e.g. `services/ai` */
  uses?: readonly string[];
  /** The custom element that implements it on the web */
  tagName?: string;
  /**
   * The element's properties for the inputs given, where they aren't the same by name, e.g. `tags`
   * as a relay filter's `#t`. Gets only inputs the `input` contract names, and where it is drawn:
   * `id`, its element's id in the spec (a tab's id in its tabs)
   */
  properties?: (
    input: Readonly<Record<string, unknown>>,
    context: { id: string }
  ) => Record<string, unknown>;
  /**
   * The DOM event of each of its events: an output (its value is the event's `detail[<output>]`)
   * or a gesture without a value (`press` → `click`, `submit`)
   */
  events?: Readonly<Record<string, string>>;
  /** Where it places other elements: `default` (its children) and named slots */
  slots?: readonly string[];
  /** It gives what is inside it its own state: a post's (`StrPost`) or a dashboard's */
  scope?: 'post' | 'dashboard';
  /** It shows posts and has no part in composing one (a feed, an agenda): drawn as nothing in compose mode */
  viewOnly?: boolean;
  /**
   * The props with which it changes the whole page (a theme editor's `apply`): with one, it is drawn
   * only where the manifest is the page, not inside an app or another manifest (`/host/embedded`)
   */
  wholePage?: readonly string[];
  /**
   * With `wholePage`: it is drawn there too, with its `embedded` property set. It changes nothing
   * then, and may offer the app something (a theme editor its looks)
   */
  offers?: boolean;
  /** It takes the mode it's drawn in (`mode`: compose, edit, view), as a post does (a disclosure shows its content open in view mode) */
  takesMode?: boolean;
  load?: () => Promise<unknown>;
}

/**
 * A strict contract (`additionalProperties: false`) of `properties`; `bindable` lists the inputs a
 * spec may bind to state (default: all of them), marked `x-bindable`; `description` says what the
 * component is (the catalog's, the manifest JSON Schema's and the docs' description of it)
 */
export function strictInput(
  properties: Readonly<Record<string, JsonSchema>>,
  options: {
    required?: readonly string[];
    bindable?: readonly string[];
    description?: string;
  } = {}
): JsonSchema {
  const bindable = new Set(options.bindable ?? Object.keys(properties));
  return {
    type: 'object',
    ...(options.description ? { description: options.description } : {}),
    additionalProperties: false,
    ...(options.required && options.required.length > 0 ? { required: [...options.required] } : {}),
    properties: Object.fromEntries(
      Object.entries(properties).map(([name, schema]) => [
        name,
        bindable.has(name) && typeof schema === 'object' ? { ...schema, [BINDABLE]: true } : schema,
      ])
    ),
  };
}

// Module state: the components registered on this page
const components = createRegistry<Component>();

/** Registers a component; returns the function that removes it */
export const registerComponent = (component: Component): (() => void) =>
  components.register(component);

/** The component registered under `id` */
export const getComponent = (id: string): Component | undefined => components.get(id);

/** Loads a component registered as a stub, then answers `getComponent(id)` */
export const loadComponent = (id: string): Promise<Component | undefined> => components.load(id);

/** Calls `listener` whenever components are registered or removed */
export const onComponentsChange = (listener: () => void): (() => void) =>
  components.onChange(listener);

/** Every registered component */
export const listComponents = (): readonly Component[] => components.list();

/** The inputs that take the reader's own data, by name, with what the contract says about it */
export function storedInputs(component: Component): Record<string, StoreData> {
  const { properties = {} } = (component.input ?? {}) as { properties?: Record<string, unknown> };
  return Object.fromEntries(
    Object.entries(properties).flatMap(([name, schema]) => {
      const data = (schema as { stores?: unknown } | null)?.stores;
      const spec = typeof data === 'string' ? component.stores?.data[data] : undefined;
      return spec ? [[name, spec] as const] : [];
    })
  );
}

/** The inputs whose values the manifest may not read */
export const privateInputs = (component: Component): string[] =>
  Object.entries(storedInputs(component)).flatMap(([name, spec]) =>
    mayRead(spec, 'manifest') ? [] : [name]
  );
