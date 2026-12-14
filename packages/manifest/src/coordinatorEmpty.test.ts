/**
 * Empty values in the form data (#668): what a cleared input sends isn't checked against the
 * field's schema, and a required field with one is missing
 */
import { describe, expect, it } from 'vitest';
import { coordinateEvents, validateFormData } from './coordinator';
import type { NostrPostManifest } from './types';

const manifest = (required = false): NostrPostManifest => ({
  id: 'review',
  version: '1',
  fields: [
    { id: 'text', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'venue',
      type: 'geo[]',
      uiPlugin: 'venue',
      required,
      input: { value: { schema: { maxItems: 1 } } },
      mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
    },
  ],
});

describe('empty values', () => {
  it.each([undefined, null, '', []])('an optional list field may be empty: %j', (venue) => {
    const result = coordinateEvents(manifest(), { text: 'hi', venue }, { pubkey: 'pk' });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.events[0]?.tags.some((t) => t[0] === 'g')).toBe(false);
  });

  it.each([undefined, null, ''])('a required field that is empty is missing: %j', (venue) => {
    const result = validateFormData(manifest(true), { text: 'hi', venue });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error[0]?.code).toBe('MISSING_REQUIRED_FIELD');
  });

  it("checks a value that isn't empty", () => {
    const result = validateFormData(manifest(), { text: 'hi', venue: 'beer knir' });
    expect(result.success).toBe(false);
  });
});
