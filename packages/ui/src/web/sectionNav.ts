/**
 * @stufftr/ui/web - What a navigation (`<str-tabs>`, `<str-section-menu>`) shows of its
 * `<str-section>` children (#696, Q35): their entries, and the sections inside each.
 */

import type { StrSection } from './section';
import './section';

/** One entry of a navigation */
export interface SectionItem {
  id: string;
  label: string;
  /** An icon's name (`strIcons`) or an emoji */
  icon?: string;
  disabled?: boolean;
}

const isSection = (element: Element): element is StrSection => element.localName === 'str-section';

/**
 * The sections a navigation shows: its `<str-section>` children that aren't hidden, each named by
 * its `id` (one without gets `section-<n>`, its place)
 */
export function navSections(parent: Element): StrSection[] {
  const sections = [...parent.children].filter(isSection);
  sections.forEach((section, i) => {
    if (!section.id) section.id = `section-${i}`;
  });
  return sections.filter((section) => !section.hidden);
}

/** The entries of `sections`: id, label (else the id), icon, disabled */
export const sectionItems = (sections: readonly StrSection[]): SectionItem[] =>
  sections.map((section) => ({
    id: section.id,
    label: section.label || section.id,
    ...(section.icon ? { icon: section.icon } : {}),
    ...(section.disabled ? { disabled: true } : {}),
  }));

/** The sections inside `section` that aren't hidden, wherever they are in its content */
export function innerSections(section: Element): StrSection[] {
  const found: StrSection[] = [];
  const walk = (at: Element) => {
    for (const child of at.children) {
      if (isSection(child)) {
        if (!child.hidden) found.push(child);
      } else walk(child);
    }
  };
  walk(section);
  return found;
}
