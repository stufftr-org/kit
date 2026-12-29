// @vitest-environment happy-dom
import { notificationClick } from '@stufftr/core/helpers/notificationClick';
import { afterEach, expect, it, vi } from 'vitest';
import type { Chat, ChatListener } from '../chat';
import { ann, me } from '../fixtures/town';
import { showNotifications } from './notify';

afterEach(() => vi.unstubAllGlobals());

it('opens the chat when a notification of the service worker is pressed (Android)', async () => {
  // Android: `new Notification` throws, only the worker's are shown
  vi.stubGlobal(
    'Notification',
    Object.assign(
      class {
        constructor() {
          throw new TypeError('Illegal constructor');
        }
      },
      { permission: 'granted' }
    )
  );
  const showNotification = vi.fn(async (_title: string, _options: NotificationOptions) => {});
  const worker = Object.assign(new EventTarget(), {
    getRegistration: async () => ({ showNotification }),
  });
  vi.stubGlobal('navigator', { serviceWorker: worker });
  let tell: ChatListener = () => {};
  const conversation = { id: 'nip17:a', transport: 'nip17', target: 'a', members: [me, ann] };
  const chat = {
    pubkey: me,
    conversation: () => conversation,
    messages: () => [],
    settings: async () => ({}),
    nicknames: () => ({}),
    subscribe: (listener: ChatListener) => {
      tell = listener;
      return () => {};
    },
  } as unknown as Chat;
  const onClick = vi.fn();
  const stop = showNotifications([chat], {
    onClick,
    url: (n) => `#chat=${n.conversation.id}`,
    isShown: () => false,
  });
  const created_at = Math.floor(Date.now() / 1000);
  const message = { id: 'm', kind: 14, pubkey: ann, content: 'Hi', tags: [], created_at };
  tell({ message: { ...message, conversation: conversation.id, state: 'sent' } } as never);
  await vi.waitFor(() => expect(showNotification).toHaveBeenCalled());
  const data = showNotification.mock.calls[0]?.[1].data;
  expect(data?.url).toBe('#chat=nip17:a');

  const press = () =>
    worker.dispatchEvent(new MessageEvent('message', { data: notificationClick(data) }));
  press();
  expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ conversation }));
  stop();
  press();
  expect(onClick).toHaveBeenCalledTimes(1);
});
