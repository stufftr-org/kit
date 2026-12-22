// @vitest-environment happy-dom
import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
import '@stufftr/map/components';
import '@stufftr/web/components';
import '@stufftr/wiki/components';
import { getComponent, listComponents, loadComponent } from '@stufftr/plugins/components';
import type { LitElement } from 'lit';
import { describe, expect, it } from 'vitest';

const ids = listComponents().map((c) => c.id);
const keysOf = (schema: unknown): string[] =>
  Object.keys((schema as { properties?: object } | undefined)?.properties ?? {});

/** Every package's components: their contracts and elements agree (ids are public API) */
describe('components for dashboards', () => {
  it('keep their ids', () => {
    expect([...ids].sort()).toMatchInlineSnapshot(`
      [
        "str-agenda",
        "str-aggregate",
        "str-article",
        "str-button",
        "str-combo",
        "str-dashboard",
        "str-date-picker",
        "str-disclosure",
        "str-drawer",
        "str-entities",
        "str-event",
        "str-feed",
        "str-gallery",
        "str-grid",
        "str-list-view",
        "str-map",
        "str-menu",
        "str-post",
        "str-section",
        "str-split",
        "str-tabs",
        "str-theme-editor",
        "str-wiki-header",
        "str-wiki-infobox",
        "str-wiki-links",
        "str-wiki-page",
        "str-wiki-slug",
        "str-wiki-versions",
      ]
    `);
  });

  const drawn = ids.filter((id) => getComponent(id)?.tagName !== undefined);

  it('all have an element', () => {
    expect(ids.filter((id) => !drawn.includes(id))).toEqual([]);
  });

  it.each(drawn)('%s: each input is a property of its element', async (id) => {
    await loadComponent(id);
    const component = getComponent(id);
    const element = customElements.get(component?.tagName ?? '') as typeof LitElement | undefined;
    const input = Object.fromEntries(keysOf(component?.input).map((key) => [key, 'x']));
    const properties = Object.keys(component?.properties?.(input, { id: 'x' }) ?? input);
    // A Lit property, or one every element has (a section's `id`, its anchor)
    const unknown = (name: string) =>
      !element?.elementProperties.has(name) && !(name in HTMLElement.prototype);
    expect(properties.filter(unknown)).toEqual([]);
    // Each output comes with an event; other events are gestures (a button's `press`)
    const events = Object.keys(component?.events ?? {});
    expect(keysOf(component?.output).filter((name) => !events.includes(name))).toEqual([]);
  });
});
