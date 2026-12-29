/**
 * What a component stores and how far it may go (ADR-0033): its contract's `stores` names each
 * sort of data under a path, with where it is kept by default and at most, and who else may read
 * it. The app may preset another default or a nearer limit, and the user chooses for any step of
 * the path. Pure functions: the choices are kept by `@stufftr/local`.
 */

import { barePlaceholders, fillPlaceholders, placeholderNames } from './placeholders';

/**
 * Where a value is kept, nearest first: this device; the user's own devices; a group's members;
 * a post on relays (only when the user presses Publish)
 */
export const STORE_PLACES = ['device', 'private', 'community', 'nostr'] as const;
export type StorePlace = (typeof STORE_PLACES)[number];

/** Straight to who is online (WebRTC): the name is taken, nothing keeps data there yet */
export const RESERVED_PLACE = 'direct';

/** One sort of data */
export interface StoreData {
  /** What it is, for the user, e.g. "Read marks" */
  label: string;
  /** Where it is kept while neither the app nor the user says otherwise */
  default: StorePlace;
  /** How far it may go; nobody can pass it */
  max: StorePlace;
  /**
   * How copies of several devices or members are put together: the newest or highest value, or
   * all items. `all` merges what was deleted too: a deleted item leaves a mark (`mergeAll`), so
   * another copy doesn't bring it back
   */
  merge: 'newest' | 'highest' | 'all';
  /** In a group each member has a value of their own and signs it; without it the group has one */
  by?: 'member';
  /** Words the user wrote: left out by "Everything except texts" */
  text?: boolean;
  /** A key or password: said before it syncs, never shown in full */
  secret?: boolean;
  /**
   * Who else may read it, by component type or function id; none: only its component.
   * `components`: every component. A manifest reads it only if `manifest` is named
   */
  readers?: readonly string[];
}

/** What a component's contract says it stores */
export interface Stores {
  /** Fixed parts and parameters, e.g. `chats/${protocol}/${chat}` */
  path: string;
  data: Readonly<Record<string, StoreData>>;
}

/** One value's place in the format: a filled path and the sort of data */
export interface StoreRef {
  path: string;
  data: string;
}

/** An app's preset for one sort of data: another default, and a nearer limit */
export interface StorePreset {
  default?: StorePlace;
  max?: StorePlace;
}

/** Presets by path, then by data */
export type StorePresets = Readonly<Record<string, Readonly<Record<string, StorePreset>>>>;

/** Where the user has a value written to, and read from */
export interface StoreChoice {
  write: readonly StorePlace[];
  read: readonly StorePlace[];
}

/** The user's choices by path, then by data */
export type StoreChoices = Readonly<Record<string, Readonly<Record<string, StoreChoice>>>>;

const rank = (place: StorePlace): number => STORE_PLACES.indexOf(place);

export const isStorePlace = (value: unknown): value is StorePlace =>
  STORE_PLACES.some((place) => place === value);

const nearer = (a: StorePlace, b: StorePlace): StorePlace => (rank(a) < rank(b) ? a : b);

/** A path with its parameters filled in; a value may hold anything, also `/` */
export const storePath = (path: string, params: Readonly<Record<string, string>>): string =>
  fillPlaceholders(barePlaceholders(path), (name) => encodeURIComponent(params[name] ?? ''));

/** The part of a path every value shares: up to its first parameter (`chats`) */
export const storeRoot = (path: string): string => (path.split('${')[0] ?? '').replace(/\/$/, '');

/** Whether `path` is `parent` or below it; '' is above everything */
export const isUnder = (path: string, parent: string): boolean =>
  parent === '' || path === parent || path.startsWith(`${parent}/`);

/** The path and each step above it, the most specific first */
export const pathSteps = (path: string): string[] => {
  const parts = path.split('/');
  return parts.map((_, i) => parts.slice(0, parts.length - i).join('/'));
};

