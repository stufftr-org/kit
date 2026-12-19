import { css } from 'lit';

/**
 * Styles of <str-theme-editor>: the controls in responsive columns, the colors in a row, the theme
 * as code below; the compact form in a row. Its own look comes from the tokens (the theme it edits changes them too).
 */
export const themeEditorStyles = css`
  :host {
    display: block;
  }

  .str-theme-editor,
  .code {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }

  /* The compact form: the switch and Customize in a row; the full editor in a panel beside them */
  .compact {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }

  .customize {
    box-sizing: border-box;
    width: min(40rem, calc(100vw - var(--str-space-4) * 2));
    padding: var(--str-space-4);
  }

  .controls {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: var(--str-space-3) var(--str-space-4);
    align-items: start;
  }

  /* Four options don't fit one column: the light/dark switch gets its own row */
  .wide {
    grid-column: 1 / -1;
  }

  .colors {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-3);
    margin: 0;
    padding: 0;
    border: none;
  }

  .colors legend {
    margin-bottom: var(--str-space-2);
    padding: 0;
  }

  .color {
    min-width: 5rem;
  }

  input[type='color'] {
    width: 100%;
    height: calc(var(--str-space) * 10);
    padding: 0;
    border: 1px solid var(--str-color-outline-variant);
    border-radius: var(--str-radius-sm);
    background: none;
    cursor: pointer;
  }

  input[type='range'] {
    width: 100%;
    accent-color: var(--str-color-primary);
  }

  textarea,
  pre {
    font-family: var(--str-font-family-mono);
    font-size: var(--str-text-sm);
  }

  pre {
    margin: 0;
    padding: var(--str-space-3);
    overflow: auto;
    border-radius: var(--str-radius-sm);
    background: var(--str-color-surface-container-high);
    color: var(--str-color-on-surface);
    white-space: pre-wrap;
  }

  .str-message {
    margin: 0;
  }

  /* "Use for all apps" and what it did */
  .share {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
`;
