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
import { loadForRender } from '@stufftr/render';
import { describe, expect, it } from 'vitest';
import { loadExample } from '../../lib/exampleLoad';
import { EXAMPLES, exampleByRef, NEW_POST_TYPE } from '../../lib/examples';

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
      const loaded = await loadForRender(structuredClone(example), { resolve });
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
