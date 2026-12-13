/**
 * @stufftr/plugins - Event actions and entity manifests
 *
 * Where plugins, the views and the wiki package meet without depending on each other:
 * - event actions: a plugin's control shown with events made with a manifest it works
 *   with (e.g. the list plugin's Save button for manifests with `lists`), by
 *   `<str-post-view>`, `<str-wiki-view>` and the venue view;
 * - kind views: a domain package's element for events of its kinds (a calendar event, a list,
 *   a wiki page), shown where a post links such an event (`nostr:naddr…`);
 * - entity manifests: `@stufftr/wiki` provides how to resolve an entity manifest
 *   reference, for plugins that need one (e.g. the list field finding a venue's lists).
 */

import type { NostrPostManifest } from '@stufftr/manifest/types';

/**
 * A plugin's control for events made with a manifest: a custom element with `target`
 * (the event's address, e.g. `30818:<pubkey>:<d-tag>`, or its id) and `manifest`
 */
export interface EventAction {
  /** The control's custom element, e.g. `str-list-save` */
  tagName: string;
  /** Whether it applies to events made with this manifest */
  matches: (manifest: NostrPostManifest) => boolean;
}

// Module state: actions register once when their plugin's web entry loads
const actions: EventAction[] = [];

export function registerEventAction(action: EventAction): void {
  if (!actions.some((a) => a.tagName === action.tagName)) actions.push(action);
}

/** The actions for events made with a manifest, in the order they registered */
export function eventActionsFor(manifest: NostrPostManifest): EventAction[] {
  return actions.filter((a) => a.matches(manifest));
}

/**
 * A package's item in events' "⋯" menu (`<str-post-menu>`): it opens a dialog with a custom
 * element, which gets the event as its `event` property. Packages add items without `web`
 * depending on them, e.g. `@stufftr/embed`'s "Embed / Share".
 */
export interface EventMenuItem {
  /** The item's id; a later item with the same id replaces it (e.g. translated) */
  id: string;
  /** The item's text and the dialog's title */
  label: string;
  /** The dialog's content, e.g. `str-post-embed` */
  tagName: string;
  /** Loads the element when the item is chosen first */
  load?: () => Promise<unknown>;
  /** Attributes set on the element */
  attributes?: Readonly<Record<string, string>>;
  /** A number shown after the label when it isn't 0, e.g. how many posts wait */
  count?: () => Promise<number>;
}

// Module state: items register once when their package's web entry loads
const menuItems: EventMenuItem[] = [];

export function registerEventMenuItem(item: EventMenuItem): void {
  const at = menuItems.findIndex((i) => i.id === item.id);
  if (at >= 0) menuItems[at] = item;
  else menuItems.push(item);
}

/** The menu items, in the order they registered */
export const eventMenuItems = (): readonly EventMenuItem[] => menuItems;

/**
 * A domain package's element for events of `kinds`, e.g. `@stufftr/calendar`'s event card
 * for 31922/31923. A custom element with an `address` property (`kind:pubkey:d-tag`): it loads
 * and shows the event itself.
 */
export interface KindView {
  kinds: number[];
  tagName: string;
}

// Module state: views register once when their package's web entry loads
const kindViews: KindView[] = [];

/** Registers a kind view; a later one for the same kind wins (an app can replace a package's) */
export function registerKindView(view: KindView): void {
  kindViews.unshift(view);
}

/** The view registered for a kind, if any */
export function kindViewFor(kind: number): KindView | undefined {
  return kindViews.find((view) => view.kinds.includes(kind));
}

/**
 * A plugin's element for links in note text it shows richer than a link, e.g.
 * `@stufftr/plugin-links`' player for YouTube, Spotify or SoundCloud links. A custom element
 * with a `url` property.
 */
export interface LinkView {
  /** Whether the element shows this link */
  matches: (url: string) => boolean;
  tagName: string;
}

// Module state: views register once when their package's web entry loads
const linkViews: LinkView[] = [];

/** Registers a link view; a later one matching the same link wins (an app can replace one) */
export function registerLinkView(view: LinkView): void {
  linkViews.unshift(view);
}

/** The view registered for a link, if any */
export function linkViewFor(url: string): LinkView | undefined {
  return linkViews.find((view) => view.matches(url));
}

/**
 * How a page section (`sections` of a manifest, `PostSection`) shows its items, e.g. `gallery`
 * (`@stufftr/plugin-media`) or `agenda` (`@stufftr/calendar`). A custom element with the
 * properties `items` (the section's events, newest first), `section` and `relays`.
 * `<str-post-sections>` shows `list` itself, and a view that isn't registered as a list.
 */
export interface SectionView {
  view: string;
  tagName: string;
}

// Module state: views register once when their package's web entry loads
const sectionViews: SectionView[] = [];

/** Registers a section view; a later one with the same name wins (an app can replace one) */
export function registerSectionView(view: SectionView): void {
  sectionViews.unshift(view);
}

/** The view registered under a name, if any */
export function sectionViewFor(view: string): SectionView | undefined {
  return sectionViews.find((v) => v.view === view);
}

/** What the wiki package provides about entity manifests */
export interface EntityManifests {
  /** An entity manifest from a reference: a registered id, a `30078:` address, or the manifest */
  resolve: (ref: unknown) => Promise<NostrPostManifest | undefined>;
}

let provided: EntityManifests | undefined;

/** Called by `@stufftr/wiki` when it loads */
export function provideEntityManifests(manifests: EntityManifests): void {
  provided = manifests;
}

/** Entity manifest resolution, once `@stufftr/wiki` is loaded */
export const entityManifests = (): EntityManifests | undefined => provided;
