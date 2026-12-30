// @vitest-environment happy-dom
import type { StorageDetails } from '@stufftr/local';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Chat } from '../chat';

const shared = vi.hoisted(() => ({
  details: undefined as unknown,
  opened: 0,
  listener: () => {},
  stopped: 0,
}));
// The group's keys and rows
vi.mock('../groupKeys', () => ({
  groupKeys: () => ({
    ring: () => [{ generation: 1, secret: 'a'.repeat(64), at: 1 }],
    subscribe: () => () => {},
    stop: () => {},
  }),
}));
vi.mock('../browser/history', () => ({
  groupRows: () => async () => () => {
    shared.opened += 1;
    return {
      details: async () => shared.details,
      onDetails: (listener: () => void) => {
        shared.listener = listener;
        return () => {};
      },
      stop: () => {
        shared.stopped += 1;
      },
    };
  },
}));

import './storageElement';

const details = (relay: Partial<StorageDetails['relays'][number]>): StorageDetails => ({
  code: 'AAAA-BBBB-CCCC',
  bytes: 2048,
  relays: [{ url: 'wss://evolu.example', status: 'Synced', ...relay }],
});
const show = async () => {
  const element = Object.assign(document.createElement('str-chat-storage'), {
    chat: { pubkey: 'me' } as Chat,
    conversation: 'group',
  });
  document.body.append(element);
  await vi.waitFor(() => expect(element.shadowRoot?.querySelector('code')).toBeTruthy());
  return element;
};
const alertOf = (element: Element) =>
  element.shadowRoot?.querySelector('[role=alert]')?.textContent?.trim();

describe('<str-chat-storage> (#1018)', () => {
  beforeEach(() => {
    document.body.replaceChildren();
    Object.assign(shared, { opened: 0, stopped: 0 });
  });

  it('shows the storage’s code and relay, and lets go of it', async () => {
    shared.details = details({});
    const element = await show();
    expect(element.shadowRoot?.textContent).toContain('AAAA-BBBB-CCCC');
    expect(element.shadowRoot?.textContent).toContain('evolu.example');
    expect(alertOf(element)).toBeUndefined();
    element.remove();
    await vi.waitFor(() => expect(shared.stopped).toBe(1));
    expect(shared.opened).toBe(1);
  });

  it('says when the relay takes no more', async () => {
    shared.details = details({});
    const element = await show();
    shared.details = details({ status: 'Error', error: 'ProtocolQuotaError' });
    shared.listener();
    await vi.waitFor(() => expect(alertOf(element)).toContain('takes no more data'));
  });
});
