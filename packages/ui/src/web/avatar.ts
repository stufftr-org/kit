/** A round picture of a person, group or thing; without one, its name's first letter */

import { html, type TemplateResult } from 'lit';

export const avatar = (name: string, picture?: string): TemplateResult =>
  picture
    ? html`<img
        class="str-avatar"
        part="avatar"
        src=${picture}
        alt=""
        loading="lazy"
        referrerpolicy="no-referrer"
      />`
    : html`<span class="str-avatar" part="avatar" aria-hidden="true"
        >${[...name.replace(/^npub1/, '')][0]?.toUpperCase() ?? ''}</span
      >`;