/** The user's choice that counts for a value: the one on the most specific path */
export const choiceFor = (
  choices: StoreChoices,
  { path, data }: StoreRef
): { path: string; choice: StoreChoice } | undefined => {
  for (const step of pathSteps(path)) {
    const choice = choices[step]?.[data];
    if (choice) return { path: step, choice };
  }
  return undefined;
};

/** How far a value may go here: the contract's `max`, or a nearer one of the app's presets */
export const storeMax = (spec: StoreData, ref: StoreRef, presets: StorePresets = {}): StorePlace =>
  pathSteps(ref.path).reduce<StorePlace>(
    (max, step) => nearer(max, presets[step]?.[ref.data]?.max ?? max),
    spec.max
  );

const within = (places: readonly StorePlace[], max: StorePlace): StorePlace[] => {
  const allowed = places.filter((place) => rank(place) <= rank(max));
  return allowed.length > 0 ? allowed : [nearer(max, 'device')];
};

/**
 * Where a value is written and read: the user's choice, else the app's preset, else the
 * component's default; never farther than `storeMax`
 */
export function storePlaces(
  spec: StoreData,
  ref: StoreRef,
  { choices = {}, presets = {} }: { choices?: StoreChoices; presets?: StorePresets } = {}
): StoreChoice {
  const max = storeMax(spec, ref, presets);
  const chosen = choiceFor(choices, ref)?.choice;
  if (chosen) return { write: within(chosen.write, max), read: within(chosen.read, max) };
  const preset = pathSteps(ref.path)
    .map((step) => presets[step]?.[ref.data]?.default)
    .find((place) => place !== undefined);
  const places = within([nearer(preset ?? spec.default, max)], max);
  return { write: places, read: places };
}

/** A choice without a group's part in it, or with it */
export const withPlace = (
  places: readonly StorePlace[],
  place: StorePlace,
  isOn: boolean
): StorePlace[] => STORE_PLACES.filter((p) => (p === place ? isOn : places.includes(p)));

/** Whether `reader` (a component's type, a function's id, `manifest`) may read this data */
export function mayRead(spec: StoreData | undefined, reader: string): boolean {
  const readers = spec?.readers ?? [];
  return readers.includes(reader) || (reader !== 'manifest' && readers.includes('components'));
}

/** Copies of a list merged by `all`: each item once, without those any copy marks as deleted */
export function mergeAll<T>(
  copies: readonly { items: readonly T[]; removed: readonly string[] }[],
  idOf: (item: T) => string
): { items: T[]; removed: string[] } {
  const removed = new Set(copies.flatMap((copy) => copy.removed));
  const items = new Map(copies.flatMap((copy) => copy.items.map((item) => [idOf(item), item])));
  return {
    items: [...items].flatMap(([id, item]) => (removed.has(id) ? [] : [item])),
    removed: [...removed],
  };
}

/** What is wrong with a contract's `stores`, for its author; none: nothing */
export function storesProblems({ path, data }: Stores): string[] {
  const names = placeholderNames(barePlaceholders(path));
  const problems = [
    ...(storeRoot(path) ? [] : ['`path` starts with a fixed part, e.g. `chats/${chat}`']),
    ...(new Set(names).size < names.length ? ['`path` names a parameter twice'] : []),
  ];
  for (const [name, spec] of Object.entries(data)) {
    for (const place of [spec.default, spec.max] as readonly string[]) {
      if (place === RESERVED_PLACE) problems.push(`${name}: \`${place}\` isn't built yet`);
      else if (!isStorePlace(place)) problems.push(`${name}: no place \`${place}\``);
    }
    if (isStorePlace(spec.max) && rank(spec.default) > rank(spec.max))
      problems.push(`${name}: \`default\` is beyond \`max\``);
    const isOpen = ['components', 'manifest'].some((name) => spec.readers?.includes(name));
    if (spec.secret && (!spec.readers?.length || isOpen)) {
      problems.push(`${name}: a secret names its readers`);
    }
  }
  return problems;
}
