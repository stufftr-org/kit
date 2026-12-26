import { css } from 'lit';

export const profileStyles = css`
  :host {
    display: block;
    font-size: var(--str-text-md);
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }

  .person {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .avatar {
    width: 1.75rem;
    height: 1.75rem;
    background: var(--str-color-surface-container-highest);
  }

  .name {
    font-weight: 500;
    color: var(--str-color-on-surface);
  }

  .role {
    color: var(--str-color-on-surface-variant);
  }

  .role-input {
    width: 9rem;
    min-height: 2.25em;
  }

  str-search-box {
    margin-top: 0.375rem;
  }
`;
