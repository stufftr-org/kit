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

/** Every registered component */
export const listComponents = (): readonly Component[] => components.list();
