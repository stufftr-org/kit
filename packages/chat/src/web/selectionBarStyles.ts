import { css } from 'lit';

export const selectionBarStyles = css`
  .selection-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-2) var(--str-space-3);
    border-top: 1px solid var(--str-color-outline-variant);
    background: var(--str-color-surface-container);
  }
  .selection-count {
    flex: 1;
    font-weight: 600;
    font-size: var(--str-text-sm);
  }
  .select-box {
    flex: none;
    align-self: center;
    accent-color: var(--str-color-primary);
    cursor: pointer;
  }
  .person-trigger {
    display: flex;
    flex: 1;
    min-width: 0;
    align-items: center;
    gap: var(--str-space-3);
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .author-trigger {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
`;
