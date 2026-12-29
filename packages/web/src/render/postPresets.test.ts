// @vitest-environment happy-dom

import { registerManifestAt } from '@stufftr/manifest/lookup';
import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import { newPreset } from '@stufftr/posts';
import { reviewManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it, vi } from 'vitest';
import { setComposerDefaults } from '../composerDefaults';
import type { StrPost } from './postElement';
import { lastingPostType } from './postManifest';
import * as presets from './postPresets';

const SLOW = `30078:${'a'.repeat(64)}:stufftr:slow`;
/** Lets the load of `SLOW` finish: the test decides when, not a relay */
let finishSlow = () => {};
vi.mock('@stufftr/render/byAddress', async (original) => {
  const real = await original<typeof import('@stufftr/render/byAddress')>();
  return {
    ...real,
    loadManifestAt: async (address: string, relays?: string[]) => {
      if (address !== SLOW) return real.loadManifestAt(address, relays);
      await new Promise<void>((resolve) => {
        finishSlow = resolve;
      });
      return real.loadManifestAt('venue-review-page');
    },
  };
});

describe('post presets on StrPost (Q19 on #698)', () => {
  it('make a form of StrPost’s own properties, without per-post ones', () => {
    const names = presets.presetOptions().map((o) => o.name);
    expect(names).toEqual(
      expect.arrayContaining(['relays', 'drafts', 'uploadLater', 'extraTags', 'hideParts'])
    );
    for (const name of ['postType', 'draftId', 'dTag', 'mode', 'values', 'messages', 'event']) {
      expect(names).not.toContain(name);
    }
    // Made a form like any component's props (propsForm, #691): named choices for fields and parts
    const form = presets.postOptionsForm(STANDARD_KIND1_POST_MANIFEST);
    const node = (name: string) => form.nodes.find((n) => n.name === name);
    expect(node('uploadLater')?.kind).toBe('checkbox');
    expect(node('relays')?.kind).toBe('lines');
    expect(node('readonlyFields')?.kind).toBe('choices');
    const choices = (name: string) =>
      ((form.spec.elements[node(name)?.id ?? '']?.props?.options ?? []) as { value: string }[]).map(
        (o) => o.value
      );
    expect(choices('readonlyFields')).toContain('content');
    expect(choices('hideParts')).toEqual(['format', 'menu']);
    const manifest = presets.postOptionsManifest(STANDARD_KIND1_POST_MANIFEST);
    expect(manifest.fields.map((f) => f.id)).toContain(node('uploadLater')?.id);
    expect(manifest.metadata?.name).toBe('Post options');
    const bare = presets.postOptionsForm();
    expect(bare.nodes.find((n) => n.name === 'readonlyFields')?.kind).toBe('lines');
  });

  it('turn the form’s values into StrPost’s properties and back', () => {
    const post = STANDARD_KIND1_POST_MANIFEST;
    const form = presets.postOptionsForm(post);
    const id = (name: string) => form.nodes.find((n) => n.name === name)?.id ?? name;
    const value = {
      [id('uploadLater')]: true,
      [id('relays')]: 'wss://a\n wss://b \n',
      [id('readonlyFields')]: ['content'],
      [id('hideParts')]: ['menu'],
      [id('extraTags')]: '',
    };
    const options = presets.postOptionsFromForm(value, post);
    expect(options).toEqual({
      uploadLater: true,
      relays: ['wss://a', 'wss://b'],
      readonlyFields: ['content'],
      hideParts: ['menu'],
    });
    const back = presets.postOptionsToForm(options, post);
    expect(back[id('relays')]).toBe('wss://a\nwss://b');
    expect(back[id('hideParts')]).toEqual(['menu']);
    expect(presets.postOptionsFromForm(back, post)).toEqual(options);
  });

  it('turn an option the page has on by default off when unticked (#705)', () => {
    setComposerDefaults({ drafts: true });
    try {
      const form = presets.postOptionsForm();
      const drafts = form.nodes.find((n) => n.name === 'drafts');
      expect(drafts?.onByDefault).toBe(true);
      expect(presets.postOptionsFromForm({ [drafts?.id ?? '']: false })).toEqual({ drafts: false });
    } finally {
      setComposerDefaults({ drafts: false });
    }
  });

  it('set up a StrPost: its post type, options and values; back as it was without one', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const post = document.createElement('str-post') as StrPost;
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
    const post = document.createElement('str-post') as StrPost;
    const preset = newPreset('Fixed', {
      composer: { readonlyFields: ['content'], prefill: { content: 'Photo:' } },
    });
    await presets.applyPreset(post, preset, { text: 'Sunset' });
    expect(post.values).toEqual({ content: 'Photo:' });
  });

  it('clears the values with the preset: an edited event shows (review 6471440531)', async () => {
    const post = document.createElement('str-post') as StrPost;
    await presets.applyPreset(post, newPreset('Prefilled', { composer: { prefill: { x: 1 } } }));
    await presets.applyPreset(post, undefined);
    expect(post.values).toBeUndefined();
  });

  it('lets the preset applied last win over one still loading', async () => {
    const unregister = registerManifestAt('venue-review-page', reviewManifest);
    const post = document.createElement('str-post') as StrPost;
    const slow = presets.applyPreset(post, newPreset('Slow', { manifest: { address: SLOW } }));
    await presets.applyPreset(
      post,
      newPreset('Local', {
        manifest: { id: 'venue-review-page' },
        composer: { prefill: { rating: 2 } },
      })
    );
    finishSlow();
    await slow;
    expect(post.postType).toBe('venue-review-page');
    expect(post.values).toEqual({ rating: 2 });
    unregister();
  });

  it('never keeps a preset’s own JSON key in a draft: it is gone after a reload', async () => {
    const post = document.createElement('str-post') as StrPost;
    await presets.applyPreset(
      post,
      newPreset('Inline', {
        manifest: { json: { id: 'inline', version: '1.0.0', fields: [], body: [] } },
      })
    );
    expect(post.postType?.startsWith('stufftr-preset-')).toBe(true);
    expect(lastingPostType(post)).toBeUndefined();
  });
});
