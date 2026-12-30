/**
 * @stufftr/web/render - A dashboard's sections, for its host (#696, Q35): which there are (for an
 * app's own navigation, #718), showing only some (`section`), opening one by its anchor
 * (`#<id>`), and which one is in view, so the URL can follow it (#654).
 */

import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';

/** The navigations a section can be chosen in */
const NAVIGATIONS = new Set(['str-tabs', 'str-section-menu']);

/** Elements left out by `showOnlySections`, to put back */
const OFF = 'data-str-section-off';

/** A section of the page, as an app's navigation needs it */
export interface PageSection {
  id: string;
  label: string;
  icon?: string;
  /** The section it is in */
  parent?: string;
}

interface SectionElement extends HTMLElement {
  label?: string;
  icon?: string;
}

const sectionsOf = (root: ParentNode): SectionElement[] =>
  [...root.querySelectorAll<SectionElement>('str-section')].filter((section) => section.id);

/** The section `element` is in, if any */
function parentSection(element: Element): Element | undefined {
  for (let at = element.parentElement; at; at = at.parentElement) {
    if (at.localName === 'str-section') return at;
  }
  return undefined;
}

/** The page's sections in document order; hidden ones, and those inside them, left out */
export function pageSections(root: ParentNode): PageSection[] {
  return sectionsOf(root)
    .filter((section) => !section.closest(`[hidden], [${OFF}]`))
    .map((section) => {
      const parent = parentSection(section)?.id;
      return {
        id: section.id,
        label: section.label || section.id,
        ...(section.icon ? { icon: section.icon } : {}),
        ...(parent ? { parent } : {}),
      };
    });
}

const byId = (root: ParentNode, id: string): HTMLElement | undefined =>
  sectionsOf(root).find((section) => section.id === id);

/**
 * Opens the section `id`: every navigation it is in chooses the section on its way (as if the
 * user picked it, so a bound `selected` follows), then it scrolls into view. False when the page
 * has no such section
 */
export function revealSection(root: ParentNode, id: string): boolean {
  const target = byId(root, id);
  if (!target) return false;
  let child: Element = target;
  const changed: Promise<unknown>[] = [];
  for (let at = target.parentElement; at; at = at.parentElement) {
    if (NAVIGATIONS.has(at.localName) && child.localName === 'str-section') {
      // A menu lists the sections inside its own: it marks the one opened itself
      const selected = at.localName === 'str-section-menu' ? id : child.id;
      const nav = at as HTMLElement & { selected: string };
      if (nav.selected !== selected) {
        nav.selected = selected;
        nav.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));
        changed.push(
          Promise.resolve((nav as { updateComplete?: Promise<unknown> }).updateComplete)
        );
      }
    }
    if (at.localName === 'str-section') child = at;
  }
  // Once the navigations showed it and the page was laid out again (the sections before it hidden)
  const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
  void Promise.all(changed)
    .then(frame)
    .then(frame)
    .then(() => target.scrollIntoView({ block: 'start' }));
  return true;
}

/** Whether `element` contains one of `elements` or is one */
const holds = (element: Element, elements: readonly Element[]): boolean =>
  elements.some((other) => element === other || element.contains(other));

/**
 * Shows only the sections `ids` (with what is inside them): everything else in `root` beside
 * the way to them is left out, and a navigation lists only those of them it holds. Empty shows
 * everything again
 */
export function showOnlySections(root: ParentNode, ids: readonly string[]): void {
  const shown = ids.flatMap((id) => byId(root, id) ?? []);
  const off = new Set<HTMLElement>();
  const walk = (parent: ParentNode) => {
    for (const child of parent.children) {
      if (!(child instanceof HTMLElement) || shown.includes(child)) continue;
      if (holds(child, shown)) walk(child);
      else off.add(child);
    }
  };
  if (shown.length > 0) walk(root);
  for (const element of root.querySelectorAll<HTMLElement>(`[${OFF}]`)) {
    if (off.has(element)) continue;
    element.removeAttribute(OFF);
    if (element.localName === 'str-section') element.hidden = false;
    else element.style.removeProperty('display');
  }
  for (const element of off) {
    if (element.hasAttribute(OFF)) continue;
    element.setAttribute(OFF, '');
    if (element.localName === 'str-section') element.hidden = true;
    else element.style.setProperty('display', 'none');
  }
}

/**
 * The section in view: of the sections shown, the last whose top is above a third of the
 * viewport (the deepest, as nested ones start below theirs); else the first shown
 */
