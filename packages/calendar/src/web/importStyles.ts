import { css } from 'lit';

/** <str-calendar-import>'s and its parts' layout */
export const importStyles = css`
  :host {
    display: block;
  }

  section,
  .entry {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }

  .entry p,
  section p {
    margin: 0;
  }

  ul {
    margin: 0;
    padding-left: var(--str-space-4);
  }

  /* What is done with the ticked ones, in reach at the end of a long list */
  .actions {
    position: sticky;
    bottom: 0;
    z-index: 1;
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
    padding: var(--str-space-3) 0;
    background: var(--str-color-surface);
    border-top: 1px solid var(--str-color-outline-variant);
  }

  .count {
    font-variant-numeric: tabular-nums;
  }

  .saved {
    display: inline-flex;
    align-items: center;
  }

  form {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
`;
