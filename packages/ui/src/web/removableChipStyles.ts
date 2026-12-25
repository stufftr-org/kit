import { css } from 'lit';

/** Styles of <str-removable-chip>: the chip is the `str-chip` primitive (tokens only) */
export const removableChipStyles = css`
  :host {
    display: inline-flex;
    max-width: 100%;
  }
  .str-chip {
    gap: var(--str-space-1);
    max-width: 100%;
  }
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  ::slotted(*) {
    flex: none;
  }
  .str-icon-button {
    margin-inline-end: calc(-1 * var(--str-space-1));
  }
`;