function sectionInView(root: ParentNode): string | undefined {
  const shown = sectionsOf(root).filter((section) => section.getClientRects().length > 0);
  const line = readingLine();
  const above = shown.filter((section) => section.getBoundingClientRect().top <= line);
  return (above[above.length - 1] ?? shown[0])?.id;
}

/** The reading line: a third down the viewport */
const readingLine = (): number => (globalThis.innerHeight ?? 0) / 3;

/**
 * Whether the URL may follow the section in view (#691): only while the dashboard (`box`) covers
 * the reading line, and only over an empty hash or one of its own sections (`own`), so the page's
 * other anchors and an app's hash routes stay
 */
export function anchorFollows(
  box: { top: number; bottom: number },
  line: number,
  hash: string,
  own: readonly string[]
): boolean {
  return box.top <= line && box.bottom >= line && (hash === '' || own.includes(hash));
}

/** `section` as given: one id, a list, or ids separated by commas or spaces */
export function sectionList(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((id): id is string => typeof id === 'string');
  if (typeof value !== 'string') return [];
  return value.split(/[\s,]+/).filter(Boolean);
}

/**
 * Leaves out the page's own menu (`on`), as the app's lists its sections; not a menu inside a section,
 * nor tabs
 */
export function leaveOutMenu(root: ParentNode, on: boolean): void {
  for (const menu of root.querySelectorAll('str-section-menu')) {
    if (!parentSection(menu)) menu.toggleAttribute('no-nav', on);
  }
}

/** What `watchSections` follows and tells */
export interface SectionWatch {
  /** The app's menu lists the sections: the page's own is left out */
  noMenu?: () => boolean;
  /** Show only these sections (`section`); empty: all */
  sections: () => readonly string[];
  /** Anchors on: open `#<id>` and keep the URL on the section in view */
  anchors: () => boolean;
  /** The sections, or the one in view, changed */
  changed: (sections: PageSection[], inView: string | undefined) => void;
}

/**
 * Follows the sections drawn in `root` (a `<str-render>`'s): applies `section` after each redraw,
 * opens the anchor the page was opened with and those it moves to, tells the sections and the one
 * in view, and with anchors keeps the URL on it (`history.replaceState`) once the reader moved,
 * while the dashboard covers the reading line and the hash is none of the page's own (`anchorFollows`).
 * Returns its stop, and `refresh` for when `section` changed
 */
export function watchSections(
  root: ParentNode & Node,
  watch: SectionWatch
): { stop: () => void; refresh: () => void } {
  let last = '';
  let moved = false;
  let frame = 0;
  const hashId = () => decodeUriPart(globalThis.location?.hash.slice(1) ?? '');
  const tell = () => {
    frame = 0;
    const sections = pageSections(root);
    const inView = sectionInView(root);
    const now = JSON.stringify([sections, inView]);
    if (now !== last) {
      last = now;
      watch.changed(sections, inView);
    }
    const box = ((root as Partial<ShadowRoot>).host ?? root) as Element;
    if (
      moved &&
      watch.anchors() &&
      inView &&
      inView !== hashId() &&
      anchorFollows(
        box.getBoundingClientRect(),
        readingLine(),
        hashId(),
        sectionsOf(root).map((section) => section.id)
      )
    ) {
      history.replaceState(history.state, '', `#${encodeURIComponent(inView)}`);
    }
  };
  const soon = () => {
    if (!frame) frame = requestAnimationFrame(tell);
  };
  const apply = () => {
    observer.disconnect();
    showOnlySections(root, watch.sections());
    if (watch.noMenu) leaveOutMenu(root, watch.noMenu());
    observer.observe(root, OBSERVED);
    soon();
  };
  const observer = new MutationObserver(apply);
  const open = () => {
    if (watch.anchors() && hashId()) revealSection(root, hashId());
  };
  const scrolled = () => {
    moved = true;
    soon();
  };
  const picked = () => {
    moved = true;
    soon();
  };
  apply();
  open();
  root.addEventListener('str-select', picked);
  globalThis.addEventListener?.('hashchange', open);
  document.addEventListener('scroll', scrolled, { capture: true, passive: true });
  const stop = () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    root.removeEventListener('str-select', picked);
    globalThis.removeEventListener?.('hashchange', open);
    document.removeEventListener('scroll', scrolled, { capture: true });
  };
  return { stop, refresh: apply };
}

/** What a redraw changes that the sections depend on */
const OBSERVED: MutationObserverInit = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['id', 'label', 'icon', 'active', 'hidden'],
};
