// @vitest-environment happy-dom
import '@stufftr/article/components';
import '@stufftr/calendar/components';
import '@stufftr/list/components';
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
        "str-article",
        "str-combo",
        "str-composer",
        "str-date-picker",
        "str-drawer",
        "str-event",
        "str-feed",
        "str-list",
        "str-post",
        "str-split",
        "str-tabs",
        "str-wiki-page",
      ]
    `);
  });

  it.each(ids)('%s: each input is a property of its element', async (id) => {
    await loadComponent(id);
    const component = getComponent(id);
    const element = customElements.get(component?.tagName ?? '') as typeof LitElement | undefined;
    const input = Object.fromEntries(keysOf(component?.input).map((key) => [key, 'x']));
    const properties = Object.keys(component?.properties?.(input) ?? input);
    expect(properties.filter((name) => !element?.elementProperties.has(name))).toEqual([]);
    expect(Object.keys(component?.events ?? {}).sort()).toEqual(keysOf(component?.output).sort());
  });
});
