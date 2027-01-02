import { css } from 'lit';

export const personDetailsStyles = css`
  :host {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-3);
  }
  .top {
    display: flex;
    align-items: center;
    gap: var(--str-space-3);
  }
  .top .str-avatar {
    width: 3.5rem;
    height: 3.5rem;
    font-size: var(--str-text-lg);
  }
  .identity {
    flex: 1;
    min-width: 0;
  }
  str-follow {
    flex: none;
  }
  .title {
    font-weight: 600;
    font-size: var(--str-text-md);
  }
  .sub {
    color: var(--str-color-on-surface-variant);
    font-size: var(--str-text-sm);
    overflow-wrap: anywhere;
  }
  .about {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--str-text-sm);
  }
  .row {
    display: flex;
    align-items: center;
    gap: var(--str-space-2);
  }
  .npub {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-family: var(--str-font-mono);
    font-size: var(--str-text-xs);
    color: var(--str-color-on-surface-variant);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--str-space-2);
  }
  .chats {
    display: flex;
    flex-direction: column;
    gap: var(--str-space-1);
  }
`;
