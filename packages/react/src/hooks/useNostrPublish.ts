/**
 * @stufftr/react - useNostrPublish hook
 *
 * Publishes a post of a manifest the way `<str-post>` does (`publishPost` of `@stufftr/posts`):
 * the values checked, mapped into events under the post's d tag (an edit's, else its template's),
 * with the plugins' tags, within the post's `output` and the kind publishers' checks, the
 * manifest's actions before and after, then the signer.
 */

import { STANDARD_KIND1_POST_MANIFEST } from '@stufftr/manifest/standardPost';
import type { FormData, NostrPostManifest } from '@stufftr/manifest/types';
import { type PublishRefusal, type PublishRequest, publishPost } from '@stufftr/posts';
import { useCallback, useRef, useState } from 'react';
import type { SignedEvent } from '../signer';

/** What publishing takes beside the manifest and the values (see `PublishRequest`) */
export type NostrPublishRequest = Omit<PublishRequest, 'post' | 'values'>;

export interface UseNostrPublishOptions extends NostrPublishRequest {
  manifest?: NostrPostManifest;
  /** Relays to publish to. Default: the user's relays plus defaults (see getPublishRelays) */
  relays?: string[];
  onSuccess?: (events: SignedEvent[]) => void;
  onError?: (error: Error) => void;
}

export interface UseNostrPublishReturn {
  /** Publishes the values; `more` overrides the hook's options for this post (e.g. `dTag`) */
  publish: (formData: FormData, more?: NostrPublishRequest) => Promise<SignedEvent[]>;
  publishContent: (content: string) => Promise<SignedEvent>;
  isPublishing: boolean;
  error: string | null;
  /** Why the last values couldn't be published: field errors by id, and one for the post */
  refusal: PublishRefusal | null;
}

/** A refusal as one message: the post's, else its field errors */
export const refusalMessage = (refusal: PublishRefusal): string =>
  refusal.message ?? (Object.values(refusal.errors).join(', ') || 'The post was refused');

/** The request `publishPost` gets from the hook's options and one publish's values */
export function publishRequestOf(
  options: UseNostrPublishOptions,
  formData: FormData,
  more: NostrPublishRequest = {}
): PublishRequest {
  const {
    manifest = STANDARD_KIND1_POST_MANIFEST,
    onSuccess: _onSuccess,
    onError: _onError,
    ...request
  } = options;
  return { ...request, ...more, post: manifest, values: formData };
}

/**
 * Hook for publishing Nostr events. A refused post (a field's error, outside its output, a kind
 * publisher's check) throws an error with the refusal in its `refusal`, also in the hook's state
 *
 * @example
 * ```tsx
 * function Composer() {
 *   const { publishContent, isPublishing } = useNostrPublish();
 *   const [content, setContent] = useState('');
 *
 *   const handleSubmit = async () => {
 *     await publishContent(content);
 *     setContent('');
 *   };
 *
 *   return (
 *     <div>
 *       <textarea value={content} onChange={e => setContent(e.target.value)} />
 *       <button onClick={handleSubmit} disabled={isPublishing}>
 *         {isPublishing ? 'Publishing...' : 'Post'}
 *       </button>
 *     </div>
 *   );
 * }
 * ```
 */
export function useNostrPublish(options: UseNostrPublishOptions = {}): UseNostrPublishReturn {
  // The latest options, so `publish` stays the same function across renders
  const latest = useRef(options);
  latest.current = options;

  const [isPublishing, setIsPublishing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<PublishRefusal | null>(null);

  const publish = useCallback(
    async (formData: FormData, more?: NostrPublishRequest): Promise<SignedEvent[]> => {
      const { onSuccess, onError } = latest.current;
      setIsPublishing(true);
      setError(null);
      setRefusal(null);

      try {
        const outcome = await publishPost(publishRequestOf(latest.current, formData, more));
        if ('refused' in outcome) {
          setRefusal(outcome.refused);
          throw Object.assign(new Error(refusalMessage(outcome.refused)), {
            refusal: outcome.refused,
          });
        }
        onSuccess?.(outcome.events);
        return outcome.events;
      } catch (err) {
        const errorObj = err instanceof Error ? err : new Error('Unknown error');
        setError(errorObj.message);
        onError?.(errorObj);
        throw errorObj;
      } finally {
        setIsPublishing(false);
      }
    },
    []
  );

  const publishContent = useCallback(
    async (content: string): Promise<SignedEvent> => {
      const [event] = await publish({ content });
      if (!event) throw new Error('Nothing was published');
      return event;
    },
    [publish]
  );

  return {
    publish,
    publishContent,
    isPublishing,
    error,
    refusal,
  };
}
