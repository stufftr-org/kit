/**
 * @stufftr/plugins/components - Components: elements a dashboard places by registry id (ADR-0010,
 * ADR-0016), with their contract: `input` (their attributes) and `output`, as JSON Schema. Each
 * platform registers its own implementation under the same id.
 */

import type { JsonSchema } from '@stufftr/core/helpers/jsonSchema';
import { createRegistry } from '@stufftr/core/helpers/registry';

export interface Component {
  /** Its registry id, as data names it; renaming one is a breaking change */
  id: string;
  /** Its inputs (attributes), JSON Schema */
  input?: JsonSchema;
  /** What it gives out (events, values), JSON Schema */
  output?: JsonSchema;
  /** The custom element that implements it on the web */
  tagName?: string;
  /**
   * The element's properties for the inputs given, where they aren't the same by name, e.g. `tags`
   * as a relay filter's `#t`. Gets only inputs the `input` contract names
   */
  properties?: (input: Readonly<Record<string, unknown>>) => Record<string, unknown>;
  /** The event each output comes with: its value is the event's `detail[<output>]` */
  events?: Readonly<Record<string, string>>;
  load?: () => Promise<unknown>;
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
