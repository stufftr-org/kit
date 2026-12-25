import { describe, expect, it } from 'vitest';
import type { Envelope } from './envelope';
import { loadEnvelope } from './envelopeLoader';
import { isStatePointer, persistIssues, validPersist } from './envelopePersist';

const dashboard = (persist?: Record<string, string | null>): Envelope =>
  ({
    id: 'genres',
    version: '0.1.0',
    ...(persist ? { persist } : {}),
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'page',
          elements: { page: { type: 'StrDashboard', props: {} } },
          state: { genre: 'jazz', theme: {} },
        },
      },
    ],
  }) as Envelope;

describe('persist', () => {
  it('keeps the reader’s state by JSON Pointer, a target each', () => {
    const loaded = loadEnvelope(dashboard({ '/theme': 'private', '/genre': 'device' }));
    expect(loaded.issues).toEqual([]);
    expect(loaded.persist).toEqual({ '/theme': 'private', '/genre': 'device' });
    expect(loadEnvelope(dashboard()).persist).toBeUndefined();
  });

  it('takes every target of the format', () => {
    const persist = { '/a': 'private', '/c~1d/e~0f': 'device' };
    expect(persistIssues({ persist })).toEqual([]);
  });

  it('keeps community where it falls back, with a warning (Q30 on #713)', () => {
    const loaded = loadEnvelope(dashboard({ '/genre': 'community' }));
    expect(loaded.issues).toEqual([
      {
        severity: 'warning',
        code: 'persist-fallback',
        path: '/persist/~1genre',
        detail: 'community',
      },
    ]);
    expect(loaded.persist).toEqual({ '/genre': 'community' });
  });

  it('refuses nostr: the shared settings are for a component’s own button (Q30 on #713)', () => {
    const loaded = loadEnvelope(dashboard({ '/theme': 'nostr', '/genre': 'device' }));
    expect(loaded.issues).toEqual([
      {
        severity: 'presentation',
        code: 'persist-nostr',
        path: '/persist/~1theme',
        detail: 'nostr',
      },
    ]);
    expect(loaded.persist).toEqual({ '/genre': 'device' });
  });

  it('leaves out a pointer that isn’t one, /host, a post’s fields and unknown targets', () => {
    const persist = {
      genre: 'device',
      '/a~2': 'device',
      '/': 'device',
      '/host/user': 'device',
      '/host': 'device',
      '/post/rating': 'device',
      '/notes': 'dropbox',
      '/ok': 'device',
    };
    const loaded = loadEnvelope(dashboard(persist));
    expect(loaded.issues.map((i) => [i.code, i.path, i.detail, i.severity])).toEqual([
      ['persist-pointer', '/persist/genre', 'genre', 'presentation'],
      ['persist-pointer', '/persist/~1a~02', '/a~2', 'presentation'],
      ['persist-pointer', '/persist/~1', '/', 'presentation'],
      ['persist-host', '/persist/~1host~1user', '/host/user', 'presentation'],
      ['persist-host', '/persist/~1host', '/host', 'presentation'],
      ['persist-post', '/persist/~1post~1rating', '/post/rating', 'presentation'],
      ['persist-target', '/persist/~1notes', 'dropbox', 'presentation'],
    ]);
    expect(loaded.persist).toEqual({ '/ok': 'device' });
    expect(validPersist(persist)).toEqual({ '/ok': 'device' });
    expect(isStatePointer('/a/0')).toBe(true);
  });

  it('refuses a target that isn’t text', () => {
    const loaded = loadEnvelope(dashboard({ '/a': 3 as unknown as string }));
    expect(loaded.issues[0]).toMatchObject({ severity: 'fatal', code: 'schema' });
  });

  it('extends changes it per pointer; null takes one out', () => {
    const parent = dashboard({ '/theme': 'private', '/genre': 'device', '/notes': 'device' });
    const child = {
      id: 'mine',
      extends: 'genres',
      persist: { '/genre': 'private', '/notes': null },
    };
    const loaded = loadEnvelope(child, { parents: [parent] });
    expect(loaded.issues.filter((i) => i.code !== 'bare-ref')).toEqual([]);
    expect(loaded.persist).toEqual({ '/theme': 'private', '/genre': 'private' });
  });
});
