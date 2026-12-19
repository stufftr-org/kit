// @vitest-environment happy-dom
import '@stufftr/calendar/components';
import { sceneManifest } from '@stufftr/manifest/formatExamples';
import '../components';
import { afterEach, describe, expect, it } from 'vitest';
import '@stufftr/render/renderComponents';
import { registryLookup } from '@stufftr/render/registry';
import './dashboardElement';
import type { StrDashboard } from './dashboardElement';
import { setDefaultLookup } from './lookup';
import type { StrRender } from './renderElement';

/** Stands in for every element: keeps the properties it was given */
class Placed extends HTMLElement {
  [key: string]: unknown;
}
customElements.define('test-placed', Placed);

// The registered components, as registered (contracts, properties), drawn as test elements
setDefaultLookup((type) => {
  const component = registryLookup(type);
  if (!component) return undefined;
  const { load: _load, ...rest } = component;
  return { ...rest, tagName: () => 'test-placed' };
});

afterEach(() => document.body.replaceChildren());

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function page(host: Record<string, unknown> = {}) {
  const el = document.createElement('str-dashboard') as StrDashboard;
  el.manifest = JSON.parse(JSON.stringify(sceneManifest));
  el.host = host;
  document.body.append(el);
  for (let i = 0; i < 5; i++) {
    await settle();
    await el.updateComplete;
  }
  const renderer = el.shadowRoot?.querySelector('str-render') as StrRender;
  await renderer.updateComplete;
  const placed = () =>
    [...(renderer.shadowRoot?.querySelectorAll('test-placed') ?? [])] as Placed[];
  // An element by the props it was given
  const find = (has: (p: Placed) => boolean) => placed().find(has);
  return { el, renderer, placed, find };
}

const isFilter = (p: Placed) => (p.field as { id?: string } | undefined)?.id === 'filter';
const agendaOf = (p: Placed) =>
  p.tagFilters !== undefined &&
  p.days === undefined &&
  p.view === undefined &&
  p.tabId === undefined &&
  p.manifestRef === undefined;

describe('<str-dashboard> (#696)', () => {
  it('draws the scene: the filter, the agenda with the genre from state, the tabs', async () => {
    const { el, find, placed } = await page();
    expect(el.shadowRoot?.textContent).not.toContain('can’t be shown');
    expect(find(isFilter)?.value).toBe('punk');
    const agenda = find(agendaOf);
    expect(agenda?.tagFilters).toEqual({ '#t': ['punk'], '#l': ['gig'] });
    // Signed out: no “Add a gig” tab
    expect(
      placed()
        .map((p) => p.tabId)
        .filter(Boolean)
    ).toEqual(['agendaTab', 'reviewsTab']);
    // The feed shows reviews with their post type's manifest
    expect(find((p) => p.manifestRef !== undefined)?.tagFilters).toEqual({
      '#l': ['venue-review'],
    });
  });

  it('follows the filter: a new genre in state reaches the agenda', async () => {
    const { renderer, find } = await page();
    const filter = find(isFilter);
    filter?.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value: 'metal' } }));
    await settle();
    await renderer.updateComplete;
    expect(renderer.runtime?.state().genre).toBe('metal');
    expect(find(agendaOf)?.tagFilters).toEqual({ '#t': ['metal'], '#l': ['gig'] });
  });

  it('shows the signed-in tab when the host says so (/host/signedIn)', async () => {
    const { placed } = await page({ signedIn: true });
    expect(
      placed()
        .map((p) => p.tabId)
        .filter(Boolean)
    ).toEqual(['agendaTab', 'addGigTab', 'reviewsTab']);
  });

  it('draws no feed, agenda or numbers in compose mode', async () => {
    const { find } = await page({ mode: 'compose' });
    expect(find(agendaOf)).toBeUndefined();
    expect(find((p) => p.manifestRef !== undefined)).toBeUndefined();
    expect(find((p) => Array.isArray(p.aggregate))).toBeUndefined();
    expect(find(isFilter)).toBeDefined();
  });

  it('says when a page can’t be shown', async () => {
    const el = document.createElement('str-dashboard') as StrDashboard;
    el.manifest = { id: 'x', version: '1', body: [] };
    document.body.append(el);
    await settle();
    await el.updateComplete;
    await settle();
    await el.updateComplete;
    expect(el.shadowRoot?.textContent).toMatch(/can’t be shown|could not be loaded/);
  });
});
