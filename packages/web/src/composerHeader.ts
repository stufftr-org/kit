import type { NostrPostManifest } from '@stufftr/manifest/types';
import { html, nothing } from 'lit';
import { renderComposerMenu } from './composerOutbox';

/** The post type's name and description, with the composer's "⋯" menu in the corner */
export const renderComposerHeader = (
  metadata: NostrPostManifest['metadata'],
  composer: Parameters<typeof renderComposerMenu>[0]
) => {
  const { name, description } = metadata ?? {};
  if (!name && !description && composer.hideMenu) return '';
  return html`
    <div class="composer-header" part="header">
      <div>
        ${name ? html`<h2 class="str-title" part="title">${name}</h2>` : nothing}
        ${description ? html`<p class="str-hint">${description}</p>` : nothing}
      </div>
      ${renderComposerMenu(composer)}
    </div>
  `;
};
