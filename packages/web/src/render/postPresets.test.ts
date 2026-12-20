// @vitest-environment happy-dom

import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import { newPreset } from '@stufftr/posts';
import { registerManifestAt } from '@stufftr/render/byAddress';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import type { StrPostForm } from './postElement';
import * as presets from './postPresets';

describe('post presets on StrPost (Q19 on #698)', () => {
  it('make a form of StrPost’s own properties, without per-post ones', () => {
    const names = presets.presetOptions().map((o) => o.name);
    expect(names).toEqual(
      expect.arrayContaining(['relays', 'drafts', 'uploadLater', 'extraTags', 'hideParts'])
    );
    for (const name of ['postType', 'draftId', 'dTag', 'mode', 'values', 'messages', 'event']) {
      expect(names).not.toContain(name);
    }
    const ids = presets.postOptionsManifest(STANDARD_KIND1_POST_MANIFEST).fields.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining(['uploadLater', 'readonlyFields.content', 'hideParts.format'])
    );
    expect(presets.postOptionsManifest().fields.map((f) => f.id)).not.toContain(
      'readonlyFields.content'
    );
  });

  it('turn the form’s values into StrPost’s properties and back', () => {
    const form = {
      uploadLater: true,
      relays: 'wss://a\n wss://b \n',
      'readonlyFields.content': true,
      'hideParts.menu': true,
      'hideParts.format': false,
      extraTags: '',
    };
    const options = presets.postOptionsFromForm(form);
    expect(options).toEqual({
      uploadLater: true,
      relays: ['wss://a', 'wss://b'],
      readonlyFields: ['content'],
      hideParts: ['menu'],
    });
    expect(presets.postOptionsToForm(options)).toEqual({
      uploadLater: true,
      relays: 'wss://a\nwss://b',
      'readonlyFields.content': true,
      'hideParts.menu': true,
    });
  });

  it('set up a StrPost: its post type, options and values; back as it was without one', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const post = document.createElement('str-post-form') as StrPostForm;
    post.mode = 'compose';
    const preset = newPreset('Reviews', {
      manifest: { id: 'venue-review-page' },
      composer: { uploadLater: true, relays: ['wss://r'], prefill: { rating: 4 } },
    });
    await presets.applyPreset(post, preset);
    expect([post.postType, post.uploadLater, post.relays]).toEqual([
      'venue-review-page',
      true,
      ['wss://r'],
    ]);
    expect(post.values).toEqual({ rating: 4 });
    await presets.applyPreset(post, undefined, { text: 'Sunset' });
    expect([post.postType, post.uploadLater, post.relays]).toEqual([undefined, false, undefined]);
    expect(post.values).toEqual({ content: 'Sunset' });
    unregister();
  });

  it('keep what was shared out of the fields the preset fixes', async () => {
    const post = document.createElement('str-post-form') as StrPostForm;
    const preset = newPreset('Fixed', {
      composer: { readonlyFields: ['content'], prefill: { content: 'Photo:' } },
    });
    await presets.applyPreset(post, preset, { text: 'Sunset' });
    expect(post.values).toEqual({ content: 'Photo:' });
  });
});
