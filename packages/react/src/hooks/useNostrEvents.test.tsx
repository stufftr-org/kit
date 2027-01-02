// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fetchEvents = vi.hoisted(() => vi.fn(async () => []));
vi.mock('../signer', () => ({ DEFAULT_RELAYS: ['wss://default.example'], fetchEvents }));

import { useNostrEvents } from './useNostrEvents';

const Feed = ({ author }: { author?: string }) => {
  const { events } = useNostrEvents(
    author ? { authors: [author], relays: ['wss://r.example'] } : undefined
  );
  return <p>{events.length}</p>;
};

describe('useNostrEvents (#804)', () => {
  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    fetchEvents.mockClear();
  });

  it('loads once with defaults and lists written inline, again when one changes', async () => {
    const root = createRoot(document.createElement('div'));
    const show = (author?: string) =>
      act(async () => {
        root.render(<Feed {...(author ? { author } : {})} />);
        // Time for loads that would follow one another
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
    await show();
    await show();
    expect(fetchEvents).toHaveBeenCalledTimes(1);
    await show('alice');
    await show('alice');
    expect(fetchEvents).toHaveBeenCalledTimes(2);
    expect(fetchEvents).toHaveBeenLastCalledWith(
      { kinds: [1], limit: 20, authors: ['alice'] },
      ['wss://r.example'],
      { waitForAll: undefined }
    );
    await act(async () => root.unmount());
  });
});
