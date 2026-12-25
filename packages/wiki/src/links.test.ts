import { describe, expect, it } from 'vitest';
import { linkFromTemplate, manifestLinks } from './links';

const btcMap = {
  id: 'btc-map',
  label: 'BTC Map',
  url: { pattern: 'https://btcmap.org/merchant/{i:osm}', mode: 'raw' as const },
  when: { field: 'bitcoin', equals: 'yes' },
};
const tags = [
  ['d', 'cafe-prague-venue'],
  ['i', 'osm:node:123'],
];

describe('linkFromTemplate', () => {
  it('fills i-tag placeholders when the condition holds', () => {
    expect(linkFromTemplate(btcMap, tags, { bitcoin: 'Yes' })).toEqual({
      url: 'https://btcmap.org/merchant/node:123',
      provider: 'BTC Map',
    });
  });

  it('is left out when the condition fails or a placeholder has no value', () => {
    expect(linkFromTemplate(btcMap, tags, { bitcoin: 'no' })).toBeUndefined();
    expect(linkFromTemplate(btcMap, tags, {})).toBeUndefined();
    expect(linkFromTemplate(btcMap, [['d', 'x']], { bitcoin: 'yes' })).toBeUndefined();
  });

  it('fills and encodes field placeholders', () => {
    const search = {
      id: 'search',
      label: 'Search',
      url: { pattern: 'https://example.org/?q={name}', mode: 'raw' as const },
    };
    expect(linkFromTemplate(search, [], { name: 'Café Louvre' })?.url).toBe(
      'https://example.org/?q=Caf%C3%A9%20Louvre'
    );
  });
});

describe('manifestLinks', () => {
  it("uses the manifest's wikiConfig.links", () => {
    const manifest = { id: 'm', version: '1', fields: [], wikiConfig: { links: [btcMap] } };
    expect(manifestLinks(manifest, tags, { bitcoin: 'yes' })).toHaveLength(1);
    expect(manifestLinks({ id: 'm', version: '1', fields: [] }, tags, {})).toEqual([]);
  });

  it('reads keys of the selected enum option', () => {
    const style = {
      id: 'style',
      type: 'enum' as const,
      uiPlugin: 'select',
      input: {
        options: [
          { value: 'american-ipa', label: 'American IPA', code: '21A', category: '21' },
          { value: 'italian-grape-ale', label: 'Italian Grape Ale', code: 'X3' },
        ],
      },
      mapTo: [{ kind: 30818, target: 'tag' as const, tagName: 't' }],
    };
    const bjcp = {
      id: 'bjcp',
      label: 'BJCP',
      url: {
        pattern: 'https://www.bjcp.org/style/2021/{style.category}/{style.code}/',
        mode: 'raw' as const,
      },
    };
    expect(linkFromTemplate(bjcp, [], { style: 'american-ipa' }, [style])?.url).toBe(
      'https://www.bjcp.org/style/2021/21/21A/'
    );
    expect(linkFromTemplate(bjcp, [], { style: 'italian-grape-ale' }, [style])).toBeUndefined();
    expect(linkFromTemplate(bjcp, [], {}, [style])).toBeUndefined();
  });
});

describe('derived links are web links (#651)', () => {
  it('drops a link a placeholder turns into another scheme', () => {
    const template = { id: 'x', label: 'X', url: { pattern: '{site}', mode: 'raw' as const } };
    expect(linkFromTemplate(template, [], { site: 'javascript:alert(1)' })).toBeUndefined();
    expect(linkFromTemplate(template, [], { site: 'data:text/html,x' })).toBeUndefined();
    expect(
      linkFromTemplate(
        { ...template, url: { pattern: 'https://x.org/{site}', mode: 'raw' as const } },
        [],
        {
          site: 'a',
        }
      )
    ).toEqual({
      url: 'https://x.org/a',
      provider: 'X',
    });
  });
});
