/**
 * Template parts of <str-date-input>: the time zone picker and the messages under the inputs.
 */

import { html, nothing, type TemplateResult } from 'lit';
import { formatValueIn } from '../dateDisplay';
import { type DateValue, defaultTimeZone, timeZones } from '../dateValue';
import type { ZoneOffer } from '../zoneGuess';
import type { DateMessages } from './dateMessages';

/** A text input searchable through the zones the browser knows (a datalist) */
export const renderTimeZoneInput = (
  tzid: string | undefined,
  invalid: boolean,
  label: string,
  onChange: (tzid: string) => void
): TemplateResult => html`
  <label>
    ${label}
    <input
      class="tz str-input"
      part="input"
      type="text"
      list="str-date-time-zones"
      autocomplete="off"
      aria-invalid=${invalid ? 'true' : 'false'}
      .value=${tzid ?? defaultTimeZone()}
      @focus=${(e: Event) => (e.target as HTMLInputElement).select()}
      @change=${(e: Event) => onChange((e.target as HTMLInputElement).value.trim())}
    />
    <datalist id="str-date-time-zones">
      ${timeZones().map((zone) => html`<option value=${zone}></option>`)}
    </datalist>
  </label>
`;

/**
 * The input's own messages: end before start, unknown time zone. None while the composer
 * shows its error for the field (`composerError`), so a problem isn't shown twice.
 */
export const renderDateProblems = (
  problems: { endTooEarly: boolean; unknownZone?: string },
  composerError: string | undefined,
  m: DateMessages
): TemplateResult[] => {
  if (composerError) return [];
  const texts = [
    problems.endTooEarly ? m.endBeforeStart : undefined,
    problems.unknownZone !== undefined ? m.unknownTimeZone(problems.unknownZone) : undefined,
  ];
  return texts.flatMap((text) =>
    text ? [html`<p class="error str-field-error" role="alert">${text}</p>`] : []
  );
};

/** The place's time zone, offered: a button per reading of the times */
export const renderZoneOffer = (
  { tzid, sameClock, sameMoment }: ZoneOffer,
  m: DateMessages,
  onPick: (value: DateValue) => void
): TemplateResult => {
  const button = (value: DateValue, text: (time: string) => string) =>
    html`<button type="button" class="str-button str-small" part="button" @click=${() => onPick(value)}>${text(formatValueIn(value))}</button>`;
  return html`<div class="zone-offer str-message str-info" part="message" role="status">
    <span>${m.placeZone(tzid)}</span>
    ${button(sameClock, m.placeClock)}
    ${sameMoment ? button(sameMoment, m.placeMoment) : nothing}
  </div>`;
};
