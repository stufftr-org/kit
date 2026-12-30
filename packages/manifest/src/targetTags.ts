/**
 * @stufftr/manifest/targetTags - Which of an event's tags are a target's, where several write the
 * same name with other fixed elements after the value (`tagExtra`, #1004): a review's
 * `["rating", "0.8"]` and `["rating", "0.9", "drinks"]`
 */

import type { NostrTarget } from './types';

const extraOf = (target: NostrTarget): readonly string[] => target.tagExtra ?? [];

const hasExtra = (tag: readonly string[], extra: readonly string[]): boolean =>
  extra.every((element, i) => (tag[i + 2] ?? '') === element);

/**
 * Whether a tag is the target's: with its own `tagExtra`, or without that of the others writing the
 * name. A rating (`scale`) with another category, which no field here asks for, isn't the overall one
 */
export function tagMatcher(
  target: NostrTarget,
  all: readonly NostrTarget[]
): (tag: readonly string[]) => boolean {
  const own = extraOf(target);
  const others = all.filter(
    (t) => t.kind === target.kind && t.target === 'tag' && t.tagName === target.tagName
  );
  const isShared = others.some((t) => extraOf(t).join('\n') !== own.join('\n'));
  return (tag) => {
    if (tag[0] !== target.tagName) return false;
    if (own.length > 0) return (!isShared && !target.scale) || hasExtra(tag, own);
    if (target.scale && tag[2]) return false;
    return !others.some((t) => extraOf(t).length > 0 && hasExtra(tag, extraOf(t)));
  };
}

/** The event's tags without those of the same name that are another target's */
export function tagsOfTarget(
  tags: string[][],
  target: NostrTarget,
  all: readonly NostrTarget[]
): string[][] {
  const matches = tagMatcher(target, all);
  return tags.filter((tag) => tag[0] !== target.tagName || matches(tag));
}
