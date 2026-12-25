/**
 * Groups on wiki pages (#558): a table of their own after the infobox, a row per item, with
 * wikilinks where the infobox has them, and the tags of the group's fields
 */

import { WIKI_KIND } from '@stufftr/core/nostr/nip54';
import type { CellCodec } from '@stufftr/manifest/groupCell';
import { isGroupField, ownTargets } from '@stufftr/manifest/groupFields';
import { readGroupTables } from '@stufftr/manifest/groupTable';
import { withoutGroupTags } from '@stufftr/manifest/groupTags';
import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { pluginCells } from '@stufftr/plugins/cells';
import { escapeInline } from './djotText';
import type { WikiEvent } from './resolver';
import { linkTarget, refsFromLinks, roleRowText } from './roleRefs';

/** A group the wiki writes as a table */
export const isWikiGroup = (field: PostField): boolean =>
  isGroupField(field) && field.mapTo.some((t) => t.kind === WIKI_KIND && t.target === 'table');

/** Whether a group's field has the `a` tag a wikilink needs to name its page's author */
const hasPageTag = (field: PostField): boolean =>
  ownTargets(field).some((t) => t.kind === WIKI_KIND && t.target === 'tag' && t.tagName === 'a');

const WIKILINK = /^\[((?:\\.|[^\]\\])*)\]\[([^\]]+)\]$/;

/** Cells in Djot: inline markup escaped, pages as wikilinks (`[Name][d-tag]`) */
export const wikiCells = (tags: string[][] = []): CellCodec => ({
  ...pluginCells,
  escape: (text) => escapeInline(text).replace(/\|/g, '\\|'),
  writeRef: (value, field) =>
    hasPageTag(field) ? roleRowText(value).replace(/[|,]/g, '\\$&') || undefined : undefined,
  readRef: (text) => {
    const [, label = '', target = ''] = text.match(WIKILINK) ?? [];
    if (!target) return undefined;
    const name = label.replace(/\\([!-/:-@[-`{-~])/g, '$1');
    const [ref] = refsFromLinks([{ target: linkTarget(target), text: name }], tags);
    return ref ?? { displayName: name, unlinked: true };
  },
});

/** The groups' values from a page, its content without their tables, and its other tags */
export function readWikiGroups(
  event: WikiEvent,
  content: string,
  manifest: NostrPostManifest
): { values: Record<string, unknown>; content: string; tags: string[][] } {
  const groups = manifest.fields.filter(isWikiGroup);
  if (groups.length === 0) return { values: {}, content, tags: event.tags };
  const { text, values } = readGroupTables(content, groups, wikiCells(event.tags));
  return { values, content: text, tags: withoutGroupTags(event.tags, groups, values, WIKI_KIND) };
}
