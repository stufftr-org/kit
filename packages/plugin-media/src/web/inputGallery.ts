/** The files chosen in <str-media-input>: a preview each, remove, and a photo's description */

import { html, nothing } from 'lit';
import { previewUrl } from '../browser/uploadLater';
import { isImageUrl, isVideoUrl } from '../core';
import { mediaFileOf } from '../mediaFiles';
import type { MediaMessages } from '../mediaMessages';
import { shownSrc } from './shownSrc';

export interface InputGallery {
  urls: readonly string[];
  messages: MediaMessages;
  /** An input for each photo's description (`alt`) */
  alt: boolean;
  onRemove: (index: number) => void;
  onAlt: (url: string, alt: string) => void;
}

/** What a file that isn't shown is called: a kept file's name, else its address, shortened */
const nameOf = (url: string): string => {
  const kept = url.startsWith('blob:') ? decodeURIComponent(url.split('#')[1] ?? '') : '';
  const name = kept || url;
  return name.length > 30 ? `${name.slice(0, 27)}…` : name;
};

const preview = (url: string, index: number) => {
  if (isImageUrl(url))
    return html`<img src=${shownSrc(previewUrl(url))} alt="Media ${index + 1}" />`;
  if (isVideoUrl(url)) {
    return html`<video src=${shownSrc(previewUrl(url))} muted></video>
      <span class="badge">▶</span>`;
  }
  return html`<div class="placeholder">${nameOf(url)}</div>`;
};

/** The photo's description, kept for its `imeta` tag (`alt`) */
const altInput = (url: string, { messages: m, onAlt }: InputGallery) =>
  html`<input
    class="alt-input str-input"
    part="input"
    type="text"
    .value=${mediaFileOf(url).alt ?? ''}
    placeholder=${m.altPlaceholder}
    aria-label=${m.altLabel}
    @change=${(e: Event) => onAlt(url, (e.target as HTMLInputElement).value.trim())}
  />`;

export const renderInputGallery = (gallery: InputGallery) => {
  const { urls, messages: m } = gallery;
  return html`<div class="gallery">
    ${urls.map(
      (url, i) => html`<div class="gallery-item">
        <div class="gallery-card">
          ${preview(url, i)}
          <button
            type="button"
            class="remove-btn"
            part="button"
            title=${m.remove}
            aria-label=${m.remove}
            @click=${() => gallery.onRemove(i)}
          >
            ×
          </button>
        </div>
        ${gallery.alt && isImageUrl(url) ? altInput(url, gallery) : nothing}
      </div>`
    )}
  </div>`;
};
