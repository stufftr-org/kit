/**
 * What the spec field's input offers beside the editor (Q40.2 on #560): a warning per component
 * changed since the manifest was opened, with "Migrate" where a migration is registered
 * (ADR-0024), and "Publish … as its own post type" per post type placed inline (#701).
 */

import type { Envelope } from '@stufftr/manifest/envelope';
import { inlinePostTypes } from '@stufftr/manifest/postTypePart';
import { canMigrateComponent, type OutdatedComponent } from '@stufftr/render/outdatedComponents';
import type { ManifestMessages } from '@stufftr/web/manifest-messages';
import { html, nothing } from 'lit';

/** The warnings' texts: what the post asks about before publishing */
export const outdatedTexts = (
  outdated: readonly OutdatedComponent[],
  m: ManifestMessages
): string[] => outdated.map((o) => m.outdated(o.type, o.recorded, o.current));

/** The warnings, each with "Migrate" where a migration chain is registered */
export function outdatedTemplate(
  outdated: readonly OutdatedComponent[],
  m: ManifestMessages,
  migrate: (outdated: OutdatedComponent) => void
) {
  if (outdated.length === 0) return nothing;
  return html`<div class="actions" role="status">
    ${outdated.map((o) =>
      canMigrateComponent(o)
        ? html`<button
            type="button"
            class="migrate str-button str-text"
            part="button"
            @click=${() => migrate(o)}
          >${m.migrate(o.type, o.recorded, o.current)}</button>`
        : nothing
    )}
  </div>`;
}

/** A button per post type the body places inline */
export function inlineTypesTemplate(
  manifest: Envelope,
  m: ManifestMessages,
  busy: boolean,
  publish: (part: string, name: string) => void
) {
  const parts = inlinePostTypes(manifest);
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
