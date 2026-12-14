import { describe, expect, it } from 'vitest';
import { loadManifest } from './loader';
import {
  actionIssues,
  attachedTo,
  eventFits,
  fieldsAttachedTo,
  manifestActions,
  narrows,
} from './manifestActions';
import { manifestContent } from './nip78';
import type { NostrPostManifest } from './types';

const manifest: NostrPostManifest = {
  format: 2,
  id: 'review',
  version: '1',
  fields: [
    {
      id: 'content',
      type: 'string',
      uiPlugin: 'markdown',
      mapTo: [{ kind: 1, target: 'content' }],
    },
    {
      id: 'tags',
      type: 'string',
      uiPlugin: 'hashtag',
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
    },
    {
      id: 'location',
      type: 'geo',
      uiPlugin: 'venue',
      mapTo: [{ kind: 1, target: 'tag', tagName: 'g' }],
    },
  ],
  actions: [
    {
      id: 'venue-page',
      action: 'create-venue-page',
      trigger: 'beforePublish',
      input: { field: 'location', default: true },
      output: { events: [{ kind: 30818, requiredTags: ['d', 'title'] }] },
    },
  ],
};

const venuePage = {
  trigger: 'beforePublish' as const,
  input: {
    type: 'object',
    properties: { field: { type: 'string' }, default: { type: 'boolean' } },
    additionalProperties: false,
  },
  output: { events: [{ kind: 30818, requiredTags: ['d'] }] },
};

describe('declared actions (#598)', () => {
  it('expands attachTo into an extract action, also for a manifest written in code', () => {
    const extract = manifestActions(manifest).find((a) => a.action === 'extract');
    expect(extract).toEqual({
      id: 'tags-extract',
      action: 'extract',
      trigger: 'input',
      input: { from: 'content', to: 'tags' },
      field: 'tags',
    });
    expect(attachedTo(manifest, 'tags')).toBe('content');
    expect(fieldsAttachedTo(manifest, 'content').map((f) => f.id)).toEqual(['tags']);
  });

  it('expands when it loads, and publishes the short form again', () => {
    const { manifest: loaded, issues } = loadManifest(JSON.parse(JSON.stringify(manifest)));
    expect(issues).toEqual([]);
    expect(loaded?.actions?.map((a) => a.id)).toEqual(['venue-page', 'tags-extract']);
    expect(manifestContent(loaded as NostrPostManifest).actions?.map((a) => a.id)).toEqual([
      'venue-page',
    ]);
  });

  it('checks declarations against the registered actions', () => {
    expect(
      actionIssues(manifest, (id) => (id === 'create-venue-page' ? venuePage : undefined))
    ).toEqual([]);
    expect(actionIssues(manifest, () => undefined).map((i) => i.code)).toEqual([
      'action-unavailable',
    ]);
    const wrong: NostrPostManifest = {
      ...manifest,
      actions: [
        {
          id: 'x',
          action: 'create-venue-page',
          trigger: 'beforePublish',
          place: 'composer-menu',
          input: { field: 'location', other: 1 },
          output: { events: [{ kind: 1 }] },
        },
      ],
    };
    expect(actionIssues(wrong, () => venuePage).map((i) => [i.code, i.severity])).toEqual([
      ['action-trigger', 'event'],
      ['action-input', 'event'],
      ['action-output', 'event'],
    ]);
  });

  it('lets an output only narrow the action’s own', () => {
    const own = { events: [{ kind: 30818, requiredTags: ['d'] }, { kind: 30819 }] };
    expect(narrows({ events: [{ kind: 30818, requiredTags: ['d', 'title'] }] }, own)).toBe(true);
    expect(narrows({ events: [{ kind: 30818 }] }, own)).toBe(false);
    expect(narrows({ events: [{ kind: 1 }] }, own)).toBe(false);
  });

  it('checks events against an output contract before signing', () => {
    const output = { events: [{ kind: 30818, requiredTags: ['d', 'title'] }] };
    expect(
      eventFits(
        {
          kind: 30818,
          tags: [
            ['d', 'x'],
            ['title', 'X'],
          ],
        },
        output
      ).success
    ).toBe(true);
    expect(eventFits({ kind: 30818, tags: [['d', 'x']] }, output)).toEqual({
      success: false,
      error: { kind: 30818, missingTags: ['title'] },
    });
    expect(eventFits({ kind: 1, tags: [] }, output)).toEqual({
      success: false,
      error: { kind: 1, missingTags: [] },
    });
  });
});
