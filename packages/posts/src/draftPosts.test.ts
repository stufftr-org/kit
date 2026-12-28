import { draftItem } from '@stufftr/local';
import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { draftPostOf, draftsMatching } from './draftPosts';

const ME = 'a'.repeat(64);
const note = {
  id: 'gig-note',
  version: '1.0.0',
  metadata: { name: 'Gig note', description: 'A note about a gig' },
  fields: [
    {
      id: 'text',
      type: 'string',
      required: true,
      uiPlugin: 'textarea',
      label: 'Text',
      mapTo: [{ kind: 1, target: 'content' }],
    },
  ],
} as unknown as NostrPostManifest;

const draft = (formData: Record<string, unknown>, more: object = {}) =>
  draftItem({ pubkey: ME, draft: { manifest: 'gig-note', formData, ...more }, title: '' });

describe('a draft as the post it will be (#980)', () => {
  it('is among the posts asked for, unsigned, and known by its own id', () => {
    const item = draft({ text: 'Punk night' });
    const post = draftPostOf(item, note);
    expect(post.problems).toEqual([]);
    expect(post.event).toMatchObject({ content: 'Punk night', kind: 1, pubkey: ME, sig: '' });
    expect(post.event?.id).toBe(`draft-${item.id}`);
    expect(draftsMatching([post], { kinds: [1] })).toEqual([post]);
    expect(draftsMatching([post], [{ kinds: [31923] }, { authors: ['b'.repeat(64)] }])).toEqual([]);
    // What a search finds is the relays' to say
    expect(draftsMatching([post], { kinds: [1], search: 'punk' })).toEqual([]);
  });

  it('says what is missing while it can’t be published, and still belongs to its list', () => {
    const post = draftPostOf(draft({}), note);
    expect(post.event).toBeUndefined();
    expect(post.problems.join()).toMatch(/Text|required/i);
    expect(draftsMatching([post], { kinds: [1], '#t': ['prague'] })).toEqual([post]);
    expect(draftsMatching([post], { kinds: [31923] })).toEqual([]);
  });

  it('draws its files from the device, at addresses no server has', () => {
    const file = `pending:${'c'.repeat(12)}.png`;
    const { event } = draftPostOf(draft({ text: `Poster ${file}` }), note);
    expect(event?.content).toBe(`Poster https://draft.invalid/${'c'.repeat(12)}.png`);
  });

  it('answers what its form answered', () => {
    const publish = { replyTo: { replyToEventId: 'e'.repeat(64), rootEventId: 'e'.repeat(64) } };
    const { event } = draftPostOf(draft({ text: 'Me too' }, { publish }), note);
    expect(event?.tags.filter(([name]) => name === 'e').map(([, id]) => id)).toContain(
      'e'.repeat(64)
    );
  });
});
