import { css } from 'lit';

export const unencryptedFilesStyles = css`
  :host {
    display: block;
  }

  .message {
    margin: 0;
  }

  ul {
    margin: var(--str-space-2) 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
  }

  li + li {
    margin-top: var(--str-space-2);
  }

  img {
    width: 2.5rem;
    height: 2.5rem;
    object-fit: cover;
    border-radius: var(--str-radius-sm);
  }

  .name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;
