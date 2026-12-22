/** Styles of <str-spec-editor> (tokens only) */

import { css } from 'lit';

export const specEditorStyles = css`
  :host {
    display: block;
    container-type: inline-size;
  }
  /* The tree left, the picked element's form beside it; the form under it when narrow */
  .editor {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--str-space-4);
    align-items: start;
  }
  @container (min-width: 36rem) {
    .editor {
      grid-template-columns: minmax(12rem, 2fr) minmax(0, 3fr);
    }
  }
  /* Set by the page around it (its layout property) instead of by the width */
  :host([layout='columns']) .editor {
    grid-template-columns: minmax(12rem, 2fr) minmax(0, 3fr);
  }
  :host([layout='stacked']) .editor,
  :host([layout='tree']) .editor,
  :host([layout='element']) .editor {
    grid-template-columns: minmax(0, 1fr);
  }
  :host([layout='tree']) .form-panel,
  :host([layout='element']) .tree-panel {
    display: none;
  }
  .tree-panel {
    display: grid;
    gap: var(--str-space-3);
    justify-items: stretch;
  }
  .pointer {
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
    overflow-wrap: anywhere;
  }
  .element-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    padding-block-start: var(--str-space-2);
    border-block-start: 1px solid var(--str-color-outline-variant);
  }
  /* Fields clearly further apart than a label and its input (UI finding 5 on #691) */
  .props {
    display: grid;
    gap: var(--str-space-5);
  }
  .prop-key {
    font-family: var(--str-font-family-mono);
    font-size: var(--str-text-xs);
    font-weight: normal;
    color: var(--str-color-on-surface-variant);
  }
  textarea.str-input {
    font-family: var(--str-font-family-mono);
    min-height: 4rem;
  }
  .add {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    align-items: end;
  }
  .modes {
    display: flex;
    gap: var(--str-space-2);
    margin-block: var(--str-space-3);
  }
`;
