/**
 * @stufftr/render/pageMenu - A page's entries in an app's menu (#718), read from its manifest
 * without drawing it: its sections (`StrSection`), nested as they are, and which of the components
 * they place have entries of their own (`@stufftr/plugins/menu`), e.g. the chat list.
 *
 * What only drawing can tell is left out: a section shown on a condition (`visible`) or once per
 * item (`repeat`), and a label computed from state (the section's id stands for it). The open page
 * tells its real ones (`str-sections` of `<str-dashboard>`).
 */

import type { Spec } from '@json-render/core';
import type { Envelope } from '@stufftr/manifest/envelope';
import { resolveEnvelope } from '@stufftr/manifest/envelopeLoader';
import { typeName } from './components';
import { RENDER_FORMATS } from './load';

export interface PageMenuSection {
  /** Its element's id: the anchor, and `section` of `<str-dashboard>` */
  id: string;
  label: string;
  icon?: string;
  /** Registry ids of the components in it that have entries of their own */
  entries: readonly string[];
  children: readonly PageMenuSection[];
}

export interface PageMenu {
  /** The manifest's name */
  name?: string;
  /** As in a section: of the components outside any section */
  entries: readonly string[];
  sections: readonly PageMenuSection[];
}

const SECTION = typeName('str-section');

const NO_MENU: PageMenu = { entries: [], sections: [] };

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The menu of a page's spec; `withEntries` are the registry ids of the components that have
 * entries of their own
 */
export function specMenu(spec: Spec, withEntries: readonly string[]): PageMenu {
  const byType = new Map(withEntries.map((id) => [typeName(id), id]));
  const seen = new Set<string>();
  const walk = (id: string): Pick<PageMenu, 'entries' | 'sections'> => {
    const element = spec.elements?.[id];
    if (!element || seen.has(id)) return NO_MENU;
    seen.add(id);
    const conditional = element.visible !== undefined && element.visible !== true;
    if (conditional || element.repeat) return NO_MENU;
    const inside = (element.children ?? []).map(walk);
    const own = byType.get(element.type);
    const entries = [...new Set([...(own ? [own] : []), ...inside.flatMap((i) => i.entries)])];
    const children = inside.flatMap((i) => i.sections);
    if (element.type !== SECTION) return { entries, sections: children };
    const icon = text(element.props?.icon);
    const label = text(element.props?.label) || id;
    return { entries: [], sections: [{ id, label, ...(icon ? { icon } : {}), entries, children }] };
  };
  return spec.root ? walk(spec.root) : NO_MENU;
}

/** The menu of a page's manifest (parsed JSON), with its `extends`; undefined when it isn't one */
export async function pageMenu(
  manifest: unknown,
  options: {
    withEntries?: readonly string[];
    /** Finds a parent `extends` names */
    resolve?: (ref: string) => Promise<Envelope | undefined>;
  } = {}
): Promise<PageMenu | undefined> {
  const { withEntries = [], resolve = async () => undefined } = options;
  const loaded = await resolveEnvelope(manifest, resolve, { formats: RENDER_FORMATS });
  const spec = loaded.body?.entry.spec as unknown as Spec | undefined;
  if (!spec) return undefined;
  const name = text(loaded.merged?.metadata?.name);
  return { ...(name ? { name } : {}), ...specMenu(spec, withEntries) };
}
