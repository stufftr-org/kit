// @vitest-environment happy-dom
import { loadComponent } from '@stufftr/plugins/components';
import { afterEach, beforeAll, expect, it } from 'vitest';
import '../components';
import './dashboardElement';
import type { StrDashboard } from './dashboardElement';
import type { StrRender } from './renderElement';

// The editor loads on demand: loaded first, its time isn't counted in the waits below
beforeAll(() => loadComponent('str-theme-editor'), 30_000);
afterEach(() => document.body.replaceChildren());

const manifest = {
  $schema: 'stufftr:manifest@0.1.0',
  id: 'zine',
  version: '1.0.0',
  metadata: { name: 'Zine' },
  body: [
    {
      format: 'json-render@0.24',
      spec: {
        root: 'page',
        elements: {
          page: { type: 'StrSection', props: { label: 'Look' }, children: ['look', 'data'] },
          look: {
            type: 'StrThemeEditor',
            props: { apply: 'page', theme: { scheme: 'light', font: 'Courier' } },
            children: [],
          },
          data: { type: 'StrThemeEditor', props: { theme: { font: 'Arial' } }, children: [] },
        },
      },
    },
  ],
};

const editors = async (into: Node, host?: StrDashboard['host']) => {
  const page = document.createElement('str-dashboard');
  page.manifest = manifest;
  if (host) page.host = host;
  into.appendChild(page);
  const drawn = () => page.shadowRoot?.querySelector<StrRender>('str-render');
  const found = () => [...(drawn()?.shadowRoot?.querySelectorAll('str-theme-editor') ?? [])];
  await expect.poll(() => found().length).toBe(2);
  await drawn()?.updateComplete;
  return found().filter((editor) => !editor.embedded).length;
};

it('changes the look of its own page, never of an app or a manifest around it (#924)', async () => {
  // In an app that says so, and in what a manifest draws: only the editor that changes no page edits
  expect(await editors(document.body, { embedded: true })).toBe(1);
  const outer = document.createElement('str-render');
  document.body.append(outer);
  await outer.updateComplete;
  expect(await editors(outer.shadowRoot as ShadowRoot, { embedded: false })).toBe(1);
  expect(document.head.querySelector('[data-str-theme]')).toBeNull();
  // As the page itself
  expect(await editors(document.body)).toBe(2);
  await expect.poll(() => document.head.querySelector('[data-str-theme]')).not.toBeNull();
});

it("offers its looks to the app's picker, and can't be that picker itself (#924)", async () => {
  const app = document.createElement('str-theme-editor');
  app.mode = 'compact';
  app.looks = [];
  document.body.append(app);
  const zine = { label: 'Zine', theme: { font: 'Courier' } };
  const page = document.createElement('str-dashboard');
  page.host = { embedded: true };
  page.manifest = {
    $schema: 'stufftr:manifest@0.1.0',
    id: 'zine',
    version: '1.0.0',
    metadata: { name: 'Zine' },
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'look',
          elements: {
            look: {
              type: 'StrThemeEditor',
              props: { looks: [zine], presets: [zine] },
              children: [],
            },
          },
        },
      },
    ],
  };
  document.body.append(page);
  const add = () =>
    page.shadowRoot
      ?.querySelector('str-render')
      ?.shadowRoot?.querySelector('str-theme-editor')
      ?.shadowRoot?.querySelector<HTMLButtonElement>('.offer button');
  await expect.poll(add).toBeTruthy();
  add()?.click();
  expect(app.looks).toEqual([zine]);
});
