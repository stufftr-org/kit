/**
 * @stufftr/render - What the renderer needs of a component type (#692): the element that draws
 * it, how a spec's props become the element's properties, and which DOM event carries each of its
 * events and outputs. The catalog (#693) builds these from the registered components and fields;
 * tests and apps may give their own.
 */

import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import type { PostField } from '@stufftr/manifest/types';
import { getDefaultRelays } from '@stufftr/posts';

/** The page's mode: a post's form, the form of a post being edited, or a post shown */
export type RenderMode = 'compose' | 'edit' | 'view';

export interface RenderComponent {
  /** The element `type`, e.g. `StrStars` */
  type: string;
  /** The custom element that draws it in `mode`; `undefined`: nothing is drawn in that mode */
  tagName: (mode: RenderMode) => string | undefined;
  /** Loads the element's code (a stub's `load`); called before the first one is drawn */
  load?: () => Promise<unknown>;
  /** The props it takes (its contract's property names); others never reach the element */
  props: readonly string[];
  /** Props set as attributes (from the contract); the others are set as properties */
  attributes?: readonly string[];
  /**
   * A field holds a post value: it is bound to `/post/<id>` in its post's state scope, and the
   * renderer doesn't draw its children (a group draws its own rows)
   */
  field?: boolean;
  /** Opens a state scope for what is inside it: `post` (`StrPost`) or `dashboard` */
  scope?: 'post' | 'dashboard';
  /** Drawn as nothing in compose mode (a feed, an agenda: no part in composing a post) */
  viewOnly?: boolean;
  /** Its slots: `default` for `children`, others named */
  slots: readonly string[];
  /** The DOM event of each of its events and outputs, by name (`press` → `click`) */
  events: Readonly<Record<string, string>>;
  /** Where an output's value is in its event: default the event's `detail[<output>]` */
  outputValue?: (output: string, event: Event) => unknown;
  /** The element's properties for the props given (default: the same names) */
  properties?: (
    props: Readonly<Record<string, unknown>>,
    ctx: PropertyContext
  ) => Record<string, unknown>;
}

/** What `properties` may use besides the props */
export interface PropertyContext {
  /** The element's id in the spec */
  id: string;
  mode: RenderMode;
  /** The state now (read only) */
  state: Readonly<Record<string, unknown>>;
  /** Its value's failed checks (`checks`), once checked, and what publishing refused */
  errors?: readonly string[];
  /** A field of the post being drawn: its entry in the loader's field list (#695) */
  field?: PostField;
  /** The relays the spec names (`relays`): used, or not, and those to ask the reader about (#705) */
  manifestRelays?: ManifestRelaysContext;
}

/**
 * Whether a spec's relays are used (`on`: the page's `manifestRelays`, default true), what the
 * reader's device does with them (`onDevice`: `@stufftr/local/browser`'s `namedRelaysOnDevice`,
 * which the browser's renderer passes; without it they are used as named) and where relays the
 * reader hasn't answered yet go (`asked`)
 */
export interface ManifestRelaysContext {
  on: boolean;
  onDevice?: (named: readonly string[]) => {
    mode: 'allow' | 'ask';
    connect: readonly string[];
    ask: readonly string[];
  };
  asked?: (relays: readonly string[]) => void;
}

/** Finds the component of an element type */
export type ComponentLookup = (type: string) => RenderComponent | undefined;

/**
 * An element type from a registry id (#693): `Str` and the id without `str-` in PascalCase
 * (`str-date-picker` → `StrDatePicker`, `stars` → `StrStars`)
 */
export const typeName = (id: string): string =>
  `Str${id
    .replace(/^str-/, '')
    .split(/[-_:]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')}`;

/**
 * A spec's `relays` (a page from relays isn't trusted, #705): only public `wss://` ones, so
 * drawing it never connects to this device or its network; an app sets others on the element
 */
/**
 * A spec's `relays` as an element gets them: public `wss://` ones only, each once; none when the
 * page turned them off; with the device set to ask, the reader's own (`getDefaultRelays`) plus those
 * answered Connect, or none (its own) until one is, the unanswered ones reported
 */
function specRelays(value: unknown, ctx: PropertyContext): string[] | undefined {
  if (!Array.isArray(value) || ctx.manifestRelays?.on === false) return undefined;
  const named = publicRelayUrls(value);
  const device = ctx.manifestRelays?.onDevice?.(named);
  if (!device || device.mode === 'allow') return named;
  if (device.ask.length > 0) ctx.manifestRelays?.asked?.(device.ask);
  return device.connect.length > 0
    ? [...new Set([...getDefaultRelays(), ...device.connect])]
    : undefined;
}

/** A relay list a spec names: `relays`, or a field setting ending in `Relays` (`searchRelays`) */
const isRelayList = (name: string, value: unknown): boolean =>
  (name === 'relays' || name.endsWith('Relays')) && Array.isArray(value);

/** Whether a field's settings name relays (else they go to its element as they are) */
export const hasRelayList = (input: Readonly<Record<string, unknown>>): boolean =>
  Object.entries(input).some(([name, value]) => isRelayList(name, value));

/**
 * A field's settings (its `input`) as its element gets them: relay lists filtered like a
 * component's `relays` (`StrProfile`'s `searchRelays`, `StrEntity`'s `relays`; review 6471350205)
 */
export function fieldInputRelays(
  input: Readonly<Record<string, unknown>>,
  ctx: PropertyContext
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).flatMap(([name, value]) => {
      if (!isRelayList(name, value)) return [[name, value]];
      // None left: the element's own relays (an empty list would read from nowhere)
      const relays = specRelays(value, ctx);
      return relays?.length ? [[name, relays]] : [];
    })
  );
}

/** The props of `props` the component takes, as element properties (`relays` filtered) */
export function elementProperties(
  component: RenderComponent,
  props: Readonly<Record<string, unknown>>,
  ctx: PropertyContext
): Record<string, unknown> {
  const known = Object.fromEntries(
    component.props
      .filter((name) => Object.hasOwn(props, name))
      .map((name) => [name, name === 'relays' ? specRelays(props[name], ctx) : props[name]])
  );
  // A page with its relays turned off turns them off for the posts and pages placed in it
  if (ctx.manifestRelays?.on === false && component.props.includes('manifestRelays'))
    known.manifestRelays = false;
  return component.properties ? component.properties(known, ctx) : known;
}

/** An output's value from its event: `detail[output]`, or the component's own reader */
export function outputValue(component: RenderComponent, output: string, event: Event): unknown {
  if (component.outputValue) return component.outputValue(output, event);
  const detail: unknown = (event as CustomEvent).detail;
  return detail !== null && typeof detail === 'object' ? Reflect.get(detail, output) : undefined;
}
