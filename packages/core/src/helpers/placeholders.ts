/**
 * Placeholders in a text of a manifest or a contract: a template (`"${name} (Beer)"`) or a path of
 * stored data (`"chats/${protocol}/${chat}"`). Written `${name}`, as json-render does; templates
 * reach the code that fills them as `{name}` (`barePlaceholders`). One reader for all of them.
 */

/** A `{placeholder}`: a name, or a dotted path into its value */
export const PLACEHOLDER = /\{([\w-]+(?:\.[\w-]+)*)\}/g;

const WRITTEN = /\$\{([^}]+)\}/g;

/** `${name}` as `{name}` */
export const barePlaceholders = (text: string): string => text.replace(WRITTEN, '{$1}');

/** What each `${…}` of a text names, as written (a name, or a state path) */
export const writtenPlaceholders = (text: string): string[] =>
  [...text.matchAll(WRITTEN)].map((match) => match[1] ?? '');

/** The names of a text's `{placeholders}`, in order */
export const placeholderNames = (text: string): string[] =>
  [...text.matchAll(PLACEHOLDER)].map((match) => match[1] ?? '');

/** Each `{placeholder}` replaced by its value */
export const fillPlaceholders = (text: string, fill: (name: string) => string): string =>
  text.replace(PLACEHOLDER, (_, name: string) => fill(name));
