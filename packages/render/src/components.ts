/**
 * @stufftr/render - What the renderer needs of a component type (#692): the element that draws
 * it, how a spec's props become the element's properties, and which DOM event carries each of its
 * events and outputs. The catalog (#693) builds these from the registered components and fields;
 * tests and apps may give their own.
 */

import type { StoreData } from '@stufftr/core/helpers/stores';
import { publicRelayUrls } from '@stufftr/core/nostr/relays';
import { inputWithRelays } from '@stufftr/manifest/fieldRelays';
import { withoutHints } from '@stufftr/manifest/naddrHints';
import type { PostField } from '@stufftr/manifest/types';
import { getDefaultRelays } from '@stufftr/posts';
import { privatePaths, readsPrivate } from './privateState';
import type { RepeatScope } from './runtime';
import { hasExpression } from './specLoading';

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
  /** Props that take private values, and make the path they are bound to private (`stores`) */
  private?: readonly string[];
  /** What the contract says about the values its props take, by prop: who else reads them */
  stored?: Readonly<Record<string, StoreData>>;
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
  /** The props with which it changes the whole page: not drawn with them where the page is embedded */
  wholePage?: readonly string[];
  /** `wholePage`, but drawn there too, with `embedded` set: it offers the app something instead */
  offers?: boolean;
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
  /**
   * The props as the spec wrote them, before resolving: whether they read the reader's own state
   * (`privateState`, review on #705). Without them, the props given count as written
   */
  written?: Readonly<Record<string, unknown>>;
  /** The repeat the element is in: where its `$item` comes from */
  scope?: RepeatScope;
  /** Other state paths whose values never go to a spec's relays: private and a group's kept ones */
  kept?: readonly string[];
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
 * A spec's `relays` as an element gets them (a page from relays isn't trusted, #705): public
 * `wss://` ones only, each once, so drawing it never connects to this device or
 * its network; none when the page turned them off; when the device asks, the reader's own
 * (`getDefaultRelays`) plus those answered Connect, or none (its own) until one is, the unanswered
 * ones reported. An app sets others on the element
 */
function specRelays(
  value: unknown,
  ctx: Pick<PropertyContext, 'manifestRelays'>
): string[] | undefined {
  if (!Array.isArray(value) || ctx.manifestRelays?.on === false) return undefined;
  const named = publicRelayUrls(value);
  const device = ctx.manifestRelays?.onDevice?.(named);
  if (!device || device.mode === 'allow') return named;
  if (device.ask.length > 0) ctx.manifestRelays?.asked?.(device.ask);
  return device.connect.length > 0
    ? [...new Set([...getDefaultRelays(), ...device.connect])]
    : undefined;
}

/**
 * A field's settings (its `input`) as its element gets them, and its actions while publishing:
 * relay lists filtered like a component's `relays` (`StrProfile`'s `searchRelays`, `StrEntity`'s
 * and `StrList`'s `relays`; reviews 6471350205, 6482859972)
 */
export const fieldInputRelays = (
  input: Readonly<Record<string, unknown>>,
  ctx: Pick<PropertyContext, 'manifestRelays'>
): Record<string, unknown> => inputWithRelays(input, (relays) => specRelays(relays, ctx));

/**
 * Whether the element's props as written would send the reader's own state anywhere (review on
 * #705): `relays` computed at all (the spec picks where they go), or another prop, its outputs
 * aside, computed from private state (`readsPrivate`)
 */
function sendsPrivate(component: RenderComponent, ctx: PropertyContext): boolean {
  const { written } = ctx;
  if (!written) return false;
  if (hasExpression(written.relays)) return true;
  const privates = privatePaths(ctx.state, ctx.kept);
  return component.props.some(
    (name) =>
      name !== 'relays' &&
      !Object.hasOwn(component.events, name) &&
      readsPrivate(written[name], privates, ctx.scope)
  );
}

const isPlain = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** Lists and objects already read by `withoutLinkRelays`: the same one gives the same result */
const read = new WeakMap<object, unknown>();

/**
 * A prop's value with its links (`naddr1…`) as plain addresses, without the relays they name: also
 * those in a list (`manifests`) or an inline post type (its `extends`). The value itself when it
 * has none
 */
function withoutLinkRelays(value: unknown): unknown {
  if (typeof value === 'string') return withoutHints(value);
  if (!Array.isArray(value) && !isPlain(value)) return value;
  if (read.has(value)) return read.get(value);
  const entries = Object.entries(value).map(([key, was]) => [key, was, withoutLinkRelays(was)]);
  const changed = entries.some(([, was, now]) => was !== now);
  const result = !changed
    ? value
    : Array.isArray(value)
      ? entries.map(([, , now]) => now)
      : Object.fromEntries(entries.map(([key, , now]) => [key, now]));
  read.set(value, result);
  return result;
}

/** The props of `props` the component takes, as element properties (`relays` filtered) */
export function elementProperties(
  component: RenderComponent,
  props: Readonly<Record<string, unknown>>,
  ctx: PropertyContext
): Record<string, unknown> {
  // The reader's own state never goes to relays the spec chose (review on #705): such an element
  // reads from the reader's relays (lists of people too, not their authors'), and the spec's
  // aren't asked about for it, nor those its links (`naddr1…`) name
  const own = component.props.includes('relays') && sendsPrivate(component, ctx);
  const known = Object.fromEntries(
    component.props
      .filter((name) => Object.hasOwn(props, name) && !(own && name === 'relays'))
      .map((name) => [name, name === 'relays' ? specRelays(props[name], ctx) : props[name]])
  );
  if (own) {
    for (const name of Object.keys(known))
      if (!Object.hasOwn(component.events, name)) known[name] = withoutLinkRelays(known[name]);
    known.relays = getDefaultRelays();
  }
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
