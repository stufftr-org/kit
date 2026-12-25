// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './peopleSearch';

vi.mock('../people', async (original) => ({
  ...(await original<typeof import('../people')>()),
  nearPeople: async () => [],
}));
vi.mock('../search', async (original) => ({
  ...(await original<typeof import('../search')>()),
  searchProfiles: async () => [],
}));

afterEach(() => document.body.replaceChildren());

describe('<str-people-search>', () => {
  it('finds what other searches find, and says which one was picked', async () => {
    const box = document.createElement('str-people-search');
    const gigs = { id: '30078:a:gigs', label: 'Prague gigs' };
    const manifests = { id: 'manifests', label: 'Manifests', search: vi.fn(async () => [gigs]) };
    const broken = { id: 'x', label: 'X', search: () => Promise.reject(new Error('down')) };
    box.searches = [broken, manifests];
    document.body.append(box);
    const found = vi.fn();
    box.addEventListener('str-menu-found', (e) => found((e as CustomEvent).detail));
    box._onInput('gigs');
    const option = () => box.shadowRoot?.querySelector<HTMLElement>('[role=option]');
    await expect.poll(() => option()?.textContent).toContain('Prague gigs');
    expect(option()?.textContent).toContain('Manifests');
    option()?.click();
    expect(found).toHaveBeenCalledWith({ search: 'manifests', result: gigs });
    expect(box._query).toBe('');
  });
});
