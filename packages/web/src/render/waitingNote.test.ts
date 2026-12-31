// @vitest-environment happy-dom
import type { WaitingPosts } from '@stufftr/local/browser';
import { afterEach, expect, it, vi } from 'vitest';
import type { StrWaitingNote } from './waitingNote';
import { DEFAULT_WAITING_NOTE } from './waitingNoteMessages';

const watched = vi.hoisted(() => ({ tell: (_posts: unknown) => {}, stop: vi.fn() }));
vi.mock('@stufftr/local/browser', async (original) => ({
  ...(await original<typeof import('@stufftr/local/browser')>()),
  watchWaitingPosts: (listener: (posts: unknown) => void) => {
    watched.tell = listener;
    return watched.stop;
  },
}));

afterEach(() => document.body.replaceChildren());

it('names the posts by why they wait', () => {
  const nextAt = 1_800_000_000;
  const at = new Date(nextAt * 1000).toLocaleString();
  const text = (posts: Partial<WaitingPosts>) =>
    DEFAULT_WAITING_NOTE({ waiting: {}, failed: 0, ...posts });
  expect(text({ waiting: { time: 1 }, nextAt })).toBe(`Waiting: 1 post for ${at}`);
  expect(text({ waiting: { wifi: 2, time: 2 }, nextAt, failed: 1 })).toBe(
    `Waiting: 2 posts for Wi-Fi, 2 posts for their time, the next ${at} · 1 post not sent`
  );
});

it('shows only while something waits, and keeps an open queue after the last is sent', async () => {
  await import('./waitingNote');
  const note = document.createElement('str-waiting-note') as StrWaitingNote;
  document.body.append(note);
  const button = () => note.shadowRoot?.querySelector('str-dialog-button');
  const tell = async (posts: WaitingPosts) => {
    watched.tell(posts);
    await note.updateComplete;
  };
  await tell({ waiting: {}, failed: 0 });
  expect(button()).toBeNull();
  await tell({ waiting: { wifi: 1 }, failed: 0 });
  expect(button()?.label).toBe('Waiting: 1 post for Wi-Fi');
  button()?.dispatchEvent(new Event('str-open'));
  await vi.waitFor(() => expect(button()?.querySelector('str-post-local')).toBeTruthy());
  await tell({ waiting: {}, failed: 0 });
  expect(button()).toBeTruthy();
  button()?.dispatchEvent(new Event('close'));
  await note.updateComplete;
  expect(button()).toBeNull();
  note.remove();
  expect(watched.stop).toHaveBeenCalled();
});
