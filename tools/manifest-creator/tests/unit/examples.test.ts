/**
 * The creator's examples (#697, #698): each loads with its parents, as the editor and the previews
 * read it, and validates against the registered components and fields
 */
import '@stufftr/list/stub';
import '@stufftr/plugin-date/stub';
import '@stufftr/plugin-geo/stub';
import '@stufftr/plugin-group/stub';
import '@stufftr/plugin-hashtag/stub';
import '@stufftr/plugin-identifier/stub';
import '@stufftr/plugin-links/stub';
import '@stufftr/plugin-markdown/stub';
import '@stufftr/plugin-media/stub';
import '@stufftr/plugin-payment/stub';
import '@stufftr/plugin-profile/stub';
import '@stufftr/plugin-qr/stub';
import '@stufftr/plugin-reference/stub';
import '@stufftr/plugin-stars/stub';
import '@stufftr/plugin-venue/stub';
import '@stufftr/plugin-wiki-entity/stub';
import '@stufftr/web/built-in-fields';
import '@stufftr/web/components';
import '@stufftr/calendar/components';
import '@stufftr/wiki/components';
import { checkManifest } from '@stufftr/render';
import { describe, expect, it, vi } from 'vitest';
import { loadExample } from '../../lib/exampleLoad';
import { EXAMPLES, exampleByRef, exampleRegistrations, NEW_POST_TYPE } from '../../lib/examples';

// Relays that answer nothing
const fetched = vi.hoisted(() => vi.fn(async () => []));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<typeof import('@stufftr/signer')>()),
  fetchEvents: fetched,
}));

const resolve = async (ref: string) => exampleByRef(ref);
// Every issue but a parent named by its id (`bare-ref`): the examples are each other's parents;
// and but where they leave the NIPs (`standard-*` warnings: which are intended is Q16 on #698)
const problems = (issues: readonly { code: string; path: string; detail?: string }[]) =>
  issues
    .filter((issue) => issue.code !== 'bare-ref' && !issue.code.startsWith('standard-'))
    .map((issue) => `${issue.code} ${issue.path} ${issue.detail ?? ''}`);

describe('the examples', () => {
  for (const [key, example] of Object.entries({ ...EXAMPLES, new: NEW_POST_TYPE })) {
    it(`${key} loads as a post type and validates`, async () => {
      const loaded = await checkManifest(structuredClone(example), { resolve });
      expect(problems(loaded.issues)).toEqual([]);
      expect(loaded.post?.id).toBe(example.id);
      expect(loadExample(example).post?.fields.length).toBe(loaded.post?.fields.length);
    });
  }

  it('finds a parent by id or by address', () => {
    expect(exampleByRef('venue-entity-v1')?.id).toBe('venue-entity-v1');
    expect(exampleByRef(`30078:${'a'.repeat(64)}:stufftr:venue-review-v1`)?.id).toBe(
      'venue-review-v1'
    );
  });
});

// Round 8 on #691: "Venue photos and videos" extends a package's post type (media-post-v1)
describe('the preview’s parents', () => {
  it('every example loads its parents as the preview does, with relays that answer nothing', async () => {
    const { registerManifestAt, parentResolver } = await import('@stufftr/manifest/lookup');
    const { resolveEnvelope } = await import('@stufftr/manifest/envelopeLoader');
    for (const [ref, parent] of exampleRegistrations()) registerManifestAt(ref, parent);
    for (const [key, example] of Object.entries(EXAMPLES)) {
      const loaded = await resolveEnvelope(structuredClone(example), parentResolver());
      const unresolved = loaded.issues.filter((issue) => /parent|extends/.test(issue.code));
      expect(unresolved.map((issue) => `${key} ${issue.code} ${issue.detail ?? ''}`)).toEqual([]);
    }
    expect(fetched).not.toHaveBeenCalled();
  });
});
