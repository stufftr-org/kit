/**
 * What every wrapper of an Ignite UI element shares: loading it, and telling it the theme. The
 * page's theme is custom properties (`--str-design`, `--str-mode`, the colors), which cross
 * shadow roots by themselves; which of the library's own stylesheets applies (design system, light
 * or dark) is set on a provider around the element.
 */

import {
  html,
  type ReactiveController,
  type ReactiveControllerHost,
  type TemplateResult,
} from 'lit';
import { type DesignSystem, designSystems } from '../../theme';
import type { ColorMode } from '../../tokens';
import { type IgnitePiece, loadIgnite } from './load';

type Host = ReactiveControllerHost &
  HTMLElement & { _adoptStyles: (sheets: readonly CSSStyleSheet[]) => void };

/** An element's parent, through shadow roots and slots */
const parentOf = (element: Element): Element | null =>
  element.assignedSlot ??
  element.parentElement ??
  (element.getRootNode() instanceof ShadowRoot ? (element.getRootNode() as ShadowRoot).host : null);

const ancestorsOf = (element: Element): Element[] => {
  const parent = parentOf(element);
  return parent ? [parent, ...ancestorsOf(parent)] : [];
};

/** Wrappers on the page, told when the page's theme changed (`applyTheme`) */
const scopes = new Set<() => void>();
export const refreshIgnite = (): void => {
  for (const refresh of scopes) refresh();
};

/** The theme a wrapper is in, and whether its library element is there */
export interface IgniteScope {
  readonly ready: boolean;
  /** The element inside the theme's provider */
  render: (content: TemplateResult) => TemplateResult;
}

export function igniteScope(host: Host, piece: IgnitePiece): IgniteScope {
  const state: { design: DesignSystem; mode: ColorMode; ready: boolean } = {
    design: 'material',
    mode: 'light',
    ready: false,
  };
  let observer: MutationObserver | undefined;

  const read = (): void => {
    const style = getComputedStyle(host);
    const design = style.getPropertyValue('--str-design').trim();
    const next = designSystems.find((d) => d === design) ?? 'material';
    const mode = style.getPropertyValue('--str-mode').trim() === 'dark' ? 'dark' : 'light';
    if (next === state.design && mode === state.mode) return;
    Object.assign(state, { design: next, mode });
    host.requestUpdate();
  };

  const controller: ReactiveController = {
    hostConnected() {
      read();
      scopes.add(read);
      // The dark class may be on any ancestor
      observer = new MutationObserver(read);
      for (const element of [host, ...ancestorsOf(host)]) {
        observer.observe(element, { attributes: true, attributeFilter: ['class', 'style'] });
      }
      // Ignite UI needs ElementInternals; without it (an old browser, a test DOM) the wrapper keeps
      // its plain fallback instead of failing as the library starts
      if (state.ready || !('attachInternals' in HTMLElement.prototype)) return;
      void loadIgnite(piece).then((sheets) => {
        if (!sheets || state.ready) return;
        state.ready = true;
        // The styles come with the library, so the wrapper itself stays small
        host._adoptStyles(sheets);
        host.requestUpdate();
      });
    },
    hostDisconnected() {
      scopes.delete(read);
      observer?.disconnect();
      observer = undefined;
    },
  };
  host.addController(controller);

  return {
    get ready() {
      return state.ready;
    },
    render: (content) => html`<igc-theme-provider
      class="ignite ${state.design}"
      theme=${state.design}
      variant=${state.mode}
      >${content}</igc-theme-provider
    >`,
  };
}
