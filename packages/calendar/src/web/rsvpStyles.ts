import { css } from 'lit';

export const rsvpStyles = css`
  :host {
    display: inline-block;
  }

  .who-button {
    border-style: dashed;
  }

  .who-group + .who-group {
    margin-top: var(--str-space-3);
  }

  .who-title {
    font-size: var(--str-text-sm);
    font-weight: 600;
    color: var(--str-color-on-surface-variant);
    margin-bottom: 0.25rem;
  }

  .rsvp {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem;
  }

  .count {
    margin-left: 0.125rem;
    opacity: 0.8;
  }

  .error {
    margin: var(--str-space-1) 0 0;
  }
`;
