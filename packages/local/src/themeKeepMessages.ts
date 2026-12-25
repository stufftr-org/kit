/**
 * User-facing text of keeping a theme (`themeKeep`), with English defaults apps can override
 * (`registerThemeSettings(messages)`): what each shared setting holds, shown when the user is
 * asked before "Use for all apps" writes it.
 */

export interface ThemeKeepMessages {
  /** What the standard `theme` setting holds */
  schemeSetting: string;
  /** What `x-stufftr-theme` holds */
  themeSetting: string;
}

export const DEFAULT_THEME_KEEP_MESSAGES: ThemeKeepMessages = {
  schemeSetting: 'Light, dark or system: the colour scheme every app can follow',
  themeSetting: 'Your theme: its design system, colours, font, size and roundness',
};
