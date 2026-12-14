/**
 * Adding a gig: the post's text and poster, read by AI (Claude or Gemini with the user's key, or any AI
 * through a copied prompt), checked as a preview and corrected in the composer before publishing;
 * or the empty form, filled in by hand.
 */

import { DEFAULT_AI_FILL_MESSAGES } from '@stufftr/ai';
import { browserOutbox } from '@stufftr/local/browser';
import { findJsonObject } from '@stufftr/manifest/formJson';
import type { OpenedDraft } from '@stufftr/posts';
import { openDraft } from '@stufftr/web';
import { useEffect, useRef, useState } from 'react';
import { type GigDraft, gigPrompt, loadGigPlugins, readAnswer } from '../lib/ai';
import { AI_PROVIDERS, aiProvider } from '../lib/aiProviders';
import { type SuggestedLink, suggestedLinks } from '../lib/links';
import { onGigShare } from '../lib/pwa';
import { store } from '../lib/store';
import { type AddGigMessages, DEFAULT_ADD_GIG_MESSAGES } from './addGigMessages';
import { DraftReview } from './DraftReview';
import { SuggestedLinks } from './SuggestedLinks';

const messageOf = (error: unknown) => (error as Error | undefined)?.message ?? String(error);

/** The prompt to copy to any AI, with a copy button */
function PromptCopy({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied('Copied: paste it into any AI.');
    } catch {
      textarea.current?.select();
      setCopied("Couldn't copy: it's selected, copy it with Ctrl+C or ⌘C.");
    }
  };
  return (
    <details>
      <summary>No key? Use any AI</summary>
      <p className="str-hint">
        Copy this prompt to any AI (with the poster, if you have one), then paste its answer below.
      </p>
      {/* Clicking the prompt selects it all, for copying by hand where the clipboard is blocked */}
      <textarea
        className="str-input"
        ref={textarea}
        rows={6}
        readOnly
        value={prompt}
        onFocus={(e) => e.target.select()}
      />
      <div className="row">
        <button type="button" className="str-button" onClick={copy}>
          Copy prompt
        </button>
        <span className="str-hint" role="status">
          {copied}
        </span>
      </div>
    </details>
  );
}

/** What the page shows after step 2: links to confirm, or the draft (none: the empty form) */
type Next =
  | { step: 'links'; answer: string; suggestions: SuggestedLink[] }
  | { step: 'review'; draft?: GigDraft; id: number };

