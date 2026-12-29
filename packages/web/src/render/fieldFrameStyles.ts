import { fileDropStyles } from '@stufftr/ui/web/file-drop';
import { css } from 'lit';
import { composerStyle } from '../composerStyle';

/** Styles of <str-field-frame> */
export const fieldFrameStyles = [
  fileDropStyles,
  composerStyle,
  css`
  /* Fields clearly further apart than a label and its input (UI finding 5 on #691): the page's
     gap between elements, and this */
  :host {
    display: block;
    padding-block-end: var(--str-space-2);
  }
  /* Around the field, not over its label and text */
  :host([drop-over]) {
    outline-offset: 2px;
  }
  /* In view mode: empty while its post hides empty fields, or named in its post's hideFields.
     Important: the styles of what it is placed in (a disclosure's panel) win over :host (#705) */
  :host([omitted]) {
    display: none !important;
  }
  /* The first field of a post leaves its label room for the post's ⋯ menu (#691) */
  .str-label,
  .str-checkbox {
    padding-inline-end: var(--str-corner-space, 0);
  }
  /* The post's formats at the field they change (formatPicker) */
  .publish-format {
    align-self: flex-start;
    margin-block-end: var(--str-space-1);
  }
  /* A yes/no field's box and label at the start of its row, not stretched to the middle */
  .str-checkbox {
    align-self: flex-start;
  }
  /* A parent can lay fields out as rows, the label beside the value (the wiki's infobox) */
  .str-field.view {
    display: var(--str-field-view-display, flex);
    grid-template-columns: var(--str-field-view-columns, none);
    align-items: baseline;
  }
  .str-field.view > :only-child,
  .str-field.view > [part='error'] {
    grid-column: 1 / -1;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
  }
  /* A value that is a web address */
  a.value {
    color: var(--str-color-primary);
    overflow-wrap: anywhere;
  }
  .label-hint {
    font-family: var(--str-font-family-mono);
    font-size: var(--str-text-xs);
    font-weight: normal;
    color: var(--str-color-on-surface-variant);
  }
`,
];
