import { css } from 'lit';

export const geoViewStyles = css`
  :host {
    display: block;
  }
  .geo-view {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
    padding: var(--str-space-1) 0;
    flex-wrap: wrap;
  }
  .pin {
    display: inline-flex;
    color: var(--str-color-on-surface-variant);
  }
  .links {
    display: inline-flex;
    align-items: center;
    gap: var(--str-space-2);
    flex-wrap: wrap;
  }
  .map-link {
    text-decoration: none;
  }
  .geo-details {
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .geo-details summary {
    cursor: pointer;
  }
  .geo-meta {
    display: inline-flex;
    gap: var(--str-space-2);
    margin-top: var(--str-space-1);
    font-family: var(--str-font-family-mono);
  }
`;
