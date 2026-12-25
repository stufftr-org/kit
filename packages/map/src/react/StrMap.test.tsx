import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StrMap, StrPlace } from '../react';

vi.mock('@stufftr/signer', () => ({ fetchEvents: vi.fn(async () => []) }));

describe('on a server', () => {
  it('renders the map as an empty box, asking no source', () => {
    const query = vi.fn();
    const html = renderToString(<StrMap sources={[{ id: 'a', query }]} />);
    expect(typeof window).toBe('undefined');
    expect(html).toContain('str-map-canvas');
    expect(html).toContain('role="combobox"');
    expect(query).not.toHaveBeenCalled();
  });

  it('renders a place without links to scripts', () => {
    const item = { id: 'osm:node:1', name: 'Bar', lat: 1, lon: 2, website: 'javascript:x' };
    const html = renderToString(<StrPlace item={item} page={null} onWiki={() => {}} />);
    expect(html).toContain('openstreetmap.org/node/1');
    expect(html).toContain('Add a wiki page');
    expect(html).not.toContain('javascript:');
  });
});
