import { css } from 'lit';

/** Styles of <str-tree> (tokens only) */
export const treeStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  /* The picked item in the theme's colors */
  igc-tree-item::part(active) {
    background: var(--str-color-secondary-container);
    color: var(--str-color-on-secondary-container);
  }
  /* An item's label, its "+" and its "⋯" */
  .row {
    display: inline-flex;
    align-items: center;
    gap: var(--str-space-1);
    min-width: 0;
    max-width: 100%;
  }
  .add,
  .menu {
    flex: none;
  }
  /* One line: a long label is cut, its badges stay beside it */
  .item {
    display: inline-flex;
    align-items: center;
    gap: var(--str-space-1);
    min-width: 0;
    max-width: 100%;
  }
  .label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .str-badge,
  .str-avatar {
    flex: none;
  }
  .str-avatar {
    width: 1.75em;
    height: 1.75em;
  }
  /* Read by screen readers only */
  .hidden-text {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .note {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
  /* Until the library has loaded: the items as a nested list */
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  ul ul {
    padding-inline-start: var(--str-space-4);
  }
  li > button {
    width: 100%;
    justify-content: start;
    text-align: start;
  }
`;
