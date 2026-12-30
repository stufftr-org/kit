// @vitest-environment happy-dom
/** "Save to list" in posts' "⋯" menu (#974) */
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@stufftr/signer', () => import('./testRelay.testHelpers').then((m) => m.signerMock));

import { actionsAt } from '@stufftr/plugins/actions';
import './listMenuItem';
import { createList } from './lists';
import { relay, signerMock, signIn } from './testRelay.testHelpers';
import './web/listSave';

const post = {
  id: 'a'.repeat(64),
  pubkey: 'b'.repeat(64),
  sig: 's',
  kind: 1,
  created_at: 1,
  content: 'hi',
  tags: [] as [string, ...string[]][],
};
const item = () => {
  const found = actionsAt('event-menu').find(({ id }) => id === 'save-to-list');
  if (!found) throw new Error('not in the menu');
  return found;
};

beforeEach(() => {
  relay.reset();
  document.body.replaceChildren();
});

it('says when one of the lists has the post, without asking the signer', async () => {
  expect(item().publicOnly).toBe(true);
  expect(await item().note?.(post)).toBeUndefined();
  await createList({ title: 'To read', items: [{ tag: 'e', value: post.id }] });
  expect(await item().note?.(post)).toBe('Saved');
  signIn(undefined);
  signerMock.getPublicKey.mockClear();
  expect(await item().note?.(post)).toBeUndefined();
  expect(signerMock.getPublicKey).not.toHaveBeenCalled();
});

it('shows the lists at once in its dialog and saves the post itself', async () => {
  await createList({ title: 'To read' });
  const lists = document.createElement('str-list-save');
  for (const [name, value] of Object.entries(item().attributes ?? {}))
    lists.setAttribute(name, value);
  lists.event = { ...post, kind: 30023, tags: [['d', 'gig']] };
  document.body.append(lists);
  const boxes = () => [
    ...(lists.shadowRoot?.querySelectorAll<HTMLInputElement>('input[type=checkbox]') ?? []),
  ];
  await vi.waitFor(() => expect(boxes()).toHaveLength(2));
  expect(lists.shadowRoot?.querySelector('.save-btn, str-popover-panel')).toBeNull();
  await vi.waitFor(() => expect(boxes()[1]?.disabled).toBe(false));
  boxes()[1]?.dispatchEvent(new Event('change'));
  await vi.waitFor(() => expect(boxes()[1]?.checked).toBe(true));
  expect(relay.events[relay.events.length - 1]?.tags).toContainEqual([
    'a',
    `30023:${post.pubkey}:gig`,
  ]);
});
