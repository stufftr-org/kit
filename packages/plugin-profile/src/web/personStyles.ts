import { css } from 'lit';

export const personStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .who {
    display: flex;
    align-items: center;
    gap: var(--str-space-3);
  }
  .who .str-avatar {
    flex: none;
    width: 4rem;
    height: 4rem;
    font-size: var(--str-text-xl);
  }
  .name {
    font-size: var(--str-text-lg);
    font-weight: 600;
  }
  .about {
    margin: 0;
    white-space: pre-wrap;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
`;
