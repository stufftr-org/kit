/**
 * <str-dashboard-composer>'s offer to publish a post type placed inline as its own manifest
 * (#701, Q36): the `StrPost` element's subtree becomes a manifest, and the page names it instead
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { buildManifestATag } from '@stufftr/manifest/nip78';
import { inlinePostTypes, partAsManifest, withPartPublished } from '@stufftr/render/postTypePart';
import { manifestEvent, manifestToPublish } from '@stufftr/render/publishManifest';
import { html, nothing } from 'lit';
import type { DashboardComposerMessages } from './dashboardComposerMessages';

/** The inline post type built to publish, and the page once it names it */
export function inlineTypeToPublish(
  manifest: Envelope,
  part: string,
  pubkey: string
): { event: ReturnType<typeof manifestEvent>; manifest: Envelope; page: Envelope } | undefined {
  const own = partAsManifest(manifest, part);
  if (!own.success) return undefined;
  return {
    // As every manifest is published (#560): its components' versions recorded
    event: manifestEvent(own.data, pubkey),
    manifest: manifestToPublish(own.data),
    page: withPartPublished(manifest, part, buildManifestATag(pubkey, own.data.id)),
  };
}

/** A button per post type the page places inline */
export function inlineTypesTemplate(
  manifest: Envelope | undefined,
  m: DashboardComposerMessages,
  busy: boolean,
  publish: (part: string, name: string) => void
) {
  const parts = manifest ? inlinePostTypes(manifest) : [];
  if (parts.length === 0) return nothing;
  return html`<div class="actions" part="inline-types">
    ${parts.map(
      ({ id, title }) => html`<button
        type="button"
        class="str-button str-outlined"
        part="button"
        ?disabled=${busy}
        @click=${() => publish(id, title ?? id)}
      >${m.publishPart(title ?? id)}</button>`
    )}
  </div>`;
}
