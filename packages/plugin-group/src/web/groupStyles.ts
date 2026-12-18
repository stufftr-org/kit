/** Styles of <str-group-input> and <str-group-view> */

import { css } from 'lit';

export const groupInputStyles = css`
  :host {
    display: block;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }

  .row {
    padding: var(--str-space-3);
    min-width: 0;
  }

  .row-header {
    display: flex;
    align-items: center;
    gap: var(--str-space-1);
    margin-bottom: var(--str-space-2);
  }

  .row-title {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
    font-size: var(--str-text-md);
    font-weight: 500;
    color: var(--str-color-on-surface-variant);
  }

  .add {
    align-self: start;
  }
`;

export const groupViewStyles = css`
  :host {
    display: block;
    min-width: 0;
    max-width: 100%;
  }

  /* Many columns scroll in the table, not the page */
  .scroll {
    overflow-x: auto;
  }

  table {
    border-collapse: collapse;
    width: 100%;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }

  th,
  td {
    padding: var(--str-space-2) var(--str-space-3);
    border-bottom: 1px solid var(--str-color-outline-variant);
    text-align: start;
    vertical-align: top;
    /* Around it text may break anywhere: here that would squeeze columns to a letter */
    overflow-wrap: normal;
    word-break: normal;
  }

  tr:last-child > td {
    border-bottom: none;
  }

  th {
    font-size: var(--str-text-sm);
    font-weight: 500;
    color: var(--str-color-on-surface-variant);
    white-space: nowrap;
  }

  dl {
    display: grid;
    grid-template-columns: minmax(0, auto) minmax(0, 1fr);
    gap: var(--str-space-1) var(--str-space-3);
    margin: 0;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }

  dt {
    color: var(--str-color-on-surface-variant);
  }

  dd {
    margin: 0;
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;
