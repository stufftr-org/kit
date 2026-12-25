/**
 * @stufftr/map - Map labels in the reader's language
 *
 * Vector tiles carry each place's name in many languages; a style shows the local one. This gives
 * the MapLibre expression that takes the reader's, then Latin script, English, and the local name.
 */

/** A MapLibre expression, as JSON */
export type LabelExpression = readonly unknown[];

/** The languages a locale stands for in OpenMapTiles' names: `pt-BR` → `pt`, `zh-TW` → `zh-Hant`, `zh` */
export function labelLanguages(locale: string | undefined): string[] {
  const [language = '', ...rest] = (locale ?? '').split('-');
  if (!/^[a-z]{2,3}$/i.test(language)) return [];
  const code = language.toLowerCase();
  if (code !== 'zh') return [code === 'nb' || code === 'nn' ? 'no' : code];
  const traditional = rest.some((part) => /^(hant|tw|hk|mo)$/i.test(part));
  return [traditional ? 'zh-Hant' : 'zh-Hans', 'zh'];
}

export const labelExpression = (locale: string | undefined): LabelExpression => [
  'coalesce',
  ...labelLanguages(locale).map((language) => ['get', `name:${language}`]),
  ['get', 'name:latin'],
  ['get', 'name_en'],
  ['get', 'name:en'],
  ['get', 'name'],
];

/** Whether a style's `text-field` shows a name (others: a road's number, a house number) */
export const showsName = (textField: unknown): boolean => {
  const text = JSON.stringify(textField) ?? '';
  return /"name[:_"]|\{name/.test(text);
};
