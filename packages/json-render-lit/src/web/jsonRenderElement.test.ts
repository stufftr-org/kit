// @vitest-environment happy-dom

import type { Spec } from '@json-render/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { JsonRenderComponent } from './components';
import './jsonRenderElement';
import type { JsonRender } from './jsonRenderElement';

/** A plain custom element: `.value`, and `value-changed` with `{ value }` */
class TextBox extends HTMLElement {
  value: unknown = '';
  label = '';
  errors: readonly string[] = [];
  type(value: string): void {
    this.dispatchEvent(new CustomEvent('value-changed', { detail: { value } }));
  }
}
customElements.define('text-box', TextBox);
customElements.define('my-card', class extends HTMLElement {});

const components: Record<string, JsonRenderComponent> = {
  Card: { tagName: 'my-card', props: ['title'], attributes: ['title'], events: {} },
  Input: {
    tagName: 'text-box',
    props: ['label', 'value', 'errors'],
    events: { value: 'value-changed', change: 'value-changed' },
  },
  Text: { tagName: 'span', props: ['textContent'], events: {} },
  Button: { tagName: 'button', props: ['textContent'], events: { press: 'click' } },
};

const settle = async (el: JsonRender): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await el.updateComplete;
};

async function draw(elements: unknown, options: Partial<JsonRender> = {}): Promise<JsonRender> {
  const el = document.createElement('json-render');
  const { state: start, ...others } = options as { state?: Record<string, unknown> };
  Object.assign(el, { components, ...others });
  el.spec = { root: 'page', elements, ...(start ? { state: start } : {}) } as unknown as Spec;
  document.body.append(el);
  await settle(el);
  return el;
}
const page = (el: JsonRender) => el.shadowRoot?.querySelector('.body')?.firstElementChild;
const all = <T extends Element = HTMLElement>(el: JsonRender, selector: string) => [
  ...(el.shadowRoot?.querySelectorAll<T>(`.body ${selector}`) ?? []),
];
const issues = (el: JsonRender) =>
  [...(el.shadowRoot?.querySelectorAll('[part="issue"]') ?? [])].map((p) => p.textContent);

afterEach(() => document.body.replaceChildren());

