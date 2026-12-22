import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it } from 'vitest';
import { MANIFEST_BODY, manifestForm, manifestOf } from './manifestForm';
import { PROPS_FORM_ROOT } from './propsForm';

const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gigs',
  version: '1.2.0',
  metadata: { name: 'Gigs', description: 'Upcoming gigs', tags: ['music'] },
  extends: '30078:abc:stufftr:base',
  components: { StrFeed: 2 },
  body: [
    {
      format: 'json-render@0.24',
      spec: { root: 'feed', elements: { feed: { type: 'StrFeed', props: {}, children: [] } } },
    },
  ],
} as unknown as Envelope;

describe('the manifest of manifests (#560)', () => {
  it("makes the envelope's keys its fields, and the body a spec field", () => {
    const form = manifestForm();
    const fields = Object.fromEntries(
      form.nodes.map((node) => [node.name, form.spec.elements[node.id]?.type])
    );
    expect(fields).toMatchObject({ id: 'StrText', version: 'StrText', metadata: 'StrGroup' });
    // A key with no field of its own (`extends`: a text or a list) is JSON, not left out
    expect(form.json).toEqual([]);
    expect(form.nodes.find((node) => node.name === 'extends')?.kind).toBe('json');
    expect(form.spec.elements[PROPS_FORM_ROOT]?.children?.slice(-1)[0]).toBe(MANIFEST_BODY);
    expect(form.post.fields.find((field) => field.id === MANIFEST_BODY)?.uiPlugin).toBe('spec');
    const id = form.nodes.find((node) => node.name === 'id')?.id ?? '';
    expect(form.post.fields.find((field) => field.id === id)?.metadata).toMatchObject({
      label: 'Id',
      hint: 'id',
    });
  });

  it('gives back the manifest it was opened with', () => {
    const form = manifestForm(page);
    expect(manifestOf(form, form.values)).toEqual({ success: true, data: page });
  });
});
