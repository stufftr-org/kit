/** User-facing text of <str-section-menu>, with English defaults apps can override */

export interface SectionMenuMessages {
  /** What the menu is, for screen readers */
  label: string;
}

export const DEFAULT_SECTION_MENU_MESSAGES: SectionMenuMessages = {
  label: 'Sections',
};
