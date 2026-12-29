/**
 * <str-keep-prompt>: asks the user before their values are first kept outside this device (#713),
 * once per page: one value is said in a sentence (where it goes and who can read it, a community by
 * its group: "members of <group> will see this"), several are listed with a switch each, like a
 * signer's grouped permissions; "Keep it there" (or "Keep as chosen") and "Only on this device".
 * Before "Use for all
 * apps" it also says what each shared setting written holds. It shows `.question` (plain data) and
 * fires `str-keep-answer` with the answer (per value by key, or none: closed), then clears it; removed while asking, it answers none.
 * The page's prompt is wired to it elsewhere (`ensureKeepPrompt` of `@stufftr/local/web/keep`).
 * Built on `<str-confirm-dialog>`; `.messages` (`KeepPromptMessages`) overrides its text.
 */

import { html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import './confirmDialog';
import './keptData';
import {
  DEFAULT_KEEP_PROMPT_MESSAGES,
  type KeepPromptMessages,
  type KeepPromptReach,
} from './keepPromptMessages';
import type { KeptDataItem } from './keptData';
import { StrElement } from './strElement';
import { strStyles } from './styles';

export {
  DEFAULT_KEEP_PROMPT_MESSAGES,
  type KeepPromptMessages,
  type KeepPromptReach,
} from './keepPromptMessages';

/** One value asked about: where it would go */
export interface KeepPromptValue {
  key: string;
  reach: KeepPromptReach;
  /** Whom it shares with: a community's group */
  group?: string;
  /** What it is, for the user (e.g. "Your theme") */
  label?: string;
  /** The shared settings it writes, each with what it holds */
  settings?: readonly { description: string }[];
}

/** The question: keeping a page's values there for the first time */
export interface KeepPromptQuestion {
  kind: 'consent';
  /** Whose values: the page's name */
  label?: string;
  values: readonly KeepPromptValue[];
}

/** `target`: keep it there; `device`: on this device only */
export type KeepPromptAnswer = 'target' | 'device';

/** The answer: per value (by key), or one for all */
export type KeepPromptReply = KeepPromptAnswer | Readonly<Record<string, KeepPromptAnswer>>;

/** The question's text: its heading, message and the two answers */
export function keepQuestionText(question: KeepPromptQuestion, m: KeepPromptMessages) {
  const [one, ...more] = question.values;
  if (!one || more.length > 0) {
    return {
      heading: m.severalHeading,
      message: m.several(question.label ?? m.something),
      there: m.keepChosen,
      here: m.allHere,
    };
  }
  const where = m.where[one.reach](one.label ?? question.label ?? m.something, one.group);
  const settings = one.settings?.map((setting) => setting.description) ?? [];
  return {
    heading: m.heading,
    message: settings.length > 0 ? `${where} ${m.settings(settings)}` : where,
    there: m.keepThere,
    here: m.keepHere,
  };
}

/** The same answer for each value */
const allAs = (
  question: KeepPromptQuestion,
  answer: KeepPromptAnswer
): Record<string, KeepPromptAnswer> =>
  Object.fromEntries(question.values.map((value) => [value.key, answer]));

@customElement('str-keep-prompt')
export class StrKeepPrompt extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) messages?: Partial<KeepPromptMessages>;
  /** The question shown; none: nothing shown */
  @property({ attribute: false }) question?: KeepPromptQuestion;
  /** The values switched off (only on this device) in a question about several */
  @state() _off = new Set<string>();

  get _m(): KeepPromptMessages {
    return { ...DEFAULT_KEEP_PROMPT_MESSAGES, ...this.messages };
  }

  override disconnectedCallback(): void {
    if (this.question) this._answer(undefined);
    super.disconnectedCallback();
  }

  override willUpdate(changed: Map<string, unknown>): void {
    if (changed.has('question')) this._off = new Set();
  }

  /** The answer of "Keep it there": each value as switched (there for one) */
  _there(question: KeepPromptQuestion): KeepPromptReply {
    return Object.fromEntries(
      question.values.map((value) => [value.key, this._off.has(value.key) ? 'device' : 'target'])
    );
  }

  _answer(answer: KeepPromptReply | undefined): void {
    this.question = undefined;
    this.dispatchEvent(
      new CustomEvent('str-keep-answer', { detail: { answer }, bubbles: true, composed: true })
    );
  }

  override render() {
    const question = this.question;
    if (!question) return nothing;
    const text = keepQuestionText(question, this._m);
    const listed = question.values.length > 1;
    const items: KeptDataItem[] = listed
      ? question.values.map((value) => ({
          key: value.key,
          ...(value.label ? { label: value.label } : {}),
          on: !this._off.has(value.key),
          reach: value.reach,
          ...(value.group ? { group: value.group } : {}),
        }))
      : [];
    const here = allAs(question, 'device');
    return html`<str-confirm-dialog
      .open=${true}
      heading=${text.heading}
      message=${text.message}
      confirm-label=${text.there}
      cancel-label=${text.here}
      @str-confirm=${() => this._answer(this._there(question))}
      @str-cancel=${(e: CustomEvent<{ button?: boolean }>) =>
        // "Only on this device" keeps the choice; Close or Escape answers nothing: kept on this
        // device for now, asked again later (Q30 on #713)
        this._answer(e.detail?.button ? here : undefined)}
      >${
        listed
          ? html`<str-kept-data
              .messages=${this._m.list}
              .items=${items}
              @str-kept-change=${(e: CustomEvent<{ key: string; on: boolean }>) => {
                e.stopPropagation();
                const off = new Set(this._off);
                if (e.detail.on) off.delete(e.detail.key);
                else off.add(e.detail.key);
                this._off = off;
              }}
            ></str-kept-data>`
          : nothing
      }</str-confirm-dialog
    >`;
  }
}

declare global {
  interface HTMLElementEventMap {
    'str-keep-answer': CustomEvent<{ answer?: KeepPromptReply }>;
  }
  interface HTMLElementTagNameMap {
    'str-keep-prompt': StrKeepPrompt;
  }
}
