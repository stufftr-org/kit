/** Styles of "Relays named by pages" in <str-post-local> (#705) */

import { css } from 'lit';

export const manifestRelaysStyles = css`
  .manifest-relays {
    display: grid;
    gap: var(--str-space-3);
  }
  .manifest-relays h3,
  .manifest-relays p {
    margin: 0;
  }
  .manifest-relays ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .manifest-relays li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--str-space-2);
  }
  .manifest-relays .label {
    flex: 1 1 12rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
`;
