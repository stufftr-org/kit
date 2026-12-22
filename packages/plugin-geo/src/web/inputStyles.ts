/** Styles of <str-geo-input> */

import { css } from 'lit';

export const geoInputStyles = css`
    :host {
      display: block;
    }

    .container {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .map {
      height: 300px;
      border: 1px solid var(--str-color-outline-variant);
      border-radius: var(--str-radius-sm);
    }

    /* Coordinate inputs */
    .coords-row {
      display: flex;
      gap: 1rem;
    }

    .coord-field {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .coord-input {
      font-family: var(--str-font-family-mono);
    }

    .geohash-display {
      font-family: var(--str-font-family-mono);
      font-size: var(--str-text-md);
      color: var(--str-color-on-surface);
      background: var(--str-color-surface-container);
      padding: 0.375rem 0.75rem;
      border-radius: var(--str-radius-sm);
      text-align: center;
      letter-spacing: 0.05em;
    }

`;
