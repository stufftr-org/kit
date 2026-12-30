import { css } from 'lit';

/** Styles shared by <str-list-save> and <str-list-view> */
export const listStyles = css`
  :host {
    display: inline-block;
    position: relative;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }

  .save-btn[aria-pressed='true'] {
    background: var(--str-color-secondary-container);
    border-color: transparent;
    color: var(--str-color-on-secondary-container);
  }

  .panel {
    position: absolute;
    z-index: 10;
    top: calc(100% + 0.25rem);
    left: 0;
    min-width: 16rem;
    padding: var(--str-space-3);
    border: 0;
    gap: var(--str-space-2);
  }

  /* Shown as a popover (top layer): <str-popover-panel> places it next to its button */
  .panel[popover] {
    position: fixed;
    inset: auto;
    margin: 0;
    color: inherit;
    max-height: calc(100vh - 1rem);
    overflow: auto;
  }
  /* In a view's header the button sits at the right edge: open the panel leftwards */
  :host(.view-action) .panel {
    left: auto;
    right: 0;
  }

  :host([panel]) {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
    padding-bottom: var(--str-space-4);
  }

  .list-option {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem;
    cursor: pointer;
  }

  .count {
    margin-left: auto;
  }

  .new-list .str-input {
    flex: 1;
    min-width: 0;
    min-height: 2.25em;
  }

  .add-items,
  .create {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    margin-top: var(--str-space-2);
  }

  .add-items > *,
  .create > .new-list {
    flex: 1 1 100%;
  }

  .actions {
    display: flex;
    justify-content: flex-end;
  }

  /* <str-list-view>, <str-list-input> */
  :host(str-list-view),
  :host(str-list-input) {
    display: block;
  }

  .list {
    margin-bottom: 1rem;
  }

  .list-header {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
  }

  .list-header h3 {
    margin: 0 0 0.375rem;
    font-size: var(--str-text-lg);
    font-weight: 500;
  }

  .list-description {
    margin: 0 0 0.375rem;
    color: var(--str-color-on-surface-variant);
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .nested {
    flex-basis: 100%;
    padding-inline-start: var(--str-space-4);
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0;
    border-bottom: 1px solid var(--str-color-outline-variant);
  }

  .item-title {
    text-decoration: none;
    flex: 1;
    padding: 0;
    border: 0;
    background: none;
    color: var(--str-color-primary);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
`;
