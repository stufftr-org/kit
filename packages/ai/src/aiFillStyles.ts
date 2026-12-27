import { css } from 'lit';

export const aiFillStyles = css`
  :host {
    display: block;
  }
  form {
    display: grid;
    gap: var(--str-space-3);
  }
  textarea {
    min-height: 8em;
  }
  .key-help {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  .key-help summary {
    cursor: pointer;
    color: var(--str-color-primary);
  }
  .key-help ol,
  .key-help p {
    margin: var(--str-space-2) 0 0;
  }
  .key-help ol {
    padding-inline-start: var(--str-space-5);
  }
  h3,
  p {
    margin: 0;
  }
  .link {
    display: flex;
    gap: var(--str-space-2);
    align-items: start;
    overflow-wrap: anywhere;
  }
  .link .str-hint {
    display: block;
  }
  .row {
    display: flex;
    gap: var(--str-space-2);
    align-items: center;
    flex-wrap: wrap;
  }
`;
