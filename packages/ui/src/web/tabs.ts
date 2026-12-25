/**
 * <str-tabs>: one of several panels, chosen by its tab. Its tabs are its `<str-section>` children
 * (each with its content inside it, named by its `id`; #696, Q35), or `tabs` (`{ id, label,
 * icon?, disabled? }`), each panel's content being the children with that id as their `slot`.
 * A hidden section has no tab. `selected` is the shown tab's id (default the first). Fires `str-select` (detail `{ selected }`) when the user chose a tab.
 * `align`: where the tabs are in their row. Parts: `header`, `tab`, `content`.
 */

import { css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { repeat } from 'lit/directives/repeat.js';
import { iconOrText } from './icon';
import { igniteScope } from './ignite/scope';
import { navSections, type SectionItem, sectionItems } from './sectionNav';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export type { SectionItem as TabItem } from './sectionNav';

@customElement('str-tabs')
export class StrTabs extends StrElement {
  static override styles = [
    ...strStyles,
    css`
      :host {
        display: block;
        min-width: 0;
      }
      /*
       * Room between the tabs and a panel, for labels and focus rings; several things in a panel
       * stand below each other, with the gap they have elsewhere (#691). A hidden panel keeps no
       * height (the library's own rule)
       */
      igc-tab::part(tab-body) {
        padding-block-start: var(--str-space-2);
        display: flex;
        flex-direction: column;
        gap: var(--str-space-4);
      }
    `,
  ];

  @property({ type: Array }) tabs: readonly SectionItem[] = [];
  @property() selected = '';
  @property() align: 'start' | 'center' | 'end' | 'justify' = 'start';

  _scope = igniteScope(this, 'tabs');
  _observer = new MutationObserver(() => this.requestUpdate());
  _onSectionChange = () => this.requestUpdate();

  /** Its tabs: from its `<str-section>` children if it has any, else `tabs` */
  get _items(): readonly SectionItem[] {
    const sections = navSections(this);
    return sections.length === 0 ? this.tabs : sectionItems(sections);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this._observer.observe(this, { childList: true });
    this.addEventListener('str-section-change', this._onSectionChange);
  }

  override disconnectedCallback(): void {
    this._observer.disconnect();
    this.removeEventListener('str-section-change', this._onSectionChange);
    super.disconnectedCallback();
  }

  /** The shown tab: the chosen one if there is one, else the first that can be chosen */
  _shown(): string {
    const items = this._items;
    const known = items.find((tab) => tab.id === this.selected);
    return (known ?? items.find((tab) => !tab.disabled))?.id ?? '';
  }

  override willUpdate(_changed: PropertyValues): void {
    // No tabs yet (its sections not connected): the chosen one is kept for when they are
    if (this._items.length > 0) this.selected = this._shown();
    for (const section of navSections(this)) {
      section.nav = true;
      section.active = section.id === this.selected;
    }
  }

  _onChange(e: CustomEvent<{ id: string }>): void {
    if ((e.target as Element).localName !== 'igc-tabs') return;
    e.stopPropagation();
    const selected = e.detail.id;
    if (!selected || selected === this.selected) return;
    this.selected = selected;
    this.dispatchEvent(new CustomEvent('str-select', { detail: { selected } }));
  }

  override render() {
    const own = navSections(this).length > 0;
    // `<str-section>` children show themselves (only the active one); else the panels by slot name
    const panel = (id: string) => (own ? nothing : html`<slot name=${id}></slot>`);
    // Until the library has loaded: the shown panel
    if (!this._scope.ready)
      return own ? html`<slot></slot>` : html`<slot name=${this.selected}></slot>`;
    return html`${this._scope.render(html`<igc-tabs
      exportparts="header: header"
      alignment=${this.align}
      @igcChange=${this._onChange}
    >
      ${repeat(
        this._items,
        (tab) => tab.id,
        (tab) => html`<igc-tab
          id=${tab.id}
          exportparts="tab-header: tab, tab-body: content"
          label=${tab.label}
          .selected=${tab.id === this.selected}
          ?disabled=${tab.disabled}
        >
          ${tab.icon ? html`<span slot="prefix">${iconOrText(tab.icon)}</span>` : nothing}
          ${panel(tab.id)}
        </igc-tab>`
      )}
    </igc-tabs>`)}${own ? html`<div part="content"><slot></slot></div>` : nothing}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'str-tabs': StrTabs;
  }
}
