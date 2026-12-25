/** <str-post-feed>'s reactions: publishing one, with the feed's status messages */

import { publishReaction } from '@stufftr/posts';

type ReactionRun = Parameters<typeof publishReaction>[0];
type Published = Awaited<ReturnType<typeof publishReaction>>;

/** What the feed shows while and after a reaction is published */
export interface ReactionUi {
  pending: (key: string | undefined) => void;
  status: (message: string, tone?: 'info' | 'error') => void;
  error: (message: string) => void;
  published: (result: Published) => void;
}

/** Publishes a reaction to a post of the feed */
export async function reactInFeed(run: ReactionRun, ui: ReactionUi): Promise<void> {
  const { event, reaction } = run;
  ui.pending(`${event.id}:${reaction}`);
  ui.status(`Publishing ${reaction} reaction...`);
  try {
    ui.published(await publishReaction(run));
    ui.status(`Published ${reaction} reaction.`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to publish reaction.';
    ui.error(message);
    ui.status(message, 'error');
  } finally {
    ui.pending(undefined);
  }
}
