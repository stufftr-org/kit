// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const [me, ann] = ['1', '2'].map((c) => c.repeat(64)) as [string, string];
const signer = vi.hoisted(() => ({
  known: undefined as string | undefined,
  fetchEvents: vi.fn(),
  signAndPublish: vi.fn(),
}));
vi.mock('@stufftr/signer', async (original) => ({
  ...(await original<object>()),
  fetchEvents: signer.fetchEvents,
  signAndPublish: signer.signAndPublish,
  getPublicKey: async () => me,
  knownPublicKey: () => signer.known,
  fetchUserRelays: async () => ['wss://relay.example'],
  getPublishRelays: async () => ['wss://relay.example'],
  fetchProfiles: async () => new Map(),
  getCachedProfile: () => ({ name: 'Ann', website: 'javascript:alert(1)', about: 'Hello' }),
}));

import { decodeProfile } from '@stufftr/core/nostr/nip19';
import { registerAction } from '@stufftr/plugins/actions';
import type { StrDialogButton } from '@stufftr/ui/web/dialog-button';
import { clearFollows } from '../people';
import { personInText, profileQrText } from '../profileQr';
import type { StrFollow } from './follow';
import type { StrPerson } from './person';
import './person';

const list = (...people: string[]) => ({
  id: 'x',
  kind: 3,
  pubkey: me,
  sig: '',
  content: '',
  created_at: 1,
  tags: people.map((p) => ['p', p]),
});

async function place<T extends HTMLElement>(tag: string, person: string): Promise<T> {
  const element = Object.assign(document.createElement(tag), { person }) as unknown as T;
  document.body.replaceChildren(element);
  await vi.dynamicImportSettled();
  await new Promise((done) => setTimeout(done));
  return element;
}

const button = (follow: StrFollow) => follow.renderRoot.querySelector('button');

describe('a person on a page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearFollows();
    signer.known = me;
    signer.fetchEvents.mockResolvedValue([list()]);
    signer.signAndPublish.mockResolvedValue({ publishResults: { success: 1 } });
  });

  it('follows and unfollows, on every button for them (#617)', async () => {
    const follow = await place<StrFollow>('str-follow', ann);
    const other = Object.assign(document.createElement('str-follow'), { person: ann });
    document.body.append(other);
    await vi.waitFor(() => expect(button(other)?.textContent?.trim()).toBe('Follow'));
    button(follow)?.click();
    await vi.waitFor(() => expect(button(other)?.textContent?.trim()).toBe('Following'));
    signer.fetchEvents.mockResolvedValue([list(ann)]);
    await vi.waitFor(() => expect(button(follow)?.disabled).toBe(false));
    button(follow)?.click();
    await vi.waitFor(() => expect(button(other)?.textContent?.trim()).toBe('Follow'));
  });

  it('says why nothing was changed, and shows no button for the reader', async () => {
    signer.fetchEvents.mockResolvedValue([]);
    const follow = await place<StrFollow>('str-follow', ann);
    button(follow)?.click();
    await vi.waitFor(() =>
      expect(follow.renderRoot.querySelector('[role=alert]')?.textContent).toContain('found')
    );
    expect(signer.signAndPublish).not.toHaveBeenCalled();
    expect(button(await place<StrFollow>('str-follow', me))).toBeNull();
  });

  it('has plugins’ buttons for others, whose element loads when opened (#124)', async () => {
    const load = vi.fn(async () => {});
    const remove = registerAction({
      place: 'person:card',
      id: 'wave',
      label: 'Wave',
      tagName: 'test-wave',
      attributes: { panel: '' },
      load,
    });
    const card = await place<StrPerson>('str-person', ann);
    const wave = card.renderRoot.querySelector<StrDialogButton>('[label=Wave]');
    expect(load).not.toHaveBeenCalled();
    wave?.dispatchEvent(new Event('str-open'));
    await vi.waitFor(() => expect(wave?.querySelector('test-wave')).toBeTruthy());
    const opened = wave?.querySelector('test-wave');
    expect(opened?.hasAttribute('panel')).toBe(true);
    expect(opened).toMatchObject({ to: expect.stringMatching(/^npub1/) });
    const own = await place<StrPerson>('str-person', me);
    expect(own.renderRoot.querySelector('[label=Wave]')).toBeNull();
    remove();
  });

  it('shows the card, never a website that isn’t one, and the reader without a person', async () => {
    const card = await place<StrPerson>('str-person', ann);
    expect(card.renderRoot.textContent).toContain('Hello');
    expect(card.renderRoot.querySelector('a')).toBeNull();
    Object.assign(card, { chatLink: '#chat={npub}' });
    await card.updateComplete;
    expect(card.renderRoot.querySelector('a')?.hash).toMatch(/^#chat=npub1/);
    Object.assign(card, { chatLink: 'javascript:alert(1)' });
    await card.updateComplete;
    expect(card.renderRoot.querySelector('a')).toBeNull();
    const own = await place<StrPerson>('str-person', '');
    expect(own.renderRoot.querySelector('str-follow')?.person).toBe(me);
    signer.known = undefined;
    expect((await place<StrPerson>('str-person', '')).renderRoot.textContent).toContain('Sign in');
  });

  it('puts the relays they write to into the QR code (#502)', async () => {
    const text = (await profileQrText(ann)) ?? '';
    expect(decodeProfile(text.replace('nostr:', ''))).toEqual({
      pubkey: ann,
      relays: ['wss://relay.example'],
    });
    expect(personInText(`https://app.example/#chat=${text.replace('nostr:', '')}`)).toEqual({
      pubkey: ann,
      relay: 'wss://relay.example',
    });
    expect(personInText('https://example.com')).toBeUndefined();
  });
});
