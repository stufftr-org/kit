// @vitest-environment happy-dom

import { registerKeeper } from '@stufftr/local';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@stufftr/render/renderComponents';
import '../components';
import './dashboardElement';
import type { StrDashboard } from './dashboardElement';

const manifest = (persist?: Record<string, string>) => ({
  $schema: 'stufftr:manifest@0.1.0',
  id: 'kept-place',
  version: '1.0.0',
  ...(persist ? { persist } : {}),
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        state: { genre: 'punk' },
        elements: { page: { type: 'StrSection', props: { label: 'Page' }, children: [] } },
      },
    },
  ],
});

async function dashboard(persist?: Record<string, string>, space?: { id: string; name: string }) {
  const el = document.createElement('str-dashboard') as StrDashboard;
  el.manifest = manifest(persist);
  if (space) el.host = { space };
  document.body.append(el);
  await vi.waitFor(() => expect(el.shadowRoot?.querySelector('str-render')).toBeTruthy());
  return el;
}
const stops: Array<() => void> = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

describe('where a page keeps its community values (Q37 on #713)', () => {
  it('shows no indicator when the page keeps nothing for a community', async () => {
    const el = await dashboard({ '/genre': 'device' });
    expect(el.shadowRoot?.querySelector('str-kept-place')).toBeNull();
  });

  it("shows it, preselects the host's space, and the reader's choice is the page's space", async () => {
    stops.push(
      registerKeeper('community:g1', {
        read: async () => ({ success: true as const, data: undefined }),
        write: async () => ({ success: true as const, data: undefined }),
        group: 'Prague punks',
      }),
      registerKeeper('community:g2', {
        read: async () => ({ success: true as const, data: undefined }),
        write: async () => ({ success: true as const, data: undefined }),
        group: 'Brno jazz',
      })
    );
    const el = await dashboard({ '/genre': 'community' }, { id: 'g2', name: 'Brno jazz' });
    const place = el.shadowRoot?.querySelector('str-kept-place');
    expect(place?.value).toBe('g2');
    place?.dispatchEvent(
      new CustomEvent('str-kept-place-change', {
        detail: { space: { id: 'g1', name: 'Prague punks' } },
      })
    );
    await el.updateComplete;
    const drawn = el.shadowRoot?.querySelector('str-render') as HTMLElement & {
      host?: { space?: unknown };
    };
    expect(drawn.host?.space).toEqual({ id: 'g1', name: 'Prague punks' });
    expect(place?.value).toBe('g1');
  });
});

describe('the name the values are kept under', () => {
  it('is `keepAs`, so two manifests with the same id share nothing', async () => {
    const read = vi.fn(async (_key: string) => ({ success: true as const, data: undefined }));
    const write = async () => ({ success: true as const, data: undefined });
    stops.push(registerKeeper('device', { read, write }));
    const el = await dashboard({ '/genre': 'device' });
    await vi.waitFor(() => expect(read).toHaveBeenCalledWith('kept-place#/genre'));
    read.mockClear();
    el.keepAs = 'saved:1';
    await vi.waitFor(() => expect(read).toHaveBeenCalledWith('saved:1#/genre'));
    expect(read).not.toHaveBeenCalledWith('kept-place#/genre');
  });
});
