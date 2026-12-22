'use client';

import { type SignedEvent, StrPost } from '@stufftr/react';
import type { WikiEvent } from '@stufftr/wiki';
import type { PreviewType } from '../previewPost';

/** A page version shown by `StrPost` with the manifest as written (#698, Q20) */
export function WikiPostView({ type, shown }: { type: PreviewType; shown: WikiEvent }) {
  return (
    <StrPost mode="view" {...type} events={[shown as SignedEvent]} shown={shown as SignedEvent} />
  );
}
