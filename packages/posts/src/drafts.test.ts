import { createOutbox, memoryStorage } from '@stufftr/local';
import { describe, expect, it } from 'vitest';
import { draftForComposer, draftTitle, saveDraftItem } from './drafts';

describe('draftTitle', () => {
  it("is the form's first text", () => {
    expect(draftTitle({ rating: 4, review: '  Great\nbeer ', note: 'x' })).toBe('Great beer');
    expect(draftTitle({ rating: 4 })).toBe('');
    expect(draftTitle({ text: 'a'.repeat(80) }, 10)).toBe(`${'a'.repeat(9)}…`);
  });
});

describe('a draft and where it goes (#785)', () => {
  it('reopens with the private space it was saved with, or everyone when chosen', async () => {
    const box = createOutbox(memoryStorage());
    const base = { pubkey: 'pk', manifest: 'note-v1', formData: { text: 'hi' } };
    const inSpace = await saveDraftItem(box, { ...base, space: 'punks' });
    expect((await draftForComposer(box, inSpace)).space).toBe('punks');
    const everyone = await saveDraftItem(box, { ...base, space: '' });
    expect((await draftForComposer(box, everyone)).space).toBe('');
    const plain = await saveDraftItem(box, base);
    expect('space' in (await draftForComposer(box, plain))).toBe(false);
  });
});

describe('a draft an AI filled in parts of (#509)', () => {
  it('keeps that until it is published', async () => {
    const box = createOutbox(memoryStorage());
    const base = { pubkey: 'pk', manifest: 'note-v1', formData: { text: 'hi' } };
    const saved = await saveDraftItem(box, { ...base, aiDraft: true });
    expect((await draftForComposer(box, saved)).aiDraft).toBe(true);
    expect('aiDraft' in (await draftForComposer(box, await saveDraftItem(box, base)))).toBe(false);
  });
});
