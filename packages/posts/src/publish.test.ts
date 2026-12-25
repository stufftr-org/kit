import type { NostrPostManifest } from '@stufftr/manifest/types';
import { describe, expect, it } from 'vitest';
import { bundleSigningOrder, checkPublishOutput, linkToPrimary, withTags } from './publish';

describe('a post published as several kinds', () => {
  const event = (kind: number) => ({ kind, created_at: 1, content: '', tags: [], pubkey: '' });

  it('signs the note first, so the link never lands on it', () => {
    expect(bundleSigningOrder([event(30078), event(1)]).map((e) => e.kind)).toEqual([1, 30078]);
    expect(bundleSigningOrder([event(30023), event(30078)]).map((e) => e.kind)).toEqual([
      30023, 30078,
    ]);
  });

  it('links other kinds to the first event without a reply marker', () => {
    expect(linkToPrimary(event(30078), 'f'.repeat(64)).tags).toEqual([['e', 'f'.repeat(64)]]);
    expect(linkToPrimary(event(1), 'f'.repeat(64)).tags).toEqual([]);
  });
});

describe('the post checked before signing (#598)', () => {
  const manifest = (kind: number, tagName?: string): NostrPostManifest => ({
    id: 'm',
    version: '1',
    fields: [
      {
        id: 'text',
        type: 'string',
        uiPlugin: 'text',
        mapTo: [tagName ? { kind, target: 'tag', tagName } : { kind, target: 'content' }],
      },
    ],
  });
  const event = (kind: number, tags: [string, ...string[]][] = []) => ({
    kind,
    created_at: 1,
    content: '',
    tags,
    pubkey: '',
  });

  it('lets a note manifest publish a reply as a NIP-22 comment', () => {
    const bundle = {
      manifest: manifest(1),
      events: [
        event(1111, [
          ['K', '30023'],
          ['k', '30023'],
        ]),
      ],
    };
    expect(() => checkPublishOutput(bundle)).not.toThrow();
    expect(() => checkPublishOutput({ ...bundle, events: [event(7)] })).toThrow(/kind 7/);
  });

  it('refuses restricted kinds and a custom d on 30078 unless in advanced mode', () => {
    const reaction = { manifest: manifest(7), events: [event(7)] };
    expect(() => checkPublishOutput(reaction)).toThrow(/kind-restricted/);
    expect(() => checkPublishOutput(reaction, { advanced: true })).not.toThrow();
    const ownD = { manifest: manifest(30078, 'd'), events: [event(30078, [['d', 'x']])] };
    expect(() => checkPublishOutput(ownD)).toThrow(/d-restricted/);
    expect(() => checkPublishOutput(ownD, { advanced: true })).not.toThrow();
  });

  it('checks the events as signed against the post’s narrower output too (#705 review)', () => {
    // A hook or kind publisher left the note without the tag the post's output requires
    const note = { manifest: manifest(1), events: [event(1)] };
    const output = { events: [{ kind: 1, requiredTags: ['t'] }] };
    expect(() => checkPublishOutput(note)).not.toThrow();
    expect(() => checkPublishOutput(note, { output })).toThrow(/without t/);
    const tagged = { ...note, events: [event(1, [['t', 'x']])] };
    expect(() => checkPublishOutput(tagged, { output })).not.toThrow();
  });
});

describe('tags a publish hook adds (#24)', () => {
  it("skip a bare a tag the role-marked one covers, so another field can't claim it", () => {
    const addr = `30818:${'a'.repeat(64)}:u-flek-venue`;
    const marked: [string, ...string[]] = ['a', addr, '', 'stufftr:tasting_at'];
    const bundle = {
      manifest: { id: 'm', version: '1', fields: [] },
      events: [{ kind: 1, created_at: 1, content: '', pubkey: '', tags: [marked] }],
    };
    const out = withTags(bundle, [
      ['a', addr],
      ['t', 'beer'],
    ]);
    expect(out.events[0]?.tags).toEqual([marked, ['t', 'beer']]);
  });
});
