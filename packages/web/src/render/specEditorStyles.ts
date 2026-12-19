/** Styles of <str-spec-editor> (tokens only) */

import { css } from 'lit';

export const specEditorStyles = css`
  :host {
    display: block;
  }
  .editor {
    display: grid;
    grid-template-columns: minmax(12rem, 1fr) minmax(16rem, 2fr);
    gap: var(--str-space-4);
  }
  @media (max-width: 700px) {
    .editor {
      grid-template-columns: 1fr;
    }
  }
  ul.tree {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ul.tree ul.tree {
    padding-inline-start: var(--str-space-4);
  }
  .node {
    display: flex;
    align-items: center;
    gap: var(--str-space-1);
  }
  .node .pick {
    flex: 1;
    text-align: start;
  }
  .slot {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  .props {
    display: grid;
    gap: var(--str-space-3);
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
