// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { useNostrEvents } from './useNostrEvents';

const { fetchEvents } = vi.hoisted(() => ({
  fetchEvents: vi.fn(async () => []),
}));

vi.mock('../signer', () => ({
  DEFAULT_RELAYS: ['wss://relay.example'],
  fetchEvents: (...args: unknown[]) => fetchEvents(...(args as [])),
}));

const pubkey = 'a'.repeat(64);

// The lists are written inline, so each render passes new arrays, as in the issue.
function Feed() {
  useNostrEvents({ kinds: [1], authors: [pubkey], relays: ['wss://relay.example'] });
  return null;
}

describe('useNostrEvents', () => {
  it('loads once when kinds and authors are inline lists', async () => {
    fetchEvents.mockClear();
    const container = document.createElement('div');
    const root = createRoot(container);

    await act(async () => {
      root.render(createElement(Feed));
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(fetchEvents).toHaveBeenCalledTimes(1);

    await act(async () => {
      root.unmount();
    });
  });
});
