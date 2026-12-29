import { css } from 'lit';

/** Styles of <str-segmented>: the row of buttons is the `str-segmented` primitive */
export const segmentedStyles = css`
  :host {
    display: inline-block;
    max-width: 100%;
    position: relative;
  }

  /* The buttons at their own width, measured and never seen; cut, so nothing scrolls to them */
  .measuring {
    position: absolute;
    inset: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }
  .measure {
    width: max-content;
    max-inline-size: none;
  }

  .measure .str-segment {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }
`;
