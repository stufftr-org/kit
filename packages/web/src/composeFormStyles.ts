/** Styles of the reply context panel and the publish format picker (`StrPost`, the composer) */

import { css } from 'lit';

export const composeFormStyles = css`
  .reply-target-panel {
    margin-bottom: var(--str-space-4);
  }

  .reply-target-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .reply-target-field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--str-text-sm);
    color: var(--str-color-on-surface-variant);
  }

  .reply-target-field input[readonly] {
    background: var(--str-color-surface-container);
    color: var(--str-color-on-surface-variant);
  }

  @media (max-width: 640px) {
    .reply-target-grid {
      grid-template-columns: 1fr;
    }
  }

  .publish-format-panel {
    margin-bottom: var(--str-space-4);
  }
  .publish-format-panel .str-hint {
    margin: 0;
  }
`;
