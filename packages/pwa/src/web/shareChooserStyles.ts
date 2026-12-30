import { css } from 'lit';

export const shareChooserStyles = css`
  /* What it finds is in the dialog, which would cut off a list over it */
  str-search-box {
    min-height: 19rem;
    margin-top: var(--str-space-3);
  }
  str-search-box::part(menu) {
    position: static;
    margin-top: var(--str-space-1);
    box-shadow: none;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }
  .label {
    font-weight: 600;
  }
  .desc {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
  }
`;
