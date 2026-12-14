import { describe, expect, it } from 'vitest';
import { isActionPlace } from './actionTypes';
import { loadManifest } from './loader';
import {
  actionIssues,
  attachedTo,
  eventFits,
  eventFitsAll,
  fieldsAttachedTo,
  narrows,
  outputContracts,
  publishOutput,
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
      type: 'string[]',
      uiPlugin: 'hashtag',
      attachTo: 'content',
      mapTo: [{ kind: 1, target: 'tag', tagName: 't' }],
    },
    {
      id: 'location',
      type: 'geo[]',
      input: { value: { schema: { maxItems: 1 } } },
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
  it('reads attachTo from the field, also for a manifest written in code (#557)', () => {
    expect(attachedTo(manifest, 'tags')).toBe('content');
    expect(attachedTo(manifest, 'content')).toBeUndefined();
    expect(fieldsAttachedTo(manifest, 'content').map((f) => f.id)).toEqual(['tags']);
  });

  it('expands nothing when it loads: attachTo stays field data, actions as written', () => {
    const { manifest: loaded, issues } = loadManifest(JSON.parse(JSON.stringify(manifest)));
    expect(issues).toEqual([]);
    expect(loaded?.actions?.map((a) => a.id)).toEqual(['venue-page']);
    expect(loaded?.fields[1]?.attachTo).toBe('content');
    expect(manifestContent(loaded as NostrPostManifest).actions).toEqual(manifest.actions);
  });

  it('treats attachTo: null as not attached', () => {
    const cleared: NostrPostManifest = {
      ...manifest,
      fields: manifest.fields.map((f) => (f.id === 'tags' ? { ...f, attachTo: null } : f)),
    };
    expect(attachedTo(cleared, 'tags')).toBeUndefined();
    expect(fieldsAttachedTo(cleared, 'content')).toEqual([]);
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

  it('takes known places and components’ own <prefix>:<name> places (#645)', () => {
    const at = (place: string) =>
      loadManifest({
        ...JSON.parse(JSON.stringify(manifest)),
        actions: [{ id: 'a', action: 'ai-fill', place }],
      }).issues.filter((i) => i.path === '/actions/0/place');
    for (const place of ['composer-menu', 'calendar:day', 'list:item-menu', 'my-app:board:card']) {
      expect(at(place), place).toEqual([]);
    }
    for (const place of ['day', 'Calendar:day', 'calendar:', ':day']) {
      expect(at(place).length, place).toBeGreaterThan(0);
    }
    expect(isActionPlace('calendar:day')).toBe(true);
    expect(isActionPlace('day')).toBe(false);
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

  it('checks an event against both the registered and the declared contract', () => {
    const own = { events: [{ kind: 30818, requiredTags: ['d'] }] };
    const declared = manifest.actions?.[0];
    const both = outputContracts(declared, own);
    expect(both).toHaveLength(2);
    // fits the registered contract, but not the declaration's narrowing (no title)
    expect(eventFitsAll({ kind: 30818, tags: [['d', 'x']] }, both ?? []).success).toBe(false);
    expect(
      eventFitsAll(
        {
          kind: 30818,
          tags: [
            ['d', 'x'],
            ['title', 'X'],
          ],
        },
        both ?? []
      ).success
    ).toBe(true);
    // a declaration can't widen: the registered contract still applies
    const widened = { ...declared, id: 'w', action: 'a', output: { events: [{ kind: 1 }] } };
    const checks = outputContracts(widened, own) ?? [];
    expect(eventFitsAll({ kind: 1, tags: [] }, checks).success).toBe(false);
    // without a contract of its own an action may not publish
    expect(outputContracts(declared, undefined)).toBeUndefined();
  });

  it('lets a manifest that publishes notes publish replies as NIP-22 comments', () => {
    const output = publishOutput(manifest);
    expect(eventFits({ kind: 1, tags: [] }, output).success).toBe(true);
    expect(
      eventFits(
        {
          kind: 1111,
          tags: [
            ['K', '30023'],
            ['k', '30023'],
          ],
        },
        output
      ).success
    ).toBe(true);
    // not a comment without its NIP-22 tags
    expect(eventFits({ kind: 1111, tags: [] }, output).success).toBe(false);
    const articles: NostrPostManifest = {
      ...manifest,
      fields: [{ ...manifest.fields[0], mapTo: [{ kind: 30023, target: 'content' }] }],
    } as NostrPostManifest;
    expect(
      eventFits(
        {
          kind: 1111,
          tags: [
            ['K', '1'],
            ['k', '1'],
          ],
        },
        publishOutput(articles)
      ).success
    ).toBe(false);
  });
});