describe('<json-render>', () => {
  it('draws elements with their props, and only props the component takes', async () => {
    const el = await draw({
      page: { type: 'Card', props: { title: 'Hello', innerHTML: '<b>x</b>' }, children: ['text'] },
      text: { type: 'Text', props: { textContent: 'World' } },
    });
    expect(page(el)?.getAttribute('title')).toBe('Hello');
    expect(page(el)?.innerHTML).toBe('<span>World</span>');
  });

  it('binds a prop both ways, and shows what another element reads of it', async () => {
    const el = await draw(
      {
        page: { type: 'Card', props: {}, children: ['name', 'hello'] },
        name: { type: 'Input', props: { value: { $bindState: '/name' } } },
        // biome-ignore lint/suspicious/noTemplateCurlyInString: json-render's syntax
        hello: { type: 'Text', props: { textContent: { $template: 'Hello ${/name}' } } },
      },
      { state: { name: 'Ada' } }
    );
    const changed = vi.fn();
    el.addEventListener('json-render-state-change', changed);
    const [input] = all<TextBox>(el, 'text-box');
    expect(input?.value).toBe('Ada');
    input?.type('Grace');
    await settle(el);
    expect(el.runtime?.state().name).toBe('Grace');
    expect(all(el, 'span')[0]?.textContent).toBe('Hello Grace');
    // The same element, not a new one: what the user typed in it stays
    expect(all(el, 'text-box')[0]).toBe(input);
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('shows and hides by a condition, the app’s own values included', async () => {
    const el = await draw({
      page: { type: 'Card', props: {}, children: ['secret'] },
      secret: {
        type: 'Text',
        props: { textContent: 'Members' },
        visible: { $state: '/host/member' },
      },
    });
    expect(all(el, 'span')).toHaveLength(0);
    el.host = { member: true };
    await settle(el);
    expect(all(el, 'span')).toHaveLength(1);
  });

  it('repeats children per item and keeps an item’s element when another is removed', async () => {
    const el = await draw(
      {
        page: {
          type: 'Card',
          props: {},
          repeat: { statePath: '/todos', key: 'id' },
          children: ['remove'],
        },
        remove: {
          type: 'Button',
          props: { textContent: { $item: 'title' } },
          on: {
            press: {
              action: 'removeState',
              params: { statePath: '/todos', index: { $index: true } },
            },
          },
        },
      },
      {
        state: {
          todos: [
            { id: 1, title: 'One' },
            { id: 2, title: 'Two' },
          ],
        },
      }
    );
    const [one, two] = all(el, 'button');
    expect([one?.textContent, two?.textContent]).toEqual(['One', 'Two']);
    one?.click();
    await settle(el);
    expect(all(el, 'button')).toEqual([two]);
  });

  it('places named slots', async () => {
    const el = await draw({
      page: { type: 'Card', props: {}, children: ['body'], slots: { footer: ['foot'] } },
      body: { type: 'Text', props: { textContent: 'Body' } },
      foot: { type: 'Text', props: { textContent: 'Foot' } },
    });
    expect(all(el, 'span').map((s) => s.getAttribute('slot'))).toEqual([null, 'footer']);
  });

  it('runs the app’s actions from a press, not from a change, and says so', async () => {
    const save = vi.fn();
    const el = await draw(
      {
        page: { type: 'Card', props: {}, children: ['name', 'save'] },
        name: { type: 'Input', props: {}, on: { change: { action: 'save' } } },
        save: {
          type: 'Button',
          props: {},
          on: { press: { action: 'save', params: { name: { $state: '/name' } } } },
        },
      },
      { state: { name: 'Ada' }, handlers: { save } }
    );
    all<TextBox>(el, 'text-box')[0]?.type('x');
    await settle(el);
    expect(save).not.toHaveBeenCalled();
    expect(issues(el)).toEqual(['“save” failed: "save" runs only from a press or a submit']);
    all(el, 'button')[0]?.click();
    await settle(el);
    expect(save.mock.calls[0]?.[0]).toEqual({ name: 'Ada' });
  });

  it('asks before an action with confirm', async () => {
    const remove = vi.fn();
    const confirmAction = vi.fn(async () => false);
    const el = await draw(
      {
        page: {
          type: 'Button',
          props: {},
          on: { press: { action: 'remove', confirm: { title: 'Remove?', message: 'All of it' } } },
        },
      },
      { handlers: { remove }, confirmAction }
    );
    (page(el) as HTMLElement).click();
    await settle(el);
    expect(confirmAction).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
  });

  it('checks a bound value when it changes and gives the element its errors', async () => {
    const el = await draw({
      page: {
        type: 'Input',
        props: {
          value: { $bindState: '/mail' },
          checks: [{ type: 'email', message: 'Not an address' }],
        },
      },
    });
    const input = page(el) as TextBox;
    expect(input.errors).toEqual([]);
    input.type('nobody');
    await settle(el);
    expect(input.errors).toEqual(['Not an address']);
    input.type('a@example.com');
    await settle(el);
    expect(input.errors).toEqual([]);
  });

  it('gives a prop that is gone its element’s own value back', async () => {
    const el = await draw({ page: { type: 'Input', props: { label: 'Name' } } });
    expect((page(el) as TextBox).label).toBe('Name');
    el.components = { Input: { ...(components.Input as JsonRenderComponent), props: ['value'] } };
    await settle(el);
    expect((page(el) as TextBox).label).toBe('');
  });

  it('loads an element’s code when it is first drawn', async () => {
    const load = vi.fn(async () => {
      customElements.define('late-one', class extends HTMLElement {});
    });
    const late = { tagName: 'late-one', props: [], events: {}, load };
    const el = await draw({ page: { type: 'Late', props: {} } }, { components: { Late: late } });
    await settle(el);
    expect(page(el)?.localName).toBe('late-one');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('leaves out what can’t be drawn and says why', async () => {
    const el = await draw({
      page: { type: 'Card', props: {}, children: ['nope', 'page', 'text'] },
      nope: { type: 'Nope', props: {} },
      text: { type: 'Text', props: { textContent: 'Still here' } },
    });
    expect(page(el)?.textContent).toBe('Still here');
    expect(issues(el)).toEqual([
      'There is no component “Nope”.',
      '“page” isn’t shown: it is placed inside itself, or too deep.',
    ]);
  });

  it('starts again with another spec, and draws on after it was taken out of the page', async () => {
    const el = await draw(
      { page: { type: 'Text', props: { textContent: { $state: '/n' } } } },
      { state: { n: '1' } }
    );
    el.remove();
    document.body.append(el);
    el.runtime?.set('/n', '2');
    await settle(el);
    expect(page(el)?.textContent).toBe('2');
    el.spec = {
      root: 'b',
      elements: { b: { type: 'Text', props: { textContent: 'New' } } },
    } as Spec;
    await settle(el);
    expect(page(el)?.textContent).toBe('New');
    el.spec = undefined;
    await settle(el);
    expect(page(el)).toBeNull();
  });
});
