import { loadManifestAt } from '@stufftr/render/byAddress';
import { expect, it } from 'vitest';
import './builtInFields';
import { textFieldOf } from './shareIntoPost';

it('puts a shared text where the post type writes its text', async () => {
  const { post } = await loadManifestAt('kind1-standard-post');
  expect(post && textFieldOf(post)).toBe('content');
  expect(textFieldOf({ fields: [] })).toBeUndefined();
});
