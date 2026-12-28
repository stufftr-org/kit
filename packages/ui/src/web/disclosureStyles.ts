import { css } from 'lit';

/** Styles of <str-disclosure> (tokens only): a compact header, the content under it */
export const disclosureStyles = css`
  :host {
    display: block;
  }
  /* No box of its own: with all its content hidden it leaves no gap either */
  :host([mode='view']:not([fold-in='view'])),
  :host([fold-in='view']:not([mode='view'])) {
    display: contents;
  }
  igc-expansion-panel {
    background: transparent;
    color: inherit;
  }
  igc-expansion-panel::part(header) {
    padding: var(--str-space-1) var(--str-space-2);
    min-height: 0;
    background: transparent;
  }
  igc-expansion-panel::part(title) {
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  igc-expansion-panel::part(content) {
    padding: var(--str-space-2) var(--str-space-2) var(--str-space-1);
  }
  summary {
    cursor: pointer;
    padding: var(--str-space-1) var(--str-space-2);
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }
  .content {
    padding: var(--str-space-2) var(--str-space-2) var(--str-space-1);
  }
`;
