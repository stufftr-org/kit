/**
 * @stufftr/manifest - One place, page or person as text in an update comment (ADR-0030): its name
 * with its links in brackets, as the lines of a post name an entity without a page (`postRoles`):
 *
 *   Fuga, Bratislava (https://www.openstreetmap.org/way/7, geo:u2s1xyz)
 *   nostr:naddr1…
 */

/** A name and the links and ids (`scheme:value`) that say which one it is */
export interface ItemText {
  name: string;
  ids: string[];
}

/** An id that can stand in the brackets */
const ID = /^[a-z][a-z0-9.+-]*:[^\s(),;]+$/i;
/** The ids that also stand alone, without a name */
const ALONE = /^(nostr|geo|https?):/i;
const IN_BRACKETS = /^(.*?)\s*\(([^()]+)\)$/;

/** `;` separates the items of a list */
const plainName = (name: string): string => name.replace(/;/g, ',').replace(/\s+/g, ' ').trim();

export const textOfItem = ({ name, ids }: ItemText): string => {
  const said = plainName(name);
  const list = [...new Set(ids)].filter((id) => ID.test(id)).join(', ');
  return said && list ? `${said} (${list})` : said || list;
};

const idsIn = (text: string): string[] | undefined => {
  const ids = text.split(',').map((id) => id.trim());
  return ids.every((id) => ID.test(id)) ? ids : undefined;
};

export function itemOfText(text: string): ItemText {
  const said = text.trim();
  const alone = ALONE.test(said) ? idsIn(said) : undefined;
  if (alone) return { name: '', ids: alone };
  const [, name = '', inside = ''] = said.match(IN_BRACKETS) ?? [];
  const ids = inside ? idsIn(inside) : undefined;
  return ids ? { name, ids } : { name: said, ids: [] };
}
