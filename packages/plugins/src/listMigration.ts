/**
 * @stufftr/plugins/listMigration - What lists took before `filters` and `place` (#1028; contract
 * version 0.1) as those: `authors` and `tags` were one filter, `calendar` the only one, `near`,
 * `radius` and `nearName` the place. Published pages keep showing what they did, not everything.
 */

import { registerPropsMigration } from './propsMigrations';

/** The contract version of lists that take `filters` and `place` */
export const LIST_VERSION = '0.2';

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

/** The tags as a filter's keys (`t` → `#t`) */
function tagKeys(tags: unknown): Record<string, unknown> {
  if (tags === undefined || tags === null) return {};
  // Tags read from the page's state as a whole have no names yet
  if (!isObject(tags) || Object.keys(tags).some((key) => key.startsWith('$')))
    throw new Error('`tags` aren’t written out: use `filters`');
  return Object.fromEntries(Object.entries(tags).map(([name, value]) => [`#${name}`, value]));
}

/** A list's props of version 0.1 as those of 0.2; props of 0.2 stay as they are */
export function migrateListProps(props: Readonly<Record<string, unknown>>) {
  const { authors, tags, calendar, near, radius, nearName, ...rest } = props;
  const filter =
    calendar === undefined
      ? { ...(authors === undefined ? {} : { authors }), ...tagKeys(tags) }
      : { addresses: { $list: calendar } };
  const place = {
    near,
    ...(radius === undefined ? {} : { radius }),
    ...(nearName === undefined ? {} : { names: nearName }),
  };
  return {
    ...rest,
    ...(Object.keys(filter).length > 0 && !rest.filters ? { filters: [filter] } : {}),
    ...(near !== undefined && !rest.place ? { place } : {}),
  };
}

/** Registers it for a list component, by its element type (`StrFeed`) */
export const registerListMigration = (type: string): (() => void) =>
  registerPropsMigration(type, { from: '0.1', to: LIST_VERSION, migrate: migrateListProps });
