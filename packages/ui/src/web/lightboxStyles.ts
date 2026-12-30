/** Styles of <str-lightbox> */

import { css } from 'lit';

export const lightboxStyles = css`
  dialog {
    width: 100vw;
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    overflow: hidden;
    background: none;
    color: var(--str-color-on-scrim);
  }
  dialog::backdrop {
    background: var(--str-color-scrim);
    opacity: 0.88;
  }
  .slide {
    display: flex;
    flex-direction: column;
    height: 100%;
    margin: 0;
  }
  .slide:fullscreen {
    background: var(--str-color-scrim);
  }
  .stage {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 0;
    touch-action: none;
  }
  /* As large as the photo: what stays covered while a zoomed one is dragged */
  .frame {
    display: flex;
  }
  img,
  video {
    display: block;
    max-width: calc(100vw - 2 * var(--str-space-3));
    max-height: calc(100dvh - 9rem);
  }
  /* Above a zoomed photo */
  .tools,
  .nav,
  figcaption {
    z-index: 1;
  }
  .tools {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--str-space-1);
    padding: var(--str-space-2) var(--str-space-3);
  }
  .count {
    margin-inline-end: auto;
    padding: 0 var(--str-space-2);
    font-size: var(--str-text-md);
  }
  .count,
  button {
    border-radius: var(--str-radius-full);
    background: color-mix(in srgb, var(--str-color-scrim) 60%, transparent);
    color: var(--str-color-on-scrim);
  }
  .nav {
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    font-size: var(--str-text-xl);
  }
  .prev {
    left: var(--str-space-2);
  }
  .next {
    right: var(--str-space-2);
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    align-self: center;
    gap: var(--str-space-2) var(--str-space-4);
    max-height: 5rem;
    margin: var(--str-space-2) var(--str-space-3);
    padding: var(--str-space-1) var(--str-space-3);
    overflow: auto;
    border-radius: var(--str-radius-md);
    background: color-mix(in srgb, var(--str-color-scrim) 60%, transparent);
    font-size: var(--str-text-md);
  }
  .alt {
    flex-basis: 100%;
  }
  .byline {
    font-size: var(--str-text-sm);
  }
  a {
    color: inherit;
  }
`;
