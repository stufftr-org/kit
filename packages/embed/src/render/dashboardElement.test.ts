// @vitest-environment happy-dom
import '@stufftr/calendar/components';
import { sceneManifest } from '@stufftr/test-fixtures/formatExamples';
import '@stufftr/web/components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@stufftr/render/renderComponents';
import { registryLookup } from '@stufftr/render/registry';
import '@stufftr/web/render';
import type { StrDashboard, StrRender } from '@stufftr/web/render';
import { setDefaultLookup } from '@stufftr/web/render';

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

async function page(host: Record<string, unknown> = {}, manifest: object = sceneManifest) {
  const el = document.createElement('str-dashboard') as StrDashboard;
  el.manifest = JSON.parse(JSON.stringify(manifest));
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

const MEMBERS = { authors: { $list: expect.stringMatching(/^30000:.*:prague-members$/) } };

const isFilter = (p: Placed) => (p.field as { id?: string } | undefined)?.id === 'filter';
const agendaOf = (p: Placed) =>
  p.filters !== undefined &&
  p.aggregate === undefined &&
  p.days === undefined &&
  p.view === undefined &&
  !p.id &&
  p.manifestRef === undefined;

describe('<str-dashboard> (#696)', () => {
  it('loads again from relays given later, not from the same ones (review 6471440531)', async () => {
    const { el } = await page();
    const load = vi.spyOn(el, '_load');
    el.relays = ['wss://relay.example'];
    await el.updateComplete;
    el.relays = ['wss://relay.example'];
    await el.updateComplete;
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('draws the scene: the filter, the agenda with the genre from state, the sections', async () => {
    const { el, find, placed } = await page();
    expect(el.shadowRoot?.textContent).not.toContain('can’t be shown');
    expect(find(isFilter)?.value).toBe('punk');
    const agenda = find(agendaOf);
    expect(agenda?.filters).toEqual([{ ...MEMBERS, '#t': 'punk' }]);
    expect(agenda?.within).toEqual({ postType: expect.stringMatching(/:stufftr:gig$/) });
    // Signed out: no “Add a gig” section
    expect(
      placed()
        .map((p) => p.id)
        .filter(Boolean)
    ).toEqual(['agendaTab', 'reviewsTab']);
    // The feed shows reviews with their post type's manifest
    expect(find((p) => p.manifestRef !== undefined)?.within).toEqual({
      postType: expect.stringMatching(/:stufftr:venue-review$/),
    });
  });

  it('reads a page written before lists had `filters`, never showing everything (ADR-0034)', async () => {
    const old = JSON.parse(JSON.stringify(sceneManifest));
    delete old.components;
    const members = '30000:pk:members';
    const { filters: _filters, ...props } = old.body[0].spec.elements.agenda.props;
    old.body[0].spec.elements.agenda.props = {
      ...props,
      authors: members,
      tags: { t: { $state: '/genre' } },
    };
    const { find } = await page({}, old);
    expect(find(agendaOf)?.filters).toEqual([{ authors: members, '#t': 'punk' }]);
  });

  it('follows the filter: a new genre in state reaches the agenda', async () => {
    const { renderer, find } = await page();
    const filter = find(isFilter);
    filter?.dispatchEvent(new CustomEvent('str-value-changed', { detail: { value: 'metal' } }));
    await settle();
    await renderer.updateComplete;
    expect(renderer.runtime?.state().genre).toBe('metal');
    expect(find(agendaOf)?.filters).toEqual([{ ...MEMBERS, '#t': 'metal' }]);
  });

  it('shows the signed-in section when the host says so (/host/signedIn)', async () => {
    const { placed } = await page({ signedIn: true });
    expect(
      placed()
        .map((p) => p.id)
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
