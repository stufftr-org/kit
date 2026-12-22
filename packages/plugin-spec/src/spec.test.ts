import { checkResult } from '@stufftr/plugins/checks';
import { manifestForm, manifestOf } from '@stufftr/render/manifestForm';
import { describe, expect, it } from 'vitest';
import { emptyBody, fieldManifest, isBody, specCheck, specPlugin } from './core';

const field = { id: 'body', type: 'object[]' as const, uiPlugin: 'spec', mapTo: [] };

describe('the spec field (#560)', () => {
  it('makes the manifest as publishing does: the form keys, no placeholders in the form', () => {
    const body = emptyBody();
    const form = manifestForm({ id: 'gigs', version: '2.0.0' });
    const field = { input: { form: form.nodes } };
    const { manifest } = fieldManifest(body, form.values, field);
    expect(manifest).toMatchObject({ id: 'gigs', version: '2.0.0', body });
    expect(manifestOf(form, form.values, body)).toEqual({ success: true, data: manifest });
    // An id left empty stays missing (the check names it); $schema is the format's
    const idKey = form.nodes.find((node) => node.name === 'id')?.id ?? '';
    const empty = fieldManifest(
      body,
      { ...form.values, [idKey]: '', $schema: 'x' },
      field
    ).manifest;
    expect(empty.id).toBeUndefined();
    expect(empty.$schema).toBe('stufftr:manifest@0.1.0');
    // A body alone: a placeholder id and version
    expect(fieldManifest(body).manifest).toMatchObject({ id: 'spec', version: '1.0.0' });
  });

  it("reads the form's JSON keys as JSON, other text as it is, and names JSON that doesn't parse", () => {
    const body = emptyBody();
    const form = manifestForm({
      id: 'kid',
      version: '1.0.0',
      extends: 'kind1-standard-post',
      metadata: { name: '[beta] page' },
    });
    const field = { input: { form: form.nodes } };
    const { manifest } = fieldManifest(body, form.values, field);
    expect(manifest.extends).toBe('kind1-standard-post');
    expect(manifest.metadata?.name).toBe('[beta] page');
    const extendsKey = form.nodes.find((node) => node.name === 'extends')?.id ?? '';
    const broken = fieldManifest(body, { ...form.values, [extendsKey]: '"kind1' }, field);
    expect(broken.problems.map((p) => p.name)).toEqual(['extends']);
    expect(broken.manifest.extends).toBeUndefined();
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
