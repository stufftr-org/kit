/**
 * The "⋯" of an open manifest (`<str-dashboard menu>`, #944): its JSON to copy, and its editor in a
 * dialog. A draft saved there tells the app its address (`str-manifest-draft`). Somebody else's is
 * edited as the user's extension of it, as its event is (`bindManifestEvent`).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { canonicalAddress, fetchManifestAt } from '@stufftr/manifest/lookup';
import { parseManifestATag } from '@stufftr/manifest/nip78';
import { manifestDrafts } from '@stufftr/posts/browser';
import { knownPublicKey } from '@stufftr/signer';
import { copyText } from '@stufftr/ui/web/copy';
import '@stufftr/ui/web/dialog';
import type { StrDialog } from '@stufftr/ui/web/dialog';
import '@stufftr/ui/web/menu-button';
import { html, type TemplateResult } from 'lit';
import type { StrDashboard } from './dashboardElement';
import { editManifest } from './manifestEditor';
import './postElement';

/** The manifest as it was written, not merged with what it extends */
const written = (page: StrDashboard): unknown =>
  page.manifest ?? fetchManifestAt(page.src, page.relays);

async function copyJson(page: StrDashboard, button: HTMLElement): Promise<void> {
  const copied = await copyText(JSON.stringify(await written(page), null, 2));
  button.textContent = copied ? page._m.copied : page._m.copyFailed;
}

async function edit(page: StrDashboard): Promise<void> {
  const dialog = page.shadowRoot?.querySelector<StrDialog>('.manifest-editor');
  if (!dialog) return;
  const manifest = (await written(page)) as Envelope;
  const post = document.createElement('str-post');
  post.setAttribute('drafts', '');
  const src = canonicalAddress(page.src);
  post.draftId = manifestDrafts().find((draft) => draft.address === src)?.draftId;
  dialog.replaceChildren(post);
  dialog.showModal();
  const author = parseManifestATag(src)?.pubkey;
  if (!author || author === knownPublicKey()) return editManifest(post, manifest);
  const { manifestExtension } = await import('@stufftr/render/publishManifest');
  const extending = manifest.metadata?.name ?? manifest.id;
  return editManifest(post, manifestExtension(manifest, author), { extending });
}

export const manifestMenu = (page: StrDashboard): TemplateResult =>
  html`<div class="manifest-menu">
    <str-menu-button
      exportparts="button, menu"
      @str-open=${(e: Event) => {
        const copy = (e.currentTarget as HTMLElement).querySelector('.copy');
        if (copy) copy.textContent = page._m.copyJson;
      }}
    >
      <button
        type="button"
        class="copy str-menu-item"
        @click=${(e: Event) => {
          // Stays open to say "Copied"
          e.preventDefault();
          void copyJson(page, e.currentTarget as HTMLElement);
        }}
      >
        ${page._m.copyJson}
      </button>
      <button type="button" class="str-menu-item" @click=${() => void edit(page)}>
        ${page._m.edit}
      </button>
    </str-menu-button>
    <str-dialog
      class="manifest-editor"
      heading=${page._m.edit}
      exportparts="dialog, header, button"
      @str-manifest-draft=${(e: Event) => (e.currentTarget as StrDialog).close()}
    ></str-dialog>
  </div>`;
