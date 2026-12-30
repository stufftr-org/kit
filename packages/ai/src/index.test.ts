import type { NostrPostManifest, PostField } from '@stufftr/manifest/types';
import { registerField } from '@stufftr/plugins/fields';
import type { FieldPlugin } from '@stufftr/plugins/types';
import { describe, expect, it, vi } from 'vitest';
import {
  type AiProvider,
  aiProvider,
  aiProviders,
  excludedFields,
  fieldsToFill,
  fillPrompt,
  fillSchema,
  fillWithAi,
  givenFields,
  givenImage,
  givenValues,
  readFill,
  registerAiProvider,
  suggestedFillLinks,
  unusedAnswers,
} from './index';

const manifest: NostrPostManifest = {
  id: 'gig',
  version: '1',
  metadata: { name: 'Gig' },
  fields: [
    {
      id: 'title',
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'title' }],
    },
    { id: 'notes', type: 'string', uiPlugin: 'textarea', mapTo: [{ kind: 1, target: 'content' }] },
    {
      id: 'secret',
      type: 'string',
      uiPlugin: 'text',
      mapTo: [{ kind: 1, target: 'tag', tagName: 's' }],
    },
  ],
  actions: [
    { id: 'fill', action: 'ai-fill', place: 'composer-menu', input: { exclude: ['secret'] } },
  ],
};

describe('AI fill (#598)', () => {
  it('leaves out the fields the manifest excludes, and those asked', () => {
    expect(excludedFields(manifest)).toEqual(['secret']);
    expect(excludedFields(manifest, ['notes'])).toEqual(['secret', 'notes']);
    const schema = fillSchema(manifest) as { properties?: Record<string, unknown> };
    expect(Object.keys(schema.properties ?? {})).toContain('title');
    expect(Object.keys(schema.properties ?? {})).not.toContain('secret');
  });

  it('sends what the user filled in as facts, and asks only for the rest (#935)', async () => {
    const values = { title: 'The Band', secret: 'cellar', notes: ' '.trim() };
    const prompt = fillPrompt(manifest, '', { values });
    expect(prompt).toContain('- title: "The Band"');
    expect(prompt).toContain('- secret: "cellar"');
    expect(prompt).toContain('Use what you know for certain about what the user filled in');
    expect(fillPrompt(manifest, 'A text', { values })).toContain('Use only what the text says');
    expect(fillPrompt(manifest, '', { values, hasImage: true })).toContain('(see the image)');
    expect(fieldsToFill(manifest, { values }).map((f) => f.id)).toEqual(['notes']);
    const read = await readFill(manifest, '{"title":"Another","notes":"Loud"}', { values });
    expect(read.success && read.data.formData).toEqual({ notes: 'Loud' });
  });

  it('takes a default as not filled in, and the form’s picture as the image', () => {
    const form: NostrPostManifest = {
      ...manifest,
      fields: [
        {
          id: 'format',
          type: 'string',
          uiPlugin: 'text',
          mapTo: [],
          input: { value: { schema: { type: 'string', default: 'album' } } },
        },
        { id: 'poster', type: 'string[]', uiPlugin: 'media', mapTo: [] },
      ],
    };
    const poster = ['https://x.example/a.mp4', 'https://x.example/a.jpg'];
    const given = givenValues(form, { format: 'album', poster });
    expect(given).toEqual({ poster });
    expect(givenFields(form, given)).toEqual([]);
    expect(givenImage(form, given)).toBe(poster[1]);
    expect(givenValues(form, { format: 'EP' })).toEqual({ format: 'EP' });
  });

  it('asks with the form schema and reads the answer as form data', async () => {
    const prompt = fillPrompt(manifest, 'Friday: The Band', { today: '2026-12-14' });
    expect(prompt).toContain('"Gig" form');
    expect(prompt).toContain('2026-12-14');
    const ask = vi.fn(async () => 'Here: {"title":"The Band","notes":null,"secret":"x"}');
    const provider: AiProvider = {
      id: 'fake',
      name: 'Fake',
      keyLabel: 'Key',
      keyUrl: 'https://x',
      ask,
    };
    const filled = await fillWithAi(manifest, { provider, apiKey: 'k', text: 'Friday: The Band' });
    expect(filled.success && filled.data.formData).toEqual({ title: 'The Band' });
    expect(ask).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'k' }));
  });

  it('keeps the providers registered, the first as default', () => {
    const off = registerAiProvider({
      id: 'one',
      name: 'One',
      keyLabel: '',
      keyUrl: '',
      ask: async () => '',
    });
    expect(aiProviders().map((p) => p.id)).toContain('one');
    expect(aiProvider('missing')?.id).toBe(aiProviders()[0]?.id);
    off();
    expect(aiProvider('one')).toBeUndefined();
  });

  it('says what the AI gave that isn’t in the form (#951)', () => {
    const answer = '{"title":"Gig","notes":"JAM, Bangkok","secret":"x"}';
    expect(unusedAnswers(manifest, answer, { title: 'Gig' })).toEqual([
      { label: 'notes', text: 'JAM, Bangkok' },
    ]);
  });

  it('refuses what a field can’t hold, says why, and names what has no field (#670)', async () => {
    const field = (id: string, type: PostField['type']): PostField => ({
      id,
      type,
      uiPlugin: 'text',
      mapTo: [],
    });
    const form: NostrPostManifest = {
      ...manifest,
      fields: [
        ...manifest.fields,
        field('score', 'number'),
        field('again', 'boolean'),
        field('tags', 'string[]'),
      ],
    };
    const answer = '{"title":"Gig","score":"loud","again":true,"tags":"punk","mood":"good"}';
    const read = await readFill(form, answer);
    if (!read.success) throw read.error;
    const { formData, refused } = read.data;
    expect(formData).toEqual({ title: 'Gig', again: true, tags: 'punk' });
    expect(refused).toEqual({ score: 'Must be of type number' });
    expect(unusedAnswers(form, answer, formData, { refused })).toEqual([
      { label: 'score', text: 'loud', reason: 'Must be of type number' },
      { label: 'mood', text: 'good', isUnknown: true },
    ]);
  });

  it('takes a rating only in its range, and leaves a text that is too long to the user', async () => {
    const outside = { errors: ['Between 1 and 5'], warnings: [] };
    const check = (value: unknown) => (Number(value) > 5 ? outside : { errors: [], warnings: [] });
    const off = registerField({ id: 'stars', name: 'Stars', check } as unknown as FieldPlugin);
    const form: NostrPostManifest = {
      ...manifest,
      fields: [
        { id: 'stars', type: 'number', uiPlugin: 'stars', mapTo: [] },
        {
          id: 'short',
          type: 'string',
          uiPlugin: 'text',
          input: { value: { schema: { maxLength: 3 } } },
          mapTo: [],
        },
      ],
    };
    const read = await readFill(form, '{"stars":8,"short":"four"}');
    off();
    if (!read.success) throw read.error;
    expect(read.data.formData).toEqual({ short: 'four' });
    expect(read.data.refused).toEqual({ stars: 'Between 1 and 5' });
  });

  it('names a found link after the object it is in, e.g. a performer', async () => {
    const answer = JSON.stringify({
      title: 'Gig',
      notes: [{ title: 'The Band', media: ['https://band.example/'] }],
    });
    expect(await suggestedFillLinks(manifest, answer, { text: '' })).toMatchObject([
      { name: 'The Band', link: 'https://band.example/' },
    ]);
  });
});
