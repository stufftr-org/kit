/**
 * What Ignite UI's elements need of the DOM that happy-dom and jsdom lack, stubbed for tests that
 * draw them (tabs, a tree, an expansion panel): `attachInternals` (they set their roles with
 * `ElementInternals`) and an element's `part` list. Importing it stubs both where missing. (`ui`'s
 * own tests keep their copy: `ui` depends on nothing of ours.)
 */

if (!('attachInternals' in HTMLElement.prototype)) {
  Object.defineProperty(HTMLElement.prototype, 'attachInternals', {
    value: () => ({ states: new Set(), setFormValue() {}, setValidity() {} }),
  });
}

if (!('part' in Element.prototype)) {
  const parts = new WeakMap<Element, Set<string>>();
  Object.defineProperty(Element.prototype, 'part', {
    get(this: Element) {
      const own = parts.get(this) ?? new Set<string>();
      parts.set(this, own);
      const write = () => this.setAttribute('part', [...own].join(' '));
      return {
        add: (...names: string[]) => {
          for (const name of names) own.add(name);
          write();
        },
        remove: (...names: string[]) => {
          for (const name of names) own.delete(name);
          write();
        },
        contains: (name: string) => own.has(name),
        toggle: (name: string, force?: boolean) => {
          const on = force ?? !own.has(name);
          if (on) own.add(name);
          else own.delete(name);
          write();
          return on;
        },
      };
    },
  });
}

export {};