/** Poster file picker with thumbnail preview, filename, remove button, and picture toggle (#563, #565) */
function PosterPicker({
  poster,
  useAsPicture,
  messages,
  onPick,
  onUseAsPicture,
}: {
  poster?: File;
  useAsPicture: boolean;
  messages: AddGigMessages;
  onPick: (file: File | undefined) => void;
  onUseAsPicture: (use: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string>();
  useEffect(() => {
    if (!poster) {
      setPreviewUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(poster);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [poster]);
  return (
    <div className="poster-picker">
      <label>
        {messages.poster}{' '}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={(e) => onPick(e.target.files?.[0])}
        />
      </label>
      {poster && (
        <div className="poster-preview">
          {previewUrl && <img src={previewUrl} alt={poster.name} />}
          <div className="poster-meta">
            <span>{poster.name}</span>
            <label>
              <input
                type="checkbox"
                checked={useAsPicture}
                onChange={(e) => onUseAsPicture(e.target.checked)}
              />{' '}
              {messages.useAsPicture}
            </label>
            <button
              type="button"
              className="str-button str-text str-small"
              onClick={() => {
                onPick(undefined);
                if (inputRef.current) inputRef.current.value = '';
              }}
            >
              {messages.remove}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatusBlock({
  busy,
  busyLabel,
  status,
  error,
}: {
  busy: boolean;
  busyLabel: string;
  status: string;
  error: string;
}) {
  return (
    <>
      {busy && (
        <div className="str-loading" role="status" aria-live="polite">
          {status || busyLabel}
        </div>
      )}
      {!busy && status && (
        <p className="str-hint" role="status">
          {status}
        </p>
      )}
      {error && (
        <div className="str-message str-error" role="alert">
          {error}
        </div>
      )}
    </>
  );
}

/** A draft from the outbox, opened for the composer */
const useSavedDraft = (draftId: string | undefined) => {
  const [saved, setSaved] = useState<OpenedDraft>();
  useEffect(() => {
    if (!draftId) return;
    void browserOutbox()
      .list()
      .then((items) => items.find((i) => i.id === draftId))
      .then((item) => (item ? openDraft(item) : undefined))
      .then(setSaved);
  }, [draftId]);
  return saved;
};

export function AddGig({
  draftId,
  messages: messageOverrides,
}: {
  draftId?: string;
  messages?: Partial<AddGigMessages>;
}) {
  const m: AddGigMessages = { ...DEFAULT_ADD_GIG_MESSAGES, ...messageOverrides };
  const saved = useSavedDraft(draftId);
  const [text, setText] = useState('');
  const [poster, setPoster] = useState<File>();
  const [usePosterAsPicture, setUsePosterAsPicture] = useState(true);
  const [provider, setProvider] = useState(() => aiProvider(store.get('gigs:ai-provider')));
  const [apiKey, setApiKey] = useState(() => store.get(provider.storeKey) ?? '');
  const [rememberKey, setRememberKey] = useState(() => Boolean(store.get(provider.storeKey)));
  const [suggestLinks, setSuggestLinks] = useState(() => store.get('gigs:suggest-links') !== '0');
  const [answer, setAnswer] = useState('');
  const [status, setStatus] = useState('');
  const [statusError, setStatusError] = useState('');
  const [askStatus, setAskStatus] = useState('');
  const [askError, setAskError] = useState('');
  // Reading an answer takes a while (link checks, OpenStreetMap, artist pages): one at a time
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<Next>();
  const nextRef = useRef<HTMLDivElement>(null);
  // The prompt's schema comes from the form's plugins
  const [pluginsLoaded, setPluginsLoaded] = useState(false);
  useEffect(() => {
    void loadGigPlugins().then(() => setPluginsLoaded(true));
  }, []);
  // Shared from another app (the installed app's share target): its text and poster
  useEffect(
    () =>
      onGigShare((share) => {
        setText(share.text);
        if (share.poster) setPoster(share.poster);
      }),
    []
  );

  const review = (draft?: GigDraft) => {
    setNext({ step: 'review', draft, id: Date.now() });
    requestAnimationFrame(() =>
      nextRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };

  const whileBusy = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setStatusError('');
    try {
      await work();
    } catch (error) {
      setStatus('');
      setStatusError(m.readFailed(messageOf(error)));
    } finally {
      setBusy(false);
    }
  };

  const showDraft = (answerText: string, confirmed: string[]) =>
    whileBusy(async () => {
      setStatus(m.readingAnswer);
      const draft = await readAnswer(answerText, { text, hasPoster: Boolean(poster), confirmed });
      setStatus('');
      review(draft);
    });

  // Links the post doesn't have, suggested by the AI, are offered to confirm before the preview
  const preview = async (answerText: string) => {
    setNext(undefined);
    setStatusError('');
    const json = findJsonObject(answerText);
    if (!json.success) return setStatusError(m.readFailed(json.error.message));
    let suggestions: SuggestedLink[] = [];
    await whileBusy(async () => {
      setStatus(m.checkingLinks);
      suggestions = await suggestedLinks(json.data, text, Boolean(poster));
      setStatus('');
    });
    if (!suggestions.length) return showDraft(answerText, []);
    setNext({ step: 'links', answer: answerText, suggestions });
    requestAnimationFrame(() =>
      nextRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    );
  };

  const ask = async () => {
    if (asking || busy) return;
    const key = apiKey.trim();
    setAskError('');
    if (!key) return setAskError(m.missingApiKey);
    store.set(provider.storeKey, rememberKey ? key : null);
    setAsking(true);
    setAskStatus(m.asking(provider.name));
    try {
      const reply = await provider.ask({
        apiKey: key,
        text,
        poster,
        suggestLinks,
        onStatus: setAskStatus,
      });
      setAnswer(reply);
      setAskStatus(m.askDone);
      setAsking(false);
      await preview(reply);
    } catch (error) {
      setAskStatus('');
      setAskError(`${provider.name}: ${messageOf(error)}`);
    } finally {
      setAsking(false);
    }
  };

  // Each AI has its own key; the choice is remembered
  const chooseProvider = (id: string) => {
    const chosen = aiProvider(id);
    store.set('gigs:ai-provider', chosen.id);
    setProvider(chosen);
    setApiKey(store.get(chosen.storeKey) ?? '');
    setRememberKey(Boolean(store.get(chosen.storeKey)));
  };

  return (
    <>
      <h2>Add a gig</h2>
      <p className="str-hint">
        Have AI read a post about it, or{' '}
        <button type="button" className="str-button str-text" onClick={() => review()}>
          fill in the form yourself
        </button>
      </p>
      <section className="step str-card str-outlined">
        <h3>1. The post</h3>
        <p className="str-hint">
          Copy the text of the post (Facebook, Instagram, a website) and save its poster.
        </p>
        <textarea
          className="str-input"
          rows={6}
          placeholder="Paste the post's text"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <PosterPicker
          poster={poster}
          useAsPicture={usePosterAsPicture}
          messages={m}
          onPick={setPoster}
          onUseAsPicture={setUsePosterAsPicture}
        />
      </section>
      <section className="step str-card str-outlined">
        <h3>2. Read it with AI</h3>
        <div className="row">
          <label>
            AI{' '}
            <select
              className="str-input"
              value={provider.id}
              onChange={(e) => chooseProvider(e.target.value)}
            >
              {AI_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <a href={provider.keyUrl} target="_blank" rel="noreferrer">
              {provider.keyLabel}
            </a>{' '}
            <input
              className="str-input"
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={rememberKey}
              onChange={(e) => setRememberKey(e.target.checked)}
            />{' '}
            Remember in this browser
          </label>
          <button
            type="button"
            className="str-button str-filled"
            disabled={asking || busy}
            aria-busy={asking}
            onClick={ask}
          >
            {asking ? m.asking(provider.name) : m.ask(provider.name)}
          </button>
        </div>
        <StatusBlock
          busy={asking}
          busyLabel={m.asking(provider.name)}
          status={askStatus}
          error={askError}
        />
        {provider.note && <p className="str-hint">{provider.note}</p>}
        <details className="str-hint">
          <summary>{DEFAULT_AI_FILL_MESSAGES.keyHelp}</summary>
          <ol>
            {(provider.keySteps ?? [provider.keyUrl]).map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>{DEFAULT_AI_FILL_MESSAGES.keyHelpSafety(provider.name)}</p>
        </details>
        <p className="str-hint">
          Using ChatGPT or another AI? Copy the prompt below into it and paste its answer back: the
          answer is checked the same way.
        </p>
        {pluginsLoaded && <PromptCopy prompt={gigPrompt(text, { suggestLinks })} />}
        <label>
          <input
            type="checkbox"
            checked={suggestLinks}
            onChange={(e) => {
              setSuggestLinks(e.target.checked);
              store.set('gigs:suggest-links', e.target.checked ? '1' : '0');
            }}
          />{' '}
          Let the AI suggest performers' links the post doesn't have (you confirm them)
        </label>
        <textarea
          className="str-input"
          rows={6}
          placeholder="The AI's answer (JSON)"
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
        />
        <div className="row">
          <button
            type="button"
            className="str-button str-filled"
            disabled={busy || asking}
            aria-busy={busy}
            onClick={() => preview(answer)}
          >
            {busy ? m.reading : m.preview}
          </button>
        </div>
        <StatusBlock busy={busy} busyLabel={m.reading} status={status} error={statusError} />
      </section>
      <div ref={nextRef}>
        {next?.step === 'links' && (
          <SuggestedLinks
            suggestions={next.suggestions}
            busy={busy}
            status={status}
            onContinue={(confirmed) => showDraft(next.answer, confirmed)}
          />
        )}
        {next?.step === 'review' && (
          <DraftReview
            key={next.id}
            draft={next.draft}
            poster={usePosterAsPicture ? poster : undefined}
          />
        )}
        {saved && !next && <DraftReview key={saved.draftId} saved={saved} />}
      </div>
    </>
  );
}
