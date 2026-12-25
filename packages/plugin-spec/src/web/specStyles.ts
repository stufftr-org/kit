import { css } from 'lit';

/** Styles of <str-spec-input> and <str-spec-view> */
export const specStyles = css`
  :host {
    display: block;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
    margin-top: var(--str-space-2);
  }
  str-segmented {
    margin-bottom: var(--str-space-2);
  }
`;
