// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import './searchBox';
import type { BoxSearch } from './searchBox';

afterEach(() => document.body.replaceChildren());

const open = (searches: readonly BoxSearch[]) => {
  const box = document.createElement('str-search-box');
  box.searches = searches;
  document.body.append(box);
  const picked = vi.fn();
  box.addEventListener('str-search-pick', (e) => picked((e as CustomEvent).detail));
  const options = () => [...(box.shadowRoot?.querySelectorAll<HTMLElement>('[role=option]') ?? [])];
  const texts = () => options().map((o) => o.textContent?.replace(/\s+/g, ' ').trim());
  return { box, picked, options, texts };
};

const gigs = { id: '30078:a:gigs', label: 'Prague gigs', note: 'by a…' };
const manifests: BoxSearch = { id: 'manifests', label: 'Manifests', search: async () => [gigs] };

describe('<str-search-box>', () => {
  it('lists what its searches find, in their order, and says which one was picked', async () => {
    const broken = { id: 'x', label: 'X', search: () => Promise.reject(new Error('down')) };
    const people: BoxSearch = {
      id: 'people',
      label: 'People',
      near: async () => [{ id: 'eva', label: 'Eva', mark: 'Following' }],
      search: async () => [
        { id: 'eva', label: 'Eva' },
        { id: 'gig', label: 'Gigi' },
      ],
    };
    const { box, picked, options, texts } = open([broken, people, manifests]);
    box._onInput('gi');
    await expect
      .poll(texts)
      .toEqual(['E Eva Following', 'G Gigi People', 'P Prague gigs by a… Manifests']);
    expect(box.shadowRoot?.querySelector('.note')?.textContent).toBe('Search failed: down');
    options()[2]?.click();
    expect(picked).toHaveBeenCalledWith({ search: 'manifests', result: gigs });
    expect(box._query).toBe('');
  });

  it('lists what is near on focus, without asking the searches', async () => {
    const search = vi.fn(async () => []);
    const near = async () => [{ id: 'eva', label: 'Eva' }];
    const { box, texts } = open([{ id: 'people', label: 'People', near, search }]);
    box._onFocus();
    // One search: its label needn't be said on each row
    await expect.poll(texts).toEqual(['E Eva']);
    expect(search).not.toHaveBeenCalled();
  });

  it('picks at once what was pasted, and drops the answers of an older lookup', async () => {
    const answers: ((found: readonly { id: string; label: string }[]) => void)[] = [];
    const search = () => new Promise<readonly never[]>((done) => answers.push(done as never));
    const exact = (query: string) => (query === 'npub1' ? { id: 'k', label: 'Key' } : undefined);
    const { box, picked, texts } = open([{ id: 'people', label: 'People', search, exact }]);
    box._onInput('old');
    await expect.poll(() => answers.length).toBe(1);
    box._onInput('npub1');
    expect(picked).toHaveBeenCalledWith({ search: 'people', result: { id: 'k', label: 'Key' } });
    answers[0]?.([{ id: 'late', label: 'Late' }]);
    await box.updateComplete;
    expect(texts()).toEqual([]);
  });

  it('asks a search that comes later for what is typed already', async () => {
    const { box, texts } = open([manifests]);
    box._onInput('pra');
    await expect.poll(texts).toEqual(['P Prague gigs by a…']);
    const eva = { id: 'eva', label: 'Eva' };
    box.searches = [{ id: 'people', label: 'People', search: async () => [eva] }, manifests];
    await expect.poll(texts).toEqual(['E Eva People', 'P Prague gigs by a… Manifests']);
  });
});
