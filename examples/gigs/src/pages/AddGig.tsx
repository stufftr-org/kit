/**
 * Adding a gig: its form, filled in by hand or with AI ("Fill with AI" reads the poster in the form
 * and a post's text, and finds the venue and the artists' pages), or a draft from the outbox
 */

import { AI_FILL_ACTION, DEFAULT_AI_FILL_MESSAGES } from '@stufftr/ai';
import '../lib/aiProviders';
import { browserOutbox } from '@stufftr/local/browser';
import type { ParsedFormJson } from '@stufftr/plugins/formJson';
import type { FormJsonSuggestion } from '@stufftr/plugins/types';
import { type OpenedDraft, postValues } from '@stufftr/posts';
import { isDryRun } from '@stufftr/signer';
import { addFilesToComposer, openComposerItem, openDraft } from '@stufftr/web';
import type { StrPost } from '@stufftr/web/post';
import type { StateChangeDetail } from '@stufftr/web/render';
import { Fragment, useEffect, useRef, useState } from 'react';
import { addressOf } from '../lib/draft';
import { GIG_MANIFEST } from '../lib/manifests';
import { onGigShare } from '../lib/pwa';
import { eventLink } from '../lib/routes';
import { type AddGigMessages, DEFAULT_ADD_GIG_MESSAGES } from './addGigMessages';
import { Duplicates, PageUpdates } from './gigHints';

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

type Published = CustomEvent<
  { events: { kind: number; pubkey: string; tags: string[][] }[] } | undefined
>;
const EMPTY_FORM = {};

export function AddGig({
  draftId,
  messages,
}: {
  draftId?: string;
  messages?: Partial<AddGigMessages>;
}) {
  const m: AddGigMessages = { ...DEFAULT_ADD_GIG_MESSAGES, ...messages };
  const saved = useSavedDraft(draftId);
  const composer = useRef<StrPost>(null);
  const [values, setValues] = useState<Record<string, unknown>>(EMPTY_FORM);
  const [updates, setUpdates] = useState<readonly FormJsonSuggestion[]>([]);
  const [published, setPublished] = useState<string>();

  // Shared from another app: the poster goes into the form, the text to the AI
  useEffect(
    () =>
      onGigShare(async ({ text, poster }) => {
        const post = composer.current;
        if (!post) return;
        const inForm = !!poster && (await addFilesToComposer(post, [poster]));
        await openComposerItem(post, AI_FILL_ACTION, { text, image: inForm ? undefined : poster });
      }),
    []
  );

  // Only the gig's own values: a page's form opened inside it fires the event too
  const onStateChange = (e: CustomEvent<StateChangeDetail>) => {
    const from = e.composedPath()[0] as Node | undefined;
    if (e.detail.scope || from?.getRootNode() !== composer.current?.shadowRoot) return;
    setValues(postValues(e.detail.state));
  };
  const onFilled = ({ detail }: CustomEvent<ParsedFormJson>) => {
    setUpdates(detail.suggestions.performers ?? []);
    // With a time it's a timed event, whatever format the AI chose
    const start = (detail.formData.when as { start?: string } | undefined)?.start ?? '';
    if (/T\d\d:\d\d/.test(start) && composer.current) composer.current.format = 'timed';
  };
  const onPublished = ({ detail }: Published) => {
    const event = detail?.events[0];
    setPublished(event && addressOf(event));
  };

  return (
    <>
      <h2>{m.heading}</h2>
      <p className="str-hint">{m.hint}</p>
      <div className="fill-row">
        <button
          type="button"
          className="str-button str-tonal"
          onClick={() =>
            composer.current && void openComposerItem(composer.current, AI_FILL_ACTION)
          }
        >
          {DEFAULT_AI_FILL_MESSAGES.label}
        </button>
      </div>
      {/* Another draft: a new form */}
      <Fragment key={saved?.draftId}>
        <str-post
          ref={composer}
          mode="compose"
          postType={GIG_MANIFEST.id}
          values={saved?.prefill ?? EMPTY_FORM}
          draftId={saved?.draftId}
          aiDraft={saved?.aiDraft}
          drafts
          schedule
          uploadLater
          onstr-state-change={onStateChange}
          onstr-ai-filled={onFilled}
          onstr-post-published={onPublished}
        />
      </Fragment>
      <Duplicates values={values} />
      <PageUpdates suggestions={updates} />
      {published && (
        <p className="str-hint" role="status">
          {isDryRun() ? m.publishedInTestMode : m.published}{' '}
          <a href={eventLink(published)}>{m.openGig}</a>
        </p>
      )}
    </>
  );
}
