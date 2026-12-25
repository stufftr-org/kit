/**
 * Template parts of the people components: a person's avatar and name.
 */

import { pictureUrl } from '@stufftr/core/helpers/url';
import type { NostrProfile } from '@stufftr/signer';
import { html, nothing, type TemplateResult } from 'lit';
import { profileName } from '../search';

export const renderAvatar = (profile: NostrProfile | undefined): TemplateResult =>
  pictureUrl(profile?.picture)
    ? html`<img class="avatar str-avatar" part="avatar" src=${pictureUrl(profile?.picture)} alt="" loading="lazy" />`
    : html`<span class="avatar str-avatar" part="avatar" aria-hidden="true"></span>`;

export const renderPersonName = (
  pubkey: string,
  profile: NostrProfile | undefined,
  role?: string
): TemplateResult => html`
  ${renderAvatar(profile)}
  <span class="name">${profileName(pubkey, profile)}</span>
  ${role ? html`<span class="role">${role}</span>` : nothing}
`;
