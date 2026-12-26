import { type StrComponent, strComponent } from '@stufftr/ui/react';
import type { StrComposeLinked as StrComposeLinkedElement } from '@stufftr/web/render';
import { withRegistry } from './registry';

/** A form for a post linked to another */
export const StrComposeLinked: StrComponent<StrComposeLinkedElement> =
  strComponent<StrComposeLinkedElement>(
    'str-compose-linked',
    withRegistry(() => import('@stufftr/web/render'))
  );
