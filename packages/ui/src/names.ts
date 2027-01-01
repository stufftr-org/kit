/**
 * @stufftr/ui - Class and part names
 *
 * The names every UI target shares: the `str-` classes of the primitives (shadow DOM and light
 * DOM), and the `part` names components expose for `::part()` styling.
 */

/** Classes of the shared primitives (see `primitivesCss`) */
export const strClass = {
  app: 'str-app',
  headline: 'str-headline',
  title: 'str-title',
  button: 'str-button',
  iconButton: 'str-icon-button',
  icon: 'str-icon',
  field: 'str-field',
  label: 'str-label',
  input: 'str-input',
  hint: 'str-hint',
  fieldError: 'str-field-error',
  checkbox: 'str-checkbox',
  chip: 'str-chip',
  customEmoji: 'str-custom-emoji',
  badge: 'str-badge',
  card: 'str-card',
  cardHeader: 'str-card-header',
  cardIcon: 'str-card-icon',
  cardTitle: 'str-card-title',
  cardSubtitle: 'str-card-subtitle',
  list: 'str-list',
  listItem: 'str-list-item',
  divider: 'str-divider',
  code: 'str-code',
  dialog: 'str-dialog',
  dialogHeader: 'str-dialog-header',
  dialogTitle: 'str-dialog-title',
  dialogBody: 'str-dialog-body',
  dialogActions: 'str-dialog-actions',
  menu: 'str-menu',
  menuItem: 'str-menu-item',
  segmented: 'str-segmented',
  segment: 'str-segment',
  tabs: 'str-tabs',
  tab: 'str-tab',
  message: 'str-message',
  snackbar: 'str-snackbar',
  empty: 'str-empty',
  loading: 'str-loading',
  progress: 'str-progress',
  avatar: 'str-avatar',
  toolbar: 'str-toolbar',
  spacer: 'str-spacer',
} as const;

/** Modifier classes, combined with a primitive class (`str-button str-filled`) */
export const strModifier = {
  filled: 'str-filled',
  tonal: 'str-tonal',
  outlined: 'str-outlined',
  text: 'str-text',
  elevated: 'str-elevated',
  danger: 'str-danger',
  small: 'str-small',
  selected: 'str-selected',
  active: 'str-active',
  required: 'str-required',
  invalid: 'str-invalid',
  primary: 'str-primary',
  error: 'str-error',
  success: 'str-success',
  warning: 'str-warning',
  info: 'str-info',
  tertiary: 'str-tertiary',
} as const;

/**
 * Part names components expose, the same in every component, so one `::part()` rule styles
 * them all: `str-post::part(button)`. An element can carry several (`button primary`).
 */
export const strPart = {
  /** The component's outer box */
  container: 'container',
  /** A card or item of a list or feed */
  card: 'card',
  header: 'header',
  title: 'title',
  content: 'content',
  footer: 'footer',
  actions: 'actions',
  /** Any button; the main action also carries `primary` */
  button: 'button',
  primary: 'primary',
  /** Text inputs, textareas and selects */
  input: 'input',
  label: 'label',
  hint: 'hint',
  error: 'error',
  chip: 'chip',
  badge: 'badge',
  dialog: 'dialog',
  menu: 'menu',
  avatar: 'avatar',
  media: 'media',
} as const;

export type StrPart = (typeof strPart)[keyof typeof strPart];

/**
 * Every part name, for `exportparts` on a component inside another: the outer component's
 * `::part()` then reaches the inner one (`<str-post-card exportparts=${strExportParts}>`).
 */
export const strExportParts: string = Object.values(strPart).join(', ');
