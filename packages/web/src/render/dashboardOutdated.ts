/**
 * The warning of <str-dashboard-composer> about components that changed since the manifest was
 * written (ADR-0024, Q32 on #698): one message per type, with a button that applies its registered
 * migration to the text when there is one (`canMigrateComponent`); and the text the confirmation
 * before publishing shows.
 */

import type { OutdatedComponent } from '@stufftr/render/outdatedComponents';
import { canMigrateComponent } from '@stufftr/render/outdatedComponents';
import { html, nothing } from 'lit';
import type { DashboardComposerMessages } from './dashboardComposerMessages';

/** What the confirmation before publishing says: each type's warning */
export const outdatedText = (
  outdated: readonly OutdatedComponent[],
  m: DashboardComposerMessages
): string => outdated.map((o) => m.outdated(o.type, o.recorded, o.current)).join(' ');

/** The warnings, each with "Migrate" where a migration chain is registered */
export function outdatedTemplate(
  outdated: readonly OutdatedComponent[],
  m: DashboardComposerMessages,
  migrate: (outdated: OutdatedComponent) => void
) {
  if (outdated.length === 0) return nothing;
  return html`<div class="outdated" role="status">
    ${outdated.map(
      (o) => html`<div class="str-message str-warning" part="error">
        <span>${m.outdated(o.type, o.recorded, o.current)}</span>
        ${
          canMigrateComponent(o)
            ? html`<button
                type="button"
                class="migrate str-button str-text"
                part="button"
                @click=${() => migrate(o)}
              >${m.migrate(o.type, o.recorded, o.current)}</button>`
            : nothing
        }
      </div>`
    )}
  </div>`;
}
