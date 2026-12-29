import { css } from 'lit';

export const searchBoxStyles = css`
  :host {
    display: block;
    position: relative;
    font-size: var(--str-text-md);
  }

  .results {
    position: absolute;
    z-index: 10;
    left: 0;
    right: 0;
    top: calc(100% + 0.25rem);
    max-height: 16rem;
    overflow-y: auto;
  }

  .result {
    width: 100%;
    height: auto;
    min-height: 3em;
    text-align: start;
  }

  .str-avatar {
    width: 1.75rem;
    height: 1.75rem;
  }

  /* A name and what tells it apart, each on one line, cut with … */
  .found {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  .found > * {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .label {
    font-weight: 500;
    color: var(--str-color-on-surface);
  }

  .detail {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }

  .mark {
    flex: none;
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-xs);
  }

  .note {
    padding: 0.375rem 0.5rem;
    color: var(--str-color-on-surface-variant);
  }
`;
