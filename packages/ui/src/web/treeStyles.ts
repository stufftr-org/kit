import { css } from 'lit';

/** Styles of <str-tree> (tokens only) */
export const treeStyles = css`
  :host {
    display: block;
    min-width: 0;
  }
  /* An item is a row with round corners; Ignite UI draws its states as a layer over it */
  igc-tree-item::part(wrapper) {
    margin-inline: var(--str-space-2);
    padding-inline: var(--str-space-1);
    border-radius: var(--str-radius-md);
  }
  igc-tree-item::part(wrapper)::after {
    border: 0;
    border-radius: inherit;
    outline: none;
    background: none;
  }
  igc-tree-item::part(wrapper):hover {
    background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
  }
  /* The picked item in the theme's colors */
  igc-tree-item::part(active),
  igc-tree-item::part(active):hover {
    background: var(--str-color-secondary-container);
    color: var(--str-color-on-secondary-container);
  }
  igc-tree-item::part(focused) {
    box-shadow: none;
  }
  igc-tree-item:focus-visible::part(focused) {
    box-shadow: var(--str-focus-ring-inset);
  }
  /* A long label is cut in it (.label), not the "⋯" and its focus ring */
  igc-tree-item::part(label) {
    flex: 1;
    min-width: 0;
    overflow: visible;
  }
  /* An item's label, and at its end the "+" and the "⋯" */
  .row {
    display: flex;
    align-items: center;
    gap: var(--str-space-1);
    min-width: 0;
  }
  .add,
  .menu {
    flex: none;
  }
  /* One line: a long label is cut, its badges stay beside it */
  .item {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--str-space-2);
    min-width: 0;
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
