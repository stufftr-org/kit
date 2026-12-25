import { reviewManifest, sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import { describe, expect, it } from 'vitest';
import type { Envelope } from './envelope';
import { envelopeToEvent, eventToEnvelope, isPostType } from './envelopeNostr';

const pubkey = 'a'.repeat(64);
const review = reviewManifest as unknown as Envelope;
const scene = sceneManifest as unknown as Envelope;

describe('envelopes on Nostr (#696)', () => {
  it('tells post types from pages', () => {
    expect(isPostType(review)).toBe(true);
    expect(isPostType(scene)).toBe(false);
  });

  it('publishes a page labelled dashboard, a post type labelled manifest', () => {
    const page = envelopeToEvent(scene, pubkey);
    expect(page.kind).toBe(30078);
    expect(page.tags).toContainEqual(['d', 'stufftr:prague-scene']);
    expect(page.tags).toContainEqual(['l', 'dashboard', 'stufftr.type']);
    expect(page.tags).toContainEqual(['name', 'Prague scene']);
    expect(page.tags.find((t) => t[0] === 'a')).toBeUndefined();
    const type = envelopeToEvent(review, pubkey);
    expect(type.tags).toContainEqual(['l', 'manifest', 'stufftr.type']);
    expect(type.tags).toContainEqual(['a', `30078:${pubkey}:stufftr:venue-review`]);
  });

  it('reads it back', () => {
    expect(eventToEnvelope(envelopeToEvent(scene, pubkey))).toEqual(scene);
    expect(eventToEnvelope({ content: '{"id":"x"}' })).toBeUndefined();
    expect(eventToEnvelope({ content: 'no' })).toBeUndefined();
  });
});
