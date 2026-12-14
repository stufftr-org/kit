/** Multi-message selection helpers (#549). Framework-free: `/web` or any UI builds on them. */

import { nameOf } from './people';
import type { TimelineEntry } from './timeline';

export function toggleSelected(selected: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Joins the text of selected messages in timeline order for copying */
export function joinSelectedText(
  entries: ReadonlyMap<string, TimelineEntry>,
  selected: ReadonlySet<string>,
  nicknames?: Readonly<Record<string, string>>
): string {
  const picked = [...entries.values()].filter(
    (entry) => selected.has(entry.message.id) && !entry.deleted && entry.text
  );
  if (picked.length <= 1) return picked[0]?.text ?? '';
  return picked
    .map((entry) => `${nameOf(entry.message.pubkey, nicknames)}: ${entry.text}`)
    .join('\n');
}
