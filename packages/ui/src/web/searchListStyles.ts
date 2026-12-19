import { css } from 'lit';

/**
 * Styles of <str-search-list>, which draws into the light DOM: added once to the document or
 * shadow root it is in (`addLightStyles`), in the primitives' cascade layer, so the caller's own
 * rules for the list (its classes on the element, `option-class`) win.
 */
export const searchListStyles = css`
  @layer str.primitives {
    str-search-list {
      display: block;
    }

    str-search-list[hidden] {
      display: none !important;
    }

    .str-search-option {
      display: flex;
      align-items: center;
      gap: var(--str-space-3);
      min-height: 2.75em;
      padding: var(--str-space-2) var(--str-space-4);
      color: var(--str-color-on-surface);
      cursor: pointer;
    }

    .str-search-option:hover,
    .str-search-option.str-active {
      background: color-mix(in srgb, var(--str-color-on-surface) 8%, transparent);
    }

    .str-search-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }

    .str-search-detail {
      color: var(--str-color-on-surface-variant);
      font-size: var(--str-text-sm);
    }
  }
`;
