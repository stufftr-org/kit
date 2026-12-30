import { css } from 'lit';

export const zapStyles = css`
  :host {
    display: inline-block;
  }

  :host([panel]) {
    display: block;
  }

  .zap {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-4);
    min-width: 0;
  }

  .zaps {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .zaps li {
    display: flex;
    gap: var(--str-space-3);
    align-items: center;
    min-width: 0;
  }

  .who {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .total,
  .sats {
    font-weight: 600;
  }

  .sats {
    white-space: nowrap;
  }
`;
