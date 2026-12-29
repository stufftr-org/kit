/**
 * The wiki's article field (`StrWikiArticle`, #698): a page's text as its article, the field that
 * maps to the page's `content`. Composed with the Markdown editor; viewed as `<str-wiki-article>`,
 * the formatted text without the field's label (the lead is already stripped when the page is
 * read, `wikiConfig.lead`). Meant for wiki pages (30818) and long-form articles (30023).
 */

import { markdownPlugin } from '@stufftr/plugin-markdown';
import '@stufftr/plugin-markdown/web';
import type { PostField } from '@stufftr/manifest/types';
import { registerField } from '@stufftr/plugins/fields';
import { StrElement, strStyles } from '@stufftr/ui/web';
import { html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { WIKI_ARTICLE_FIELD, wikiArticleInput } from '../wikiArticleField';
import { wikiPageStyles } from './wikiPageStyles';

@customElement('str-wiki-article')
export class StrWikiArticle extends StrElement {
  static override styles = [...strStyles, wikiPageStyles];

  @property({ attribute: false }) value: unknown;
  @property({ attribute: false }) field?: PostField;

  override render() {
    return html`<div class="wiki-prose" part="article">
      <str-markdown-view .value=${this.value} .field=${this.field}></str-markdown-view>
    </div>`;
  }
}

registerField({
  ...markdownPlugin,
  ...WIKI_ARTICLE_FIELD,
  input: wikiArticleInput(markdownPlugin.input),
  inputTagName: 'str-markdown-input',
  viewTagName: 'str-wiki-article',
});

declare global {
  interface HTMLElementTagNameMap {
    'str-wiki-article': StrWikiArticle;
  }
}
