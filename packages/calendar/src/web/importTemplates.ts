/** <str-calendar-import>'s parts around the list: links, filters, a row's status, the actions */

import { icon } from '@stufftr/ui/web';
import { html, nothing, type TemplateResult } from 'lit';
import {
  type ImportChoice,
  type ImportEntry,
  type ImportGroup,
  importStep,
} from '../importEntries';
import type { ImportAction, ImportLink } from '../importKept';
import { type ImportedEvent, type ImportReport, importTags } from '../importPublish';
import type { CalendarImportMessages, StepCounts } from './importMessages';

const removeButton = (label: string, onClick: () => void) => html`<button
  type="button"
  class="str-icon-button str-small"
  part="button"
  aria-label=${label}
  title=${label}
  @click=${onClick}
>
  ${icon('close')}
</button>`;

/** Saved links: the browser downloads the file, as other sites' calendars can't be read here */
export function renderLinks(
  links: readonly ImportLink[],
  m: CalendarImportMessages,
  { onAdd, onRemove }: { onAdd: () => void; onRemove: (id: string) => void }
) {
  return html`<div class="str-toolbar" role="group" aria-label=${m.links}>
      ${links.map(
        ({ id, name, url }) => html`<span class="saved">
          <a
            class="str-button str-small"
            part="button"
            href=${url}
            target="_blank"
            rel="noreferrer noopener"
            >${name}</a
          >
          ${removeButton(m.removeLink(name), () => onRemove(id))}
        </span>`
      )}
      <button type="button" class="str-button str-text str-small" part="button" @click=${onAdd}>
        ${m.addLink}
      </button>
    </div>
    ${links.length > 0 ? html`<p class="str-hint">${m.linksHint}</p>` : nothing}`;
}

/** What the page adds to every event, said before anything is published */
export function renderTags(tags: unknown, m: CalendarImportMessages) {
  const said = importTags(tags).map(([name, value]) =>
    name === 't' ? `#${value}` : `${name}: ${value}`
  );
  return said.length > 0 ? html`<p>${m.tags(said)}</p>` : nothing;
}

const GROUPS: readonly ImportGroup[] = [
  'new',
  'changed',
  'elsewhere',
  'published',
  'missing',
  'past',
  'skipped',
];

/** Which entries are listed, with how many of each there are */
export function renderFilters(
  groups: readonly ImportGroup[],
  hidden: readonly ImportGroup[],
  m: CalendarImportMessages,
  onHide: (hidden: ImportGroup[]) => void
) {
  return html`<div class="str-toolbar" role="group" aria-label=${m.filters}>
    ${GROUPS.map((group) => {
      const count = groups.filter((other) => other === group).length;
      if (count === 0) return nothing;
      const isShown = !hidden.includes(group);
      return html`<button
        type="button"
        class="str-chip ${isShown ? 'str-selected' : ''}"
        part="chip"
        aria-pressed=${isShown ? 'true' : 'false'}
        @click=${() =>
          onHide(isShown ? [...hidden, group] : hidden.filter((other) => other !== group))}
      >
        ${m.groups[group]} <span class="count">${count}</span>
      </button>`;
    })}
  </div>`;
}

const badge = (text: string, look: string, title = '') =>
  html`<span class="str-badge ${look}" part="badge" title=${title || nothing}>${text}</span>`;

const LOOKS: Partial<Record<ImportGroup, string>> = {
  new: 'str-primary',
  changed: 'str-warning',
  elsewhere: 'str-info',
  missing: 'str-warning',
};

/** What an entry is, or what was just done with it */
export function renderRowBadge(
  entry: ImportEntry | undefined,
  result: ImportedEvent | Error | undefined,
  m: CalendarImportMessages
): TemplateResult | typeof nothing {
  if (result instanceof Error) return badge(m.failed(result.message), 'str-error');
  if (result) {
    const isSuggested = result.step === 'update' && entry?.isOwn === false;
    return badge(isSuggested ? m.suggested : m.done[result.step], 'str-success');
  }
  if (!entry) return nothing;
  const changed = entry.differences.map(({ label }) => label).join(', ');
  return badge(m.groups[entry.status], LOOKS[entry.status] ?? '', changed);
}

export function stepCounts(
  entries: readonly ImportEntry[],
  choices: Readonly<Record<string, ImportChoice>>
): StepCounts {
  const steps = entries.map((entry) => importStep(entry, choices[entry.draft.uid]));
  const count = (step: string) => steps.filter((other) => other === step).length;
  return { publish: count('publish'), update: count('update'), add: count('add') };
}

interface ActionsOptions {
  /** How many are ticked, and what is done with them */
  count: number;
  steps: StepCounts;
  canSelect: boolean;
  actions: readonly ImportAction[];
  report?: ImportReport | undefined;
  messages: CalendarImportMessages;
  onSelect: (all: boolean) => void;
  onPublish: () => void;
  onAction: (action: ImportAction) => void;
  onAddTo: () => void;
  onRemove: (id: string) => void;
  onSkip: () => void;
}

const actionButton = (label: string, onClick: () => void, disabled = false, filled = false) =>
  html`<button
    type="button"
    class="str-button str-small ${filled ? 'str-filled' : ''}"
    part=${filled ? 'button primary' : 'button'}
    ?disabled=${disabled}
    @click=${onClick}
  >
    ${label}
  </button>`;

function renderReport(report: ImportReport, m: CalendarImportMessages) {
  const failed = report.failed.filter(({ uid }) => uid).length;
  const calendars = report.failed.find(({ uid }) => !uid);
  return html`<span role="status">${m.summary(report.done.length, failed)}</span>
    ${
      calendars
        ? html`<p class="str-message str-error" role="alert">${m.calendarsFailed(calendars.error.message)}</p>`
        : nothing
    }`;
}

/** What is done with the entries ticked: published, or by a kept action */
export function renderActions(options: ActionsOptions) {
  const { count, steps, actions, messages: m, onSelect } = options;
  const toPublish = steps.publish + steps.update;
  const none = count === 0;
  return html`<div class="actions" part="actions">
    ${options.report ? renderReport(options.report, m) : nothing}
    <span>${none ? m.noneTicked : m.ticked(count, steps)}</span>
    <div class="str-toolbar">
      ${
        none
          ? actionButton(m.selectAll, () => onSelect(true), !options.canSelect)
          : actionButton(m.selectNone, () => onSelect(false))
      }
      ${toPublish > 0 ? actionButton(m.publish(toPublish), options.onPublish, false, true) : nothing}
      ${actions.map(
        (action) => html`<span class="saved">
          ${actionButton(action.name, () => options.onAction(action), none, true)}
          ${removeButton(m.removeAction(action.name), () => options.onRemove(action.id))}
        </span>`
      )}
      ${actionButton(toPublish > 0 || none ? m.publishTo : m.addTo, options.onAddTo, none)}
      ${none ? nothing : actionButton(m.skip, options.onSkip)}
    </div>
  </div>`;
}

/** While they are published */
export const renderProgress = (
  { done, count }: { done: number; count: number },
  m: CalendarImportMessages,
  onStop: () => void
) => html`<div class="actions" part="actions">
  <span role="status">${m.progress(done, count)}</span>
  <div class="str-toolbar">${actionButton(m.stop, onStop)}</div>
</div>`;
