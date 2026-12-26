import { describe, expect, it, vi } from 'vitest';

class Sheet {
  text = '';
  replaceSync(text: string) {
    this.text = text;
  }
}
vi.stubGlobal('CSSStyleSheet', Sheet);
const { applyOverrides, withOwnSheets } = await import('./applyOverrides');

const sheet = (text: string) => {
  const made = new Sheet();
  made.replaceSync(text);
  return made as unknown as CSSStyleSheet;
};

describe('applyOverrides', () => {
  it('keeps styles that came later (a library loaded on demand) when overrides change', () => {
    const root = { adoptedStyleSheets: [sheet('own')] } as unknown as ShadowRoot;
    const texts = () => root.adoptedStyleSheets.map((s) => (s as unknown as Sheet).text);
    const none = { replace: false, css: [] };
    const start = applyOverrides({ root, own: undefined, added: [] }, none);
    const loaded = applyOverrides(withOwnSheets(start, [sheet('library')]), none);
    const themed = applyOverrides(loaded, { replace: false, css: ['theme'] });
    expect(texts()).toEqual(['own', 'library', 'theme']);
    applyOverrides(themed, none);
    expect(texts()).toEqual(['own', 'library']);
  });
});
