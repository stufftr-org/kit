import { checkResult } from '@stufftr/plugins/checks';
import { describe, expect, it } from 'vitest';
import { emptyBody, isBody, specCheck, specEnvelope, specPlugin } from './core';

const field = { id: 'body', type: 'object[]' as const, uiPlugin: 'spec', mapTo: [] };

describe('the spec field (#560)', () => {
  it('makes the manifest from the body and the post values, without its own key', () => {
    const body = emptyBody();
    const manifest = specEnvelope(body, { id: 'gigs', version: '2.0.0', body: 'old' });
    expect(manifest).toMatchObject({ id: 'gigs', version: '2.0.0', body });
    expect(specEnvelope(body).id).toBe('spec');
    expect(specEnvelope(body, { id: null, version: '' })).toMatchObject({
      id: 'spec',
      version: '1.0.0',
    });
  });

  it("reads the manifest form's JSON text for a key, and leaves other text", () => {
    const body = emptyBody();
    const manifest = specEnvelope(body, {
      id: 'kid',
      version: '1.0.0',
      extends: '"kind1-standard-post"',
      components: '{"StrStars":"0.2"}',
      metadata: { name: '[beta] page' },
    });
    expect(manifest.extends).toBe('kind1-standard-post');
    expect(manifest.components).toEqual({ StrStars: '0.2' });
    expect(manifest.id).toBe('kid');
  });

  it('takes only a list of formats with specs', () => {
    expect(isBody(emptyBody())).toBe(true);
    expect(isBody([{ format: 'json-render@0.24' }])).toBe(false);
    expect(checkResult(specPlugin, {}, field).success).toBe(false);
  });

  it('checks it: fatal issues are errors, the others warnings', async () => {
    const check = specCheck((issue) => `${issue.severity} ${issue.code}`);
    const ok = await check(emptyBody(), field, { values: {} });
    expect(ok.errors).toEqual([]);
    // A spec that doesn't hold together is shown, not blocking
    const unknownRoot = [{ format: 'json-render@0.24', spec: { root: 'nowhere', elements: {} } }];
    const shaky = await check(unknownRoot, field, { values: {} });
    expect(shaky).toMatchObject({
      errors: [],
      warnings: ['presentation structure', 'presentation structure'],
    });
    // No body in a format that can be drawn: nothing to publish
    const bad = await check([{ format: 'other@1', spec: {} }], field, { values: {} });
    expect(bad.errors.length).toBeGreaterThan(0);
    expect(bad.errors.every((text) => text.startsWith('fatal'))).toBe(true);
  });
});
