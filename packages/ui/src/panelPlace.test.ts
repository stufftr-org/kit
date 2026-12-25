import { describe, expect, it } from 'vitest';
import { panelPlaceCss, placePanel } from './panelPlace';

const at = (left: number, top: number, width = 40, height = 40) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});
const window = { width: 1000, height: 800 };

describe('placePanel', () => {
  it('without the panel: opens into the window, from any corner', () => {
    const css = (button: ReturnType<typeof at>) =>
      panelPlaceCss(placePanel(button, window, { align: 'auto' }));
    expect(css(at(940, 10))).toBe('top: 54px; right: 20px; max-height: 738px');
    expect(css(at(10, 10))).toMatch(/^top: 54px; left: 10px/);
    expect(css(at(10, 750))).toBe('bottom: 54px; left: 10px; max-height: 738px');
  });

  it('with the panel: below when it fits, else on the side with more room', () => {
    const panel = { width: 256, height: 300 };
    const viewport = { width: 400, height: 800 };
    expect(placePanel(at(300, 100, 80, 32), viewport, { panel })).toEqual({
      top: 136,
      left: 124,
      maxHeight: 656,
    });
    expect(placePanel(at(300, 700, 80, 32), viewport, { panel })).toEqual({
      bottom: 104,
      left: 124,
      maxHeight: 688,
    });
  });

  it('keeps a panel of known width inside the window', () => {
    const panel = { width: 256, height: 100 };
    const viewport = { width: 400, height: 800 };
    expect(placePanel(at(10, 100, 80, 32), viewport, { panel }).left).toBe(8);
    expect(placePanel(at(380, 100, 80, 32), viewport, { panel }).left).toBe(136);
    expect(placePanel(at(20, 100, 32, 32), viewport, { panel, align: 'start' }).left).toBe(20);
    expect(placePanel(at(300, 100, 32, 32), viewport, { panel, align: 'start' }).left).toBe(136);
  });
});
