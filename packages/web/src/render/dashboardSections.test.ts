// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  anchorFollows,
  leaveOutMenu,
  pageSections,
  revealSection,
  sectionList,
  showOnlySections,
  watchSections,
} from './dashboardSections';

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

  it('leaves out the page’s own menu for an app’s, not one inside a section (#1057)', () => {
    const root = document.createElement('div');
    root.innerHTML = `<str-section-menu id="own"><str-section id="a"><str-section-menu id="inner">
      </str-section-menu></str-section></str-section-menu>`;
    const without = () => [...root.querySelectorAll('[no-nav]')].map((menu) => menu.id);
    leaveOutMenu(root, true);
    expect(without()).toEqual(['own']);
    leaveOutMenu(root, false);
    expect(without()).toEqual([]);
  });

  it('reads `section` as one id, a list, or ids in an attribute', () => {
    expect(sectionList('scene, month')).toEqual(['scene', 'month']);
    expect(sectionList(['a', 1])).toEqual(['a']);
    expect(sectionList(undefined)).toEqual([]);
  });

  it('follows the section in view only over the dashboard and over its own anchors (#691)', () => {
    const box = { top: -500, bottom: 900 };
    expect(anchorFollows(box, 300, '', ['scene'])).toBe(true);
    expect(anchorFollows(box, 300, 'scene', ['scene'])).toBe(true);
    // The page's own anchor, an app's hash route
    expect(anchorFollows(box, 300, 'editor', ['scene'])).toBe(false);
    expect(anchorFollows(box, 300, '/settings', ['scene'])).toBe(false);
    // Scrolled away: above the line, or still below it
    expect(anchorFollows({ top: -900, bottom: -100 }, 300, '', ['scene'])).toBe(false);
    expect(anchorFollows({ top: 600, bottom: 1600 }, 300, '', ['scene'])).toBe(false);
  });

  it('leaves a page anchor below the dashboard, and a hash route, when the reader scrolls', async () => {
    const root = page();
    // The dashboard scrolled away above the reading line; its sections are laid out
    const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
    root.getBoundingClientRect = () => rect(-900, -100);
    for (const section of root.querySelectorAll('str-section')) {
      section.getBoundingClientRect = () => rect(-900, -100);
      section.getClientRects = () => [rect(-900, -100)] as unknown as DOMRectList;
    }
    const frame = () => new Promise((resolve) => setTimeout(resolve, 50));
    for (const hash of ['#editor', '#/settings']) {
      history.replaceState(null, '', hash);
      const watching = watchSections(root, {
        sections: () => [],
        anchors: () => true,
        changed: () => {},
      });
      document.dispatchEvent(new Event('scroll'));
      await frame();
      expect(location.hash).toBe(hash);
      watching.stop();
    }
    // Over the dashboard with no hash, it follows
    history.replaceState(null, '', location.pathname);
    root.getBoundingClientRect = () => rect(-500, 900);
    const watching = watchSections(root, {
      sections: () => [],
      anchors: () => true,
      changed: () => {},
    });
    document.dispatchEvent(new Event('scroll'));
    await frame();
    expect(location.hash).toBe('#month');
    watching.stop();
  });
});
