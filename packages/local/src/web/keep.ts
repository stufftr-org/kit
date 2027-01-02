/**
 * @stufftr/local/web/keep - Keeping values wired to `@stufftr/ui`'s elements, which take plain
 * data and fire events (#691):
 * - `ensureKeepPrompt()`: the page's prompt (`setKeepPrompt`) shown in a `<str-keep-prompt>`, one
 *   question at a time; one already on the page is used, else one is added.
 * - `<str-kept-settings>`: `<str-kept-data>` with the user's choices (`keepChoices`), a switch
 *   moving the value (`setKeepChoice`).
 * - The theme editor's keeping (`setThemeKeeping`), connected when this module loads: its `keep`
 *   reads back, writes and shares ("Use for all apps") through the user's choices, and its presets
 *   by address are read from relays (`fetchTheme`).
 */

import { parseTheme, type StrTheme, themeJson } from '@stufftr/ui';
import { StrElement, strStyles } from '@stufftr/ui/web';
import '@stufftr/ui/web/keep-prompt';
import type { StrKeepPrompt } from '@stufftr/ui/web/keep-prompt';
import '@stufftr/ui/web/kept-data';
import type { KeptDataItem, KeptDataMessages } from '@stufftr/ui/web/kept-data';
import { setThemeKeeping } from '@stufftr/ui/web/theme-keeping';
import { html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { DEVICE_KEEPER, keeperOf, onKeepersChange } from '../keep';
import { type KeepChoice, keepChoices, onKeepChoicesChange } from '../keepChoices';
import { hasKeepPrompt, type KeepQuestion, type KeepReply, setKeepPrompt } from '../keepQuestion';
import { keepReach } from '../keepTargets';
import { setKeepChoice, writeKeptValue } from '../keptValues';
import { type KeptTheme, readKeptTheme, registerThemeSettings, shareKeptTheme } from '../themeKeep';
import { fetchTheme } from '../themes';

/** Asks each question in `element`, after those asked before; returns the unregister */
export function keepPromptIn(element: StrKeepPrompt): () => void {
  const queue: { question: KeepQuestion; answer: (answer?: KeepReply) => void }[] = [];
  const next = () => {
    element.question = queue[0]?.question;
  };
  const answered = (e: Event) => {
    queue.shift()?.answer((e as CustomEvent<{ answer?: KeepReply }>).detail.answer);
    next();
  };
  element.addEventListener('str-keep-answer', answered);
  const stop = setKeepPrompt(
    (question) =>
      new Promise((answer) => {
        if (!element.isConnected) {
          answer(undefined);
          return;
        }
        queue.push({ question, answer });
        if (queue.length === 1) next();
      })
  );
  return () => {
    stop();
    element.removeEventListener('str-keep-answer', answered);
    for (const asking of queue.splice(0)) asking.answer(undefined);
  };
}

/** The prompt `ensureKeepPrompt` registered, while its element is on the page */
let pagePrompt: { element: StrKeepPrompt; stop: () => void } | undefined;

/**
 * The page's prompt: a `<str-keep-prompt>` on it, else one added (when there is a page); a prompt
 * the app registered itself (`setKeepPrompt`) stays
 */
export function ensureKeepPrompt(): void {
  if (pagePrompt?.element.isConnected) return;
  pagePrompt?.stop();
  pagePrompt = undefined;
  if (hasKeepPrompt() || typeof document === 'undefined' || !document.body) return;
  const element =
    document.querySelector('str-keep-prompt') ?? document.createElement('str-keep-prompt');
  if (!element.isConnected) document.body.append(element);
  pagePrompt = { element, stop: keepPromptIn(element) };
}

/** A choice as `<str-kept-data>` shows it */
export const keptDataItem = (choice: KeepChoice): KeptDataItem => ({
  key: choice.key,
  ...(choice.label ? { label: choice.label } : {}),
  on: choice.keep === 'target',
  reach: keepReach(choice.target),
  ...(choice.group ? { group: choice.group } : {}),
});

/** `<str-kept-data>` with the user's choices; switching one moves its value */
@customElement('str-kept-settings')
export class StrKeptSettings extends StrElement {
  static override styles = [...strStyles];

  @property({ attribute: false }) messages?: Partial<KeptDataMessages>;

  @state() _items: KeptDataItem[] = [];
  @state() _error?: string;
  _stop?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this._items = keepChoices().map(keptDataItem);
    this._stop = onKeepChoicesChange(() => {
      this._items = keepChoices().map(keptDataItem);
    });
  }

  override disconnectedCallback(): void {
    this._stop?.();
    this._stop = undefined;
    super.disconnectedCallback();
  }

  async _change(e: CustomEvent<{ key: string; on: boolean }>): Promise<void> {
    const changed = await setKeepChoice(e.detail.key, e.detail.on ? 'target' : 'device');
    this._error = changed.success ? undefined : changed.error.message;
    this._items = keepChoices().map(keptDataItem);
  }

  override render() {
    return html`<str-kept-data
      exportparts="content, label, hint, error"
      .items=${this._items}
      .messages=${this.messages}
      .error=${this._error}
      @str-kept-change=${(e: CustomEvent<{ key: string; on: boolean }>) => void this._change(e)}
    ></str-kept-data>`;
  }
}

/** A keeper registered later: waits for it, so a theme kept there is read once it is */
const keeperReady = (target: string): Promise<void> =>
  keeperOf(target)
    ? Promise.resolve()
    : new Promise((resolve) => {
        const stop = onKeepersChange(() => {
          if (!keeperOf(target)) return;
          stop();
          resolve();
        });
      });

/** The theme as the JSON it is kept as */
const asKept = (theme: StrTheme): KeptTheme => JSON.parse(themeJson(theme)) as KeptTheme;

// The keys "Use for all apps" writes to the shared settings, and the theme editor's keeping
registerThemeSettings();
setThemeKeeping({
  read: async (target, key) => {
    await keeperReady(target);
    const read = await readKeptTheme(target, key);
    if (!read.success) return { error: read.error };
    return { theme: read.data === undefined ? undefined : parseTheme(read.data) };
  },
  write: async (target, key, theme, label, { quiet = false } = {}) => {
    if (target !== DEVICE_KEEPER && !quiet) ensureKeepPrompt();
    const written = await writeKeptValue(target, key, asKept(theme), { label, quiet });
    return written.success ? undefined : written.error;
  },
  explicit: (target) => keeperOf(target)?.explicit === true,
  share: async (target, key, theme, label) => {
    ensureKeepPrompt();
    const shared = await shareKeptTheme(target, key, asKept(theme), { label });
    if (!shared.success) return { error: shared.error };
    return { where: shared.data === DEVICE_KEEPER ? 'here' : 'all' };
  },
  published: (src) => fetchTheme(src),
});

declare global {
  interface HTMLElementTagNameMap {
    'str-kept-settings': StrKeptSettings;
  }
}
