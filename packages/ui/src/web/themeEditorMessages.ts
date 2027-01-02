/**
 * User-facing text of <str-theme-editor>, with English defaults. Apps override any of it with its
 * `messages` property (e.g. translations).
 */

import type { SeedName } from '../palette';
import type { DesignSystem, ThemeSize } from '../theme';

export interface ThemeEditorMessages {
  /** The compact form's switch: light, dark, auto and the presets */
  theme: string;
  /** The compact form's button that opens the full editor */
  customize: string;
  design: string;
  /** Each design system's name */
  designs: Record<DesignSystem, string>;
  /** The light or dark choice */
  scheme: string;
  /** The theme leaves light or dark to the app */
  schemeUnset: string;
  /** The system's setting */
  schemeAuto: string;
  schemeLight: string;
  schemeDark: string;
  colors: string;
  /** Each seed color's name */
  seeds: Record<SeedName, string>;
  font: string;
  /** Under the font: the page has to load a font it names */
  fontHint: string;
  fontSize: string;
  roundness: string;
  elevation: string;
  spacing: string;
  size: string;
  sizes: Record<ThemeSize, string>;
  /** Back to no theme: the app's and the tokens' values */
  reset: string;
  /** The theme as JSON, which can be edited */
  json: string;
  copyJson: string;
  /** The text isn't JSON */
  jsonInvalid: string;
  /** The JSON isn't an object */
  jsonNotObject: string;
  /** The theme as CSS for the page */
  css: string;
  copyCss: string;
  /** Instead of the CSS of a theme that sets nothing */
  cssEmpty: string;
  /** What is kept, when the user is asked where (`<str-keep-prompt>`, `<str-kept-data>`) */
  keepLabel: string;
  /** Writes the theme to a target written only on request (`keep="nostr"`): every app reads it */
  shareAll: string;
  /** After `shareAll` */
  sharedAll: string;
  /** After `shareAll`, when the user chose to keep it on this device */
  sharedHere: string;
  /** Takes the look that is on out of the themes to pick */
  removeLook: (name: string) => string;
  /** In a page inside an app, above the page's looks */
  offerHint: string;
  /** In a look's preview, a tiny page: a line of text, a button and a chip */
  sampleText: string;
  sampleButton: string;
  sampleChip: string;
  addLook: string;
  /** `addLook` for a screen reader, with the look's name */
  addLookNamed: (name: string) => string;
  /** Instead of `addLook`: it is among the app's themes */
  lookAdded: string;
  /** A look whose text stands out too little from its background */
  hardToRead: string;
}

export const DEFAULT_THEME_EDITOR_MESSAGES: ThemeEditorMessages = {
  theme: 'Theme',
  customize: 'Customize',
  design: 'Design system',
  designs: { material: 'Material', fluent: 'Fluent', bootstrap: 'Bootstrap', indigo: 'Indigo' },
  scheme: 'Light or dark',
  schemeUnset: "App's",
  schemeAuto: 'Auto',
  schemeLight: 'Light',
  schemeDark: 'Dark',
  colors: 'Colors',
  seeds: {
    primary: 'Primary',
    secondary: 'Secondary',
    tertiary: 'Tertiary',
    surface: 'Surface',
    gray: 'Gray',
  },
  font: 'Font',
  fontHint: 'A font family list; the page loads the font',
  fontSize: 'Font size',
  roundness: 'Roundness',
  elevation: 'Shadows',
  spacing: 'Spacing',
  size: 'Size',
  sizes: { small: 'Small', medium: 'Medium', large: 'Large' },
  reset: 'Reset',
  json: 'Theme (JSON)',
  copyJson: 'Copy JSON',
  jsonInvalid: 'Not valid JSON: the theme stays as it was',
  jsonNotObject: 'A theme is a JSON object: the theme stays as it was',
  css: 'CSS',
  copyCss: 'Copy CSS',
  cssEmpty: '/* Change a setting above */',
  keepLabel: 'Your theme',
  shareAll: 'Use for all apps',
  sharedAll: 'Your other apps get this theme',
  sharedHere: 'Kept on this device only',
  removeLook: (name) => `Remove “${name}”`,
  offerHint:
    'Looks of this page. The app keeps its own: add one to choose it in the theme settings.',
  sampleText: 'A page looks like this.',
  sampleButton: 'Button',
  sampleChip: 'Tag',
  addLook: 'Add to my themes',
  addLookNamed: (name) => `Add “${name}” to my themes`,
  lookAdded: 'In your themes',
  hardToRead: 'Its text may be hard to read',
};
