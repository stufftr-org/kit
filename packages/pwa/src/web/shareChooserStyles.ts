import { css } from 'lit';

export const shareChooserStyles = css`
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
