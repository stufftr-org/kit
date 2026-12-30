/**
 * What `<str-spec-page>` lays its boxes over (#947): the elements `<str-render>` drew, with their
 * ids, where they stand, and where a prop's text stands in them. DOM, no state.
 */

import type { Spec } from '@stufftr/manifest/envelope';
import type { StrRender } from '@stufftr/web/render';

export interface DrawnElement {
  id: string;
  element: Element;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PageBox extends Rect {
  id: string;
}

/** Reading order, what holds others before them */
const inOrder = (a: DrawnElement, b: DrawnElement): number =>
  a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

/**
 * The page's elements in reading order. A form on a page draws its fields itself, in its own
 * `<str-render>` with the same ids: those too, after the form
 */
export function drawnElements(render: StrRender, spec: Spec): DrawnElement[] {
  return [...render.drawnElements()].sort(inOrder).flatMap((drawn) => {
    const { address, postType } = spec.elements[drawn.id]?.props ?? {};
    const isForm =
      spec.elements[drawn.id]?.type === 'StrPost' &&
      address === undefined &&
      postType === undefined &&
      drawn.id !== spec.root;
    const form = isForm ? drawn.element.shadowRoot?.querySelector<StrRender>('str-render') : null;
    if (!form) return [drawn];
    return [drawn, ...drawnElements(form, spec).filter(({ id }) => id !== drawn.id)];
  });
}

const relativeTo = (stage: DOMRect, rect: DOMRect): Rect => ({
  x: rect.x - stage.x,
  y: rect.y - stage.y,
  width: rect.width,
  height: rect.height,
});

/** Where each stands on the stage; without those that take no room (hidden, or nothing drawn) */
export function boxesOf(stage: Element, drawn: readonly DrawnElement[]): PageBox[] {
  const origin = stage.getBoundingClientRect();
  return drawn.flatMap(({ id, element }) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1 ? [{ id, ...relativeTo(origin, rect) }] : [];
  });
}

/** The text nodes in an element, shadow roots included, without those of `others` in it */
function textsIn(node: Node, others: ReadonlySet<Node>): Text[] {
  if (node instanceof Text) return [node];
  if (node instanceof HTMLStyleElement) return [];
  const root = node instanceof Element ? node.shadowRoot : null;
  return [...(root?.childNodes ?? []), ...node.childNodes].flatMap((child) =>
    others.has(child) ? [] : textsIn(child, others)
  );
}

export interface PageText {
  /** The prop it is the value of */
  name: string;
  value: string;
  rect: Rect;
  /** Whether the point is on it */
  isThere: boolean;
  /** The text's own look, for the field it is typed in */
  font: string;
}

/**
 * The props of `texts` that are drawn as they are, where they stand, and whether a point (of the
 * viewport) is on them. A prop drawn as something else (Markdown, a picture's address) has none: it is
 * edited in the form
 */
export function pageTexts(
  stage: Element,
  drawn: DrawnElement,
  all: readonly DrawnElement[],
  texts: Readonly<Record<string, string>>,
  point?: { x: number; y: number }
): PageText[] {
  const origin = stage.getBoundingClientRect();
  const others = new Set<Node>(all.map((d) => d.element).filter((e) => e !== drawn.element));
  return textsIn(drawn.element, others).flatMap((node) => {
    const shown = node.data.trim();
    const [name] = Object.entries(texts).find(([, text]) => text.trim() === shown) ?? [];
    const parent = node.parentElement ?? (node.getRootNode() as ShadowRoot).host;
    if (!shown || name === undefined || !parent) return [];
    const range = document.createRange();
    range.selectNodeContents(node);
    const rect = range.getBoundingClientRect();
    // A text for screen readers only takes no room
    if (rect.width <= 1 || rect.height <= 1) return [];
    const isThere =
      point !== undefined &&
      point.x >= rect.left &&
      point.x <= rect.right &&
      point.y >= rect.top &&
      point.y <= rect.bottom;
    const { font } = getComputedStyle(parent);
    return [{ name, value: texts[name] ?? '', rect: relativeTo(origin, rect), isThere, font }];
  });
}
