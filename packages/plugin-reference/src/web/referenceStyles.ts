import { css } from 'lit';

/** Styles of <str-reference-input> */
export const referenceInputStyles = css`
  :host {
    display: block;
  }

  .container {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .row {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .row .str-input {
    flex: 1;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .item {
    flex-direction: row;
    align-items: center;
    padding: var(--str-space-1) var(--str-space-1) var(--str-space-1) var(--str-space-3);
  }

  .item a {
    flex: 1;
    color: var(--str-color-primary);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item a:hover {
    text-decoration: underline;
  }
`;

/** Styles of <str-reference-view> */
export const referenceViewStyles = css`
  :host {
    display: block;
  }

  .list {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  a {
    color: var(--str-color-info);
    text-decoration: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  a:hover {
    text-decoration: underline;
  }
`;
