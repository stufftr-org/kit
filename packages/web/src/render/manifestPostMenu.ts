/**
 * The post menu (`<str-post-menu>`) of the manifest a `<str-dashboard menu>` shows (#944): a
 * manifest is a post. Here is only what the page adds: the manifest's event, and Edit, which opens
 * the event's editor in a dialog (`bindManifestEvent`: somebody else's is written as the user's
 * extension of it). A draft saved there tells the app its address (`str-manifest-draft`).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { manifestOfEvent } from '@stufftr/manifest/envelopeNostr';
import { authorOf, canonicalAddress, fetchManifestAt } from '@stufftr/manifest/lookup';
import { withHints } from '@stufftr/manifest/naddrHints';
import { isManifestDraft, manifestDrafts } from '@stufftr/posts/browser';
import { loadPostAt, newestVersion } from '@stufftr/render/postAt';
import type { SignedEvent } from '@stufftr/signer';
import '@stufftr/ui/web/dialog';
import type { StrDialog } from '@stufftr/ui/web/dialog';
import { html, nothing, type TemplateResult } from 'lit';
import '../postMenu';
import { DEFAULT_POST_MENU_MESSAGES } from '../postMenuMessages';
import { manifestEvent } from '../postPreview';
import type { StrDashboard } from './dashboardElement';
import './postElement';

/**
 * The event of the page's manifest, as it was written (not merged with what it extends): the one it
 * would be, without a signature, then the published one unless it is the user's draft
 */
export async function* manifestEvents(page: StrDashboard): AsyncGenerator<SignedEvent> {
  const { manifest: given, src, relays } = page;
  const manifest = (given ?? (await fetchManifestAt(src, relays))) as Envelope | undefined;
  if (!manifest) return;
  const pubkey = given === undefined ? (authorOf(src) ?? '') : '';
  yield manifestEvent(manifest, { id: '', pubkey, created_at: Math.floor(Date.now() / 1000) });
  if (given !== undefined || isManifestDraft(src)) return;
  const versions = await loadPostAt(canonicalAddress(src), withHints(src, relays));
  const published = newestVersion(versions.filter((event) => manifestOfEvent(event)));
  if (published) yield published;
}

function edit(page: StrDashboard, event: SignedEvent): void {
  const dialog = page.shadowRoot?.querySelector<StrDialog>('.manifest-editor');
  if (!dialog) return;
  const post = document.createElement('str-post');
  post.setAttribute('drafts', '');
  const src = canonicalAddress(page.src);
  post.draftId = manifestDrafts().find((draft) => draft.address === src)?.draftId;
  post.event = event;
  dialog.replaceChildren(post);
  dialog.showModal();
}

export function manifestPostMenu(page: StrDashboard): TemplateResult | typeof nothing {
  const event = page._event;
  if (!event) return nothing;
  const m = { ...DEFAULT_POST_MENU_MESSAGES, ...page.menuMessages };
  return html`<div class="manifest-menu">
    <str-post-menu
      exportparts="button, menu, dialog, header"
      .event=${event}
      .messages=${m}
      .edit=${() => edit(page, event)}
      @str-post-deleted=${() => {
        page._deleted = true;
      }}
    ></str-post-menu>
    <str-dialog
      class="manifest-editor"
      heading=${m.edit}
      .messages=${{ close: m.close }}
      exportparts="dialog, header, button"
      @str-manifest-draft=${(e: Event) => (e.currentTarget as StrDialog).close()}
    ></str-dialog>
  </div>`;
}
