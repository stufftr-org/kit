// @vitest-environment happy-dom
import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import { newPreset } from '@stufftr/posts';
import { describe, expect, it } from 'vitest';

describe('composer presets', async () => {
  const presets = await import('./composerPresets');
  await import('./index');

  it('make a form of the composer’s own attributes, without per-post ones', () => {
    const names = presets.presetOptions().map((o) => o.name);
    expect(names).toEqual(expect.arrayContaining(['relays', 'drafts', 'uploadLater', 'extraTags']));
    for (const name of ['draftId', 'prefill', 'manifest', 'replyToEventId', 'messages']) {
      expect(names).not.toContain(name);
    }
    const ids = presets
      .composerOptionsManifest(STANDARD_KIND1_POST_MANIFEST)
      .fields.map((f) => f.id);
    expect(ids).toEqual(
      expect.arrayContaining(['uploadLater', 'readonlyFields.content', 'excludeFields.media'])
    );
    expect(presets.composerOptionsManifest().fields.map((f) => f.id)).not.toContain(
      'readonlyFields.content'
    );
  });

  it('turn the form into composer options and back', () => {
    const form = {
      uploadLater: true,
      relays: 'wss://a\n wss://b \n',
      'excludeFields.media': true,
      extraTags: '',
    };
    const options = presets.composerOptionsFromForm(form);
    expect(options).toEqual({
      uploadLater: true,
      relays: ['wss://a', 'wss://b'],
      excludeFields: ['media'],
    });
    expect(presets.composerOptionsToForm(options)).toEqual({
      uploadLater: true,
      relays: 'wss://a\nwss://b',
      'excludeFields.media': true,
    });
  });

  it('set up a composer, and back as it was without one', async () => {
    const composer = document.createElement('str-post-composer') as InstanceType<
      typeof import('./composer').NostrPostComposer
    >;
    document.body.append(composer);
    const preset = newPreset('Photos', {
      composer: { uploadLater: true, relays: ['wss://r'], prefill: { content: 'Photo:' } },
    });
    presets.applyPreset(composer, preset, { text: 'Sunset' });
    await composer.updateComplete;
    expect([composer.uploadLater, composer.relays]).toEqual([true, ['wss://r']]);
    expect(composer.formData.content).toBe('Sunset');
    // A fixed field keeps the preset's value
    presets.applyPreset(
      composer,
      { ...preset, composer: { ...preset.composer, readonlyFields: ['content'] } },
      { text: 'Sunset' }
    );
    await composer.updateComplete;
    expect(composer.formData.content).toBe('Photo:');
    presets.applyPreset(composer, undefined);
    await composer.updateComplete;
    expect([composer.uploadLater, composer.relays]).toEqual([false, undefined]);
    // The field plugins the composer loads finish before the test ends
    await import('@stufftr/plugin-hashtag/web').catch(() => {});
    await new Promise((resolve) => setTimeout(resolve, 300));
    composer.remove();
  });
});
