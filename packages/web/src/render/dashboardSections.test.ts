// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { pageSections, revealSection, sectionList, showOnlySections } from './dashboardSections';

afterEach(() => document.body.replaceChildren());

/** A page: tabs of `scene` (with `venues` inside) and `month`, and a note beside them */
function page() {
  const root = document.createElement('div');
  root.innerHTML = `<p id="note">Note</p>
    <str-tabs>
      <str-section id="scene"><str-section id="venues"></str-section></str-section>
      <str-section id="month"></str-section>
    </str-tabs>`;
  document.body.append(root);
  const labelled = (id: string, label: string) =>
    Object.assign(root.querySelector(`#${id}`) as HTMLElement, { label });
  labelled('scene', 'Scene');
  labelled('venues', 'Venues');
  labelled('month', 'Month');
  return root;
}

describe('dashboard sections (#696, Q35)', () => {
  it('lists the sections with their labels and parents', () => {
    expect(pageSections(page())).toEqual([
      { id: 'scene', label: 'Scene' },
      { id: 'venues', label: 'Venues', parent: 'scene' },
      { id: 'month', label: 'Month' },
    ]);
  });

  it('opens a section: the navigation it is in chooses it, as if picked', () => {
    const root = page();
    const tabs = root.querySelector('str-tabs') as HTMLElement & { selected?: string };
    const picked: unknown[] = [];
    tabs.addEventListener('str-select', (e) => picked.push((e as CustomEvent).detail.selected));
    expect(revealSection(root, 'venues')).toBe(true);
    expect(tabs.selected).toBe('scene');
    expect(picked).toEqual(['scene']);
    expect(revealSection(root, 'nope')).toBe(false);
  });

  it('shows only the sections asked for, and everything again when none are', () => {
    const root = page();
    const note = root.querySelector('#note') as HTMLElement;
    const scene = root.querySelector('#scene') as HTMLElement;
    showOnlySections(root, ['month']);
    expect(note.style.display).toBe('none');
    expect(scene.hidden).toBe(true);
    expect(pageSections(root).map((section) => section.id)).toEqual(['month']);
    showOnlySections(root, []);
    expect(note.style.display).toBe('');
    expect(scene.hidden).toBe(false);
  });

  it('reads `section` as one id, a list, or ids in an attribute', () => {
    expect(sectionList('scene, month')).toEqual(['scene', 'month']);
    expect(sectionList(['a', 1])).toEqual(['a']);
    expect(sectionList(undefined)).toEqual([]);
  });
});
