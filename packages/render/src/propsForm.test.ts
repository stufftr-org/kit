import { FIELD_PROPS } from '@stufftr/manifest/fieldProps';
import { describe, expect, it } from 'vitest';
import { propTitle } from './catalog';
import { formProps, PROPS_FORM_ROOT, propsForm } from './propsForm';

const properties = {
  title: { type: 'string', description: 'The heading' },
  limit: { type: 'integer', minimum: 1 },
  compact: { type: 'boolean' },
  layout: { enum: ['list', 'grid'] },
  kinds: { type: 'array', items: { enum: ['note', 'article'] } },
  options: {
    type: 'array',
    items: { type: 'object', properties: { value: { type: 'string' }, label: { type: 'string' } } },
  },
  filter: { type: 'object' },
};

describe('propsForm (#697)', () => {
  it('makes each prop a field of a post type, by its contract', () => {
    const form = propsForm(properties, { title: 'Hi', filter: { kinds: [1] } });
    const types = form.nodes.map((node) => [node.name, form.spec.elements[node.id]?.type]);
    expect(types).toEqual([
      ['title', 'StrText'],
      ['limit', 'StrNumber'],
      ['compact', 'StrCheckbox'],
      ['layout', 'StrSelect'],
      ['kinds', 'StrSelect'],
      ['options', 'StrGroup'],
    ]);
    expect(form.json).toEqual(['filter']);
    // Each field shows its prop key after the label (Q39 on #691)
    expect(form.post.fields.find((f) => f.id === form.nodes[1]?.id)?.metadata?.hint).toBe('limit');
    expect(form.spec.elements[PROPS_FORM_ROOT]?.type).toBe('StrPost');
    const layout = form.nodes.find((node) => node.name === 'layout');
    expect(form.spec.elements[layout?.id ?? '']?.props?.options).toEqual([
      { value: 'list', label: 'list' },
      { value: 'grid', label: 'grid' },
    ]);
    // The loader's field list has the group's columns
    const group = form.post.fields.find((f) => f.uiPlugin === 'group');
    expect(group?.type).toBe('object[]');
    expect(group?.input?.fields?.map((f) => f.metadata?.label)).toEqual(['value', 'label']);
  });

  it('reads the props back from the post state, rows and all', () => {
    const props = {
      title: 'Hi',
      limit: 5,
      options: [{ value: 'a', label: 'A' }, { value: 'b' }],
    };
    const form = propsForm(properties, props);
    const read = formProps(form, form.values);
    expect(read).toEqual({
      success: true,
      data: { ...props, compact: undefined, layout: undefined, kinds: undefined },
    });
    const title = form.nodes[0]?.id ?? '';
    expect(formProps(form, { ...form.values, [title]: '' })).toMatchObject({
      success: true,
      data: { title: undefined },
    });
  });

  it('leaves a bound value to JSON, and edits a list of text one item per line', () => {
    const form = propsForm(
      { label: FIELD_PROPS.label, mapTo: FIELD_PROPS.mapTo },
      {
        label: { $state: '/host/user' },
        mapTo: [{ kind: 1, target: 'tag', tagName: 't', tagExtra: ['x', 'y'] }],
      }
    );
    expect(form.json).toEqual(['label']);
    const mapTo = form.nodes[0];
    expect(mapTo?.columns?.map((c) => [c.name, c.kind])).toEqual([
      ['kind', 'number'],
      ['target', 'select'],
      ['tagName', 'text'],
      ['path', 'text'],
      ['tagExtra', 'lines'],
      ['scale', 'select'],
    ]);
    const row = (form.values[mapTo?.id ?? ''] as Record<string, unknown>[])[0] ?? {};
    const extra = mapTo?.columns?.[4]?.id ?? '';
    expect(row[extra]).toBe('x\ny');
    const edited = { ...form.values, [mapTo?.id ?? '']: [{ ...row, [extra]: ' a \n\nb' }] };
    expect(formProps(form, edited)).toMatchObject({
      success: true,
      data: { mapTo: [{ tagExtra: ['a', 'b'] }] },
    });
  });

  it('holds a value without a field as JSON text in a field, when asked, and says what is broken', () => {
    const form = propsForm(
      { label: FIELD_PROPS.label },
      { label: { $state: '/host/user' } },
      {},
      {
        jsonFields: true,
      }
    );
    const [label] = form.nodes;
    expect(label?.kind).toBe('json');
    expect(form.values[label?.id ?? '']).toBe('{"$state":"/host/user"}');
    expect(formProps(form, { [label?.id ?? '']: '{x' })).toMatchObject({
      success: false,
      error: [{ name: 'label' }],
    });
  });

  it('reads named choices from oneOf of const and title', () => {
    const form = propsForm({
      parts: {
        type: 'array',
        items: { oneOf: [{ const: 'menu', title: 'The ⋯ menu' }, { const: 'format' }] },
      },
    });
    const [parts] = form.nodes;
    expect(parts?.kind).toBe('choices');
    expect(form.spec.elements[parts?.id ?? '']?.props?.options).toEqual([
      { value: 'menu', label: 'The ⋯ menu' },
      { value: 'format', label: 'format' },
    ]);
  });
});

describe('a yes/no prop that is on by default (#705)', () => {
  it('is written false when unticked, so it stays off', () => {
    const form = propsForm({
      hideEmpty: { type: 'boolean', default: true },
      thread: { type: 'boolean' },
    });
    const [hideEmpty, thread] = form.nodes;
    expect(formProps(form, { [hideEmpty?.id ?? '']: false, [thread?.id ?? '']: false })).toEqual({
      success: true,
      data: { hideEmpty: false },
    });
    expect(formProps(form, { [hideEmpty?.id ?? '']: true })).toEqual({
      success: true,
      data: { hideEmpty: true },
    });
  });
});

describe('prop labels (UI finding 5 on #691)', () => {
  it('writes a key as English, with a few of its own', () => {
    expect(propTitle('hideEmpty')).toBe('Hide empty');
    expect(propTitle('postType')).toBe('Post type');
    expect(propTitle('src')).toBe('Address');
  });

  it("labels fields with the editor's label, else the title, else the key", () => {
    const form = propsForm(
      {
        limit: { type: 'number', title: 'Limit' },
        search: { type: 'string', title: 'Search' },
        raw: { type: 'string' },
      },
      {},
      { search: 'Hledat' }
    );
    const labels = form.nodes.map((node) => form.spec.elements[node.id]?.props?.label);
    expect(labels).toEqual(['Limit', 'Hledat', 'raw']);
  });
});
