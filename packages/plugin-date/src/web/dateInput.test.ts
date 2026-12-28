// @vitest-environment happy-dom
import type { PostField } from '@stufftr/manifest/types';
import { afterEach, expect, it } from 'vitest';
import type { DateValue } from '../dateValue';
import './dateInput';

afterEach(() => document.body.replaceChildren());

it("offers the venue's time zone and changes the times only when picked (#746)", async () => {
  const input = document.createElement('str-date-input');
  input.field = {
    id: 'when',
    mapTo: [{ kind: 1, target: 'content' }],
    input: { precision: 'time', zoneFrom: 'location' },
  } as never as PostField;
  input.value = { start: '2027-05-01T18:00', tzid: 'UTC' };
  const values: DateValue[] = [];
  input.addEventListener('str-value-changed', (e) => values.push((e as CustomEvent).detail.value));
  document.body.append(input);
  await input.updateComplete;
  const offer = () => input.shadowRoot?.querySelector('.zone-offer');
  expect(offer()).toBeNull();

  input.formData = { location: { countryCode: 'CZ', geohash: 'u2fkbn' } };
  await input.updateComplete;
  expect(offer()?.textContent).toContain('Europe/Prague');
  expect(values).toEqual([]);
  [...(offer()?.querySelectorAll('button') ?? [])][1]?.click();
  expect(values).toEqual([{ start: '2027-05-01T20:00', tzid: 'Europe/Prague' }]);
});
