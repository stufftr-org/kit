import { css } from 'lit';

export const venueViewStyles = css`
  :host {
    display: block;
  }
  .place {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-2);
  }
  .venue-name {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    font-weight: 600;
    font-size: var(--str-text-md);
    color: var(--str-color-on-surface);
  }
  .venue-pin {
    display: inline-flex;
    flex-shrink: 0;
    color: var(--str-color-on-surface-variant);
  }
  .venue-action {
    margin-left: auto;
    font-weight: 400;
  }
  .venue-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
  .venue-link {
    text-decoration: none;
  }
  .venue-details {
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .venue-details summary {
    cursor: pointer;
  }
  .venue-meta {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    margin-top: var(--str-space-1);
    font-family: var(--str-font-family-mono);
  }
  .venue-draft {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
  .venue-wiki {
    font-size: var(--str-text-sm);
  }
  .venue-wiki summary {
    cursor: pointer;
    color: var(--str-color-primary);
    font-weight: 500;
  }
  .google-card {
    margin-top: var(--str-space-2);
    border-radius: var(--str-radius-sm);
  }
`;
