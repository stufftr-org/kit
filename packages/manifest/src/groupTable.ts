/**
 * @stufftr/manifest/groupTable - Groups in plain-text content (#558): a table, rows in order, as
 * the wiki writes its infobox, so any client shows it readably
 *
 * ```
 * | band | start |
 * |---|---|
 * | nostr:naddr1… | 20:00 |
 * ```
 *
 * The columns are the ids of the group's fields, so a renamed label still reads. The separator has
 * no spaces: Djot needs that, Markdown takes it. Reading finds a group's table by its columns and
 * takes it out of the text.
 */

import { type CellCodec, cellText, cellValue, splitOutsideEscapes } from './groupCell';
import { type GroupRow, groupFields, groupRows, groupValue } from './groupFields';
import type { PostField } from './types';

/** A group's value as a table; '' without rows */
export function groupTable(field: PostField, value: unknown, codec: CellCodec = {}): string {
  const fields = groupFields(field);
  const rows = groupRows(value);
  if (fields.length === 0 || rows.length === 0) return '';
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return [
    line(fields.map((sub) => sub.id)),
    `|${'---|'.repeat(fields.length)}`,
    ...rows.map((row) => line(fields.map((sub) => cellText(sub, row[sub.id], codec)))),
  ].join('\n');
}

const SEPARATOR = /^\|(?:\s*:?-+:?\s*\|)+$/;

const cellsOf = (line: string): string[] =>
  splitOutsideEscapes(line.trim().replace(/^\|/, ''), '|')
    .slice(0, -1)
    .map((cell) => cell.trim());

interface FoundTable {
  /** Its lines in the text: from, and up to (not included) */
  from: number;
  to: number;
  header: string[];
  rows: string[][];
}

/** The tables of a text: a header, a separator and the lines after it that are rows */
function tablesIn(lines: readonly string[]): FoundTable[] {
  const tables: FoundTable[] = [];
  const isRow = (line: string | undefined) => line?.trim().startsWith('|') ?? false;
  for (let from = 0; from < lines.length; from++) {
    if (!isRow(lines[from]) || !SEPARATOR.test(lines[from + 1]?.trim() ?? '')) continue;
    let to = from + 2;
    while (isRow(lines[to])) to++;
    tables.push({
      from,
      to,
      header: cellsOf(lines[from] ?? ''),
      rows: lines.slice(from + 2, to).map(cellsOf),
    });
    from = to - 1;
  }
  return tables;
}

/**
 * How many columns a table shares with a group; 0 when it isn't the group's: every column is one
 * of its fields (written by an older manifest), or every field has a column (by a newer one)
 */
function sharedColumns(table: FoundTable, field: PostField): number {
  const ids = groupFields(field).map((sub) => sub.id);
  const shared = table.header.filter((id) => ids.includes(id)).length;
  return shared === table.header.length || shared === ids.length ? shared : 0;
}

const readRow = (field: PostField, header: string[], cells: string[], codec: CellCodec): GroupRow =>
  Object.fromEntries(
    groupFields(field).flatMap((sub) => {
      const at = header.indexOf(sub.id);
      const value = at < 0 ? undefined : cellValue(sub, cells[at] ?? '', codec);
      return value === undefined ? [] : [[sub.id, value] as const];
    })
  );

/**
 * The groups' values from the tables in a text, and the text without them. `fields`: the groups
 * written as a table there, in manifest order; each takes the table that fits it best.
 */
export function readGroupTables(
  text: string,
  fields: readonly PostField[],
  codec: CellCodec = {}
): { text: string; values: Record<string, unknown> } {
  if (fields.length === 0 || !text.includes('|')) return { text, values: {} };
  const lines = text.split('\n');
  const left = new Set(tablesIn(lines));
  const taken: FoundTable[] = [];
  const values: Record<string, unknown> = {};
  for (const field of fields) {
    const [best] = [...left]
      .map((table) => ({ table, shared: sharedColumns(table, field) }))
      .filter(({ shared }) => shared > 0)
      .sort((a, b) => b.shared - a.shared);
    if (!best) continue;
    left.delete(best.table);
    taken.push(best.table);
    const rows = best.table.rows
      .map((cells) => readRow(field, best.table.header, cells, codec))
      .filter((row) => Object.keys(row).length > 0);
    if (rows.length) values[field.id] = groupValue(field, rows);
  }
  if (taken.length === 0) return { text, values };
  // The paragraphs around the tables, joined again
  const cuts = [...taken].sort((a, b) => a.from - b.from);
  const starts = [0, ...cuts.map((t) => t.to)];
  const ends = [...cuts.map((t) => t.from), lines.length];
  const rest = starts
    .map((start, i) =>
      lines
        .slice(start, ends[i])
        .join('\n')
        .replace(/^\n+|\s+$/g, '')
    )
    .filter(Boolean)
    .join('\n\n');
  return { text: rest, values };
}
