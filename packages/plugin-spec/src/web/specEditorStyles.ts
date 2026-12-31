/** Styles of <str-spec-editor> (tokens only) */

import { css } from 'lit';

const fromBelow = css`
  display: block;
  inset-block: auto 0;
  z-index: 3;
  max-height: 45vh;
  padding-inline: var(--str-space-3);
  background: var(--str-color-surface);
  border-block-start: 1px solid var(--str-color-outline-variant);
  box-shadow: var(--str-elevation-2);
`;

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
  /* The page needs the room: its form is beside it while it scrolls, and on a phone below it */
  @container (min-width: 36rem) {
    .editor.on-page,
    :host([layout='stacked']) .editor.on-page {
      grid-template-columns: minmax(0, 3fr) minmax(14rem, 2fr);
    }
  }
  :host([layout='columns']) .editor.on-page {
    grid-template-columns: minmax(0, 3fr) minmax(14rem, 2fr);
  }
  .on-page .form-panel {
    position: sticky;
    inset-block-start: 0;
    max-height: 100vh;
    overflow: auto;
  }
  /* Too narrow for both: the picked element's form comes up from below */
  @container (max-width: 35.99rem) {
    .on-page.picked .form-panel,
    :host([layout='tree']) .on-page.picked .form-panel {
      ${fromBelow}
    }
    /* The picked element is scrolled to above it */
    .on-page.picked {
      --_covered-below: 50vh;
    }
  }
  /* One panel at a time: the page around it has the tabs */
  :host([layout='tree']) .tree-panel > str-segmented {
    display: none;
  }
  .pointer {
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
    overflow-wrap: anywhere;
  }
  /* The element's name with Move up / down / Remove, at the top of its form (UI finding 3 on #691),
     kept in view while the form scrolls */
  .element-head {
    position: sticky;
    inset-block-start: 0;
    z-index: 1;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--str-space-2);
    padding-block: var(--str-space-2);
    background: var(--str-color-surface);
    border-block-end: 1px solid var(--str-color-outline-variant);
  }
  .element-head h3 {
    margin: 0;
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
