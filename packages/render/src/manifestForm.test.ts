import type { Envelope } from '@stufftr/manifest/envelope';
import { describe, expect, it } from 'vitest';
import {
  MANIFEST_BODY,
  manifestForm,
  manifestFormEnvelope,
  manifestFormJson,
  manifestOf,
} from './manifestForm';
import { PROPS_FORM_ROOT } from './propsForm';

const page = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'gigs',
  version: '1.2.0',
  metadata: { name: 'Gigs', description: 'Upcoming gigs', tags: ['music'] },
  extends: '30078:abc:stufftr:base',
  components: { StrFeed: '0.2' },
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

  it("hands the relays to the body's field, for the post types it places inline (#701)", () => {
    const props = (relays?: string[]) =>
      manifestForm({}, {}, relays).spec.elements[MANIFEST_BODY]?.props as Record<string, unknown>;
    expect(props(['wss://a.example'])?.relays).toEqual(['wss://a.example']);
    expect(props()).not.toHaveProperty('relays');
  });

  it('gives back the manifest it was opened with', () => {
    const form = manifestForm(page);
    expect(manifestOf(form, form.values)).toEqual({ success: true, data: page });
  });
});

describe("the manifest form's JSON and post type (#560)", () => {
  it('shows the manifest itself as JSON, and turns its JSON back into the values', () => {
    const form = manifestForm(page);
    const codec = manifestFormJson(form);
    expect(codec.toJson(form.values)).toEqual(page);
    const changed = { ...page, version: '1.3.0' };
    const values = codec.fromJson(changed);
    expect(values.success && manifestOf(form, values.data)).toEqual({
      success: true,
      data: changed,
    });
    // No body list (a typo): refused, so the form's body isn't emptied (#705)
    const { body: _, ...typo } = { ...page, bodies: page.body };
    expect(codec.fromJson(typo)).toEqual({ success: false, error: '"body" must be a list' });
  });

  it('draws the form as a post type: its spec as the body', () => {
    const form = manifestForm(page);
    const envelope = manifestFormEnvelope(form);
    expect(envelope.id).toBe('manifest-form');
    expect((envelope.body[0] as { spec: unknown }).spec).toBe(form.spec);
  });
});
