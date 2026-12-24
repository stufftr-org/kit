/**
 * The relays a manifest's fields name in their settings (`relays`, or a setting ending in `Relays`
 * such as `searchRelays`): a manifest from relays isn't trusted, so whoever gives a field to code
 * that connects (drawing it, its actions while publishing) says which of them it may use (#705)
 */

import type { NostrPostManifest, PostField } from './types';

type Input = Readonly<Record<string, unknown>>;

/** A relay list a spec names: `relays`, or a field setting ending in `Relays` (`searchRelays`) */
export const isRelayList = (name: string, value: unknown): value is unknown[] =>
  (name === 'relays' || name.endsWith('Relays')) && Array.isArray(value);

/**
 * A field's settings with each relay list as `allowed` gives it; without the setting where it
 * leaves none, so the field uses its own (an empty list would read from nowhere)
 */
export function inputWithRelays(
  input: Input,
  allowed: (relays: readonly unknown[]) => readonly string[] | undefined
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).flatMap(([name, value]) => {
      if (!isRelayList(name, value)) return [[name, value]];
      const relays = allowed(value);
      return relays?.length ? [[name, relays]] : [];
    })
  );
}

/** A field whose settings name relays, with `change` applied to them; any other as it is */
export function fieldWithRelays(field: PostField, change: (input: Input) => Input): PostField {
  const { input } = field;
  if (!input || !Object.entries(input).some(([name, value]) => isRelayList(name, value)))
    return field;
  return { ...field, input: change(input) as PostField['input'] };
}

/** A post type with each field's relays changed (`fieldWithRelays`) */
export const withFieldRelays = (
  post: NostrPostManifest,
  change: (input: Input) => Input
): NostrPostManifest => ({
  ...post,
  fields: post.fields.map((field) => fieldWithRelays(field, change)),
});
