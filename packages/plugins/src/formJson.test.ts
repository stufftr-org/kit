import type { NostrPostManifest } from '@stufftr/manifest/types';
import { afterAll, describe, expect, it } from 'vitest';
import { type ResolveAction, registerAction } from './actions';
import { formJsonSchema, parseFormJson } from './formJson';
import type { FieldPlugin } from './types';

const manifest: NostrPostManifest = {
  id: 'test-v1',
  version: '1.0.0',
  fields: [
    { id: 'title', type: 'string', uiPlugin: 'text', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'when',
      type: 'date',
      uiPlugin: 'date',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'd' }],
    },
    {
      id: 'where',
      type: 'geo',
      uiPlugin: 'geo',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
    },
    { id: 'who', type: 'ref', uiPlugin: 'who', mapTo: [{ kind: 1, target: 'tag', tagName: 'a' }] },
  ],
};

const plugins: Record<string, FieldPlugin> = {
  date: { id: 'date', type: 'date', jsonSchema: () => ({ type: 'string' }) },
  geo: { id: 'geo', type: 'geo' },
  who: {
    id: 'who',
    type: 'ref',
    jsonSchema: () => ({ type: 'array', items: { type: 'string' } }),
  },
};
const getPlugin = (id: string) => plugins[id];

// The `who` field's lookup, a `resolve` field action
const unregister = registerAction<ResolveAction>({
  id: 'who-resolve',
  field: 'who',
  trigger: 'resolve',
  run: async ({ value }) => {
    const names = value as string[];
    return {
      value: names.filter((n) => n === 'Known').map((n) => ({ name: n })),
      suggestions: names
        .filter((n) => n !== 'Known')
        .map((n) => ({ label: n, action: 'create' as const, prefill: { name: n } })),
    };
  },
});
afterAll(unregister);

describe('formJsonSchema', () => {
  it("uses plugins' value schemas and leaves out plugins without one", () => {
    const properties = formJsonSchema(manifest, getPlugin).properties as Record<string, unknown>;
    expect(Object.keys(properties)).toEqual(['title', 'when', 'who']);
  });
});

describe('parseFormJson', () => {
  it("applies fields' resolve actions and collects their suggestions", async () => {
    const result = await parseFormJson(manifest, {
      title: 'Hi',
      when: '2026-10-31',
      where: null,
      who: ['Known', 'Unknown'],
    });
    expect(result).toEqual({
      success: true,
      data: {
        formData: { title: 'Hi', when: '2026-10-31', who: [{ name: 'Known' }] },
        suggestions: {
          who: [{ label: 'Unknown', action: 'create', prefill: { name: 'Unknown' } }],
        },
      },
    });
  });
});
