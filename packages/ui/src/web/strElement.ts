/**
 * @stufftr/ui/web - Base class of stufftr custom elements
 *
 * Installs the tokens and applies the style overrides registry (`registerStyles`) to the
 * element's shadow root, also when overrides change after the element is on the page.
 */

import { LitElement } from 'lit';
import { applyOverrides, type RootStyles, withOwnSheets } from '../browser/applyOverrides';
import { onStylesChange, stylesFor } from '../styleOverrides';
import { installTokens } from './styles';

const connected = new Set<StrElement>();
let subscribed = false;

const refreshAll = (): void => {
  for (const element of connected) element._applyStyleOverrides();
};

export class StrElement extends LitElement {
  private _rootStyles: RootStyles | undefined;

  protected override createRenderRoot(): HTMLElement | DocumentFragment {
    const root = super.createRenderRoot();
    if (root instanceof ShadowRoot) {
      this._rootStyles = { root, own: undefined, added: [] };
      this._applyStyleOverrides();
    }
    return root;
  }

  override connectedCallback(): void {
    installTokens(this.ownerDocument);
    super.connectedCallback();
    connected.add(this);
    if (!subscribed) {
      onStylesChange(refreshAll);
      subscribed = true;
    }
    this._applyStyleOverrides();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    connected.delete(this);
  }

  /** @internal Styles that came after the element (a library's): kept when overrides change */
  _adoptStyles(sheets: readonly CSSStyleSheet[]): void {
    if (!this._rootStyles) return;
    this._rootStyles = withOwnSheets(this._rootStyles, sheets);
    this._applyStyleOverrides();
  }

  /** @internal Re-apply `registerStyles` entries for this element's tag */
  _applyStyleOverrides(): void {
    if (this._rootStyles) {
      this._rootStyles = applyOverrides(this._rootStyles, stylesFor(this.localName));
    }
  }
}
