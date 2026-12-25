// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import './grid';
import type { StrGrid } from './grid';

describe('<str-grid>', () => {
  it('draws each child as a card', async () => {
    const grid = document.createElement('str-grid') as StrGrid;
    grid.innerHTML = '<div id="a"></div><div id="b"></div>';
    document.body.append(grid);
    await grid.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect([...grid.children].map((child) => child.classList.contains('str-card'))).toEqual([
      true,
      true,
    ]);
  });
});
