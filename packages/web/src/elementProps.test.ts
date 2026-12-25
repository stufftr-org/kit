// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { elementDefault, setGivenProperties } from './elementProps';

class Framed extends HTMLElement {
  error?: string;
  mode = 'compose';
  messages: Record<string, string> = {};
}
customElements.define('test-framed', Framed);

describe('properties given from outside (#705)', () => {
  it('gives a property left out the element’s own default, an error none', () => {
    const element = document.createElement('test-framed') as Framed;
    const given = new Map<string, unknown>();
    const set = (name: string, value: unknown) => Reflect.set(element, name, value);
    setGivenProperties(element, { error: 'Required', mode: 'view' }, given, set);
    expect([element.error, element.mode]).toEqual(['Required', 'view']);
    setGivenProperties(element, {}, given, set);
    expect([element.error, element.mode]).toEqual([undefined, 'compose']);
    expect(given.size).toBe(0);
  });

  it('reads no default for an element that isn’t defined yet', () => {
    expect(elementDefault(document.createElement('test-later'), 'mode')).toBeUndefined();
  });

  it('gives each element its own object default (review 6471350205)', () => {
    const a = elementDefault(document.createElement('test-framed'), 'messages');
    const b = elementDefault(document.createElement('test-framed'), 'messages');
    expect(a).toEqual({});
    expect(a).not.toBe(b);
  });

  it('leaves an element defined later its class’s default', () => {
    const element = document.createElement('test-upgraded') as HTMLElement & { mode?: string };
    document.body.append(element);
    const given = new Map<string, unknown>();
    const set = (name: string, value: unknown) => Reflect.set(element, name, value);
    setGivenProperties(element, { mode: 'view' }, given, set);
    setGivenProperties(element, {}, given, set);
    expect(Object.getOwnPropertyNames(element)).not.toContain('mode');
    customElements.define('test-upgraded', class extends Framed {});
    expect(element.mode).toBe('compose');
    element.remove();
  });
});
