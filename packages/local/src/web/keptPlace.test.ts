// @vitest-environment happy-dom

import { afterEach, describe, expect, it } from 'vitest';
import { kept, registerKeeper } from '../keep';
import './keptPlace';
import type { KeptPlaceChange, StrKeptPlace } from './keptPlace';

const keeper = (group?: string) => ({
  read: async () => kept(undefined),
  write: async () => kept(undefined),
  reach: 'community' as const,
  ...(group ? { group } : {}),
});

async function place(value = '') {
  const el = document.createElement('str-kept-place') as StrKeptPlace;
  el.value = value;
  document.body.append(el);
  await el.updateComplete;
  return el;
}
const stops: Array<() => void> = [];
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  document.body.replaceChildren();
});

describe('<str-kept-place> (Q37 on #713)', () => {
  it('says where values stay without a group space', async () => {
    const el = await place();
    expect(el.shadowRoot?.textContent).toContain('Only on this device');
    stops.push(registerKeeper('space:private', keeper()));
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toContain('Your private space');
  });

  it('picks among the open group spaces, the given one preselected', async () => {
    stops.push(registerKeeper('space:community:g1', keeper('Prague punks')));
    stops.push(registerKeeper('space:community:g2', keeper('Brno jazz')));
    const el = await place('g2');
    const select = el.shadowRoot?.querySelector('select') as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      'Prague punks',
      'Brno jazz',
      'Only on this device',
    ]);
    expect(select.value).toBe('g2');
    const changed = new Promise<KeptPlaceChange>((done) =>
      el.addEventListener('str-kept-place-change', (e) => done(e.detail))
    );
    select.value = 'g1';
    select.dispatchEvent(new Event('change'));
    expect(await changed).toEqual({ space: { id: 'g1', name: 'Prague punks' } });
  });
});
