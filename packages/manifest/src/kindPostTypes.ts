/**
 * @stufftr/manifest/kindPostTypes - The post type of each standard kind (#698, Q14): every event
 * is drawn by `StrPost` from a spec, also one whose author named no post type. A package registers
 * its kinds' envelopes (`registerKindPostType`: the article for 30023, the calendar event for 31922
 * and 31923, the standard wiki page for 30818); kind 1 is the standard post. An unknown kind gets
 * a generic post type built for it (`genericPostEnvelope`): its text and its topics.
 */

import { ENVELOPE_SCHEMA_ID, type Envelope } from './envelope';
import { registerEnvelope, registeredEnvelope } from './envelopeRegistry';
import { STANDARD_KIND1_POST_ENVELOPE } from './standardPost';

const byKind = new Map<number, Envelope>([[1, STANDARD_KIND1_POST_ENVELOPE]]);

type Props = Record<string, unknown>;

const kindsIn = (list: unknown): number[] =>
  Array.isArray(list)
    ? list.flatMap((item) => {
        const { kind, kinds } = (item ?? {}) as { kind?: unknown; kinds?: unknown };
        return [kind, ...(Array.isArray(kinds) ? kinds : [])].filter(
          (k): k is number => typeof k === 'number'
        );
      })
    : [];

/** The kinds an envelope's post publishes: its formats' kinds, else its fields' `mapTo` kinds */
export function envelopeKinds(envelope: Envelope): number[] {
  const spec = envelope.body[0]?.spec;
  const elements = Object.values(spec?.elements ?? {}) as { props?: Props }[];
  const root = spec?.root ? (spec.elements[spec.root] as { props?: Props } | undefined) : undefined;
  const formats = kindsIn(root?.props?.publishFormats);
  const kinds = formats.length > 0 ? formats : elements.flatMap((e) => kindsIn(e.props?.mapTo));
  return [...new Set(kinds)];
}

/**
 * Makes an envelope the post type of events of these kinds (default: the kinds it publishes)
 * whose author named none; it is also registered by its id
 */
export function registerKindPostType(
  envelope: Envelope,
  kinds: readonly number[] = envelopeKinds(envelope)
): void {
  for (const kind of kinds) byKind.set(kind, envelope);
  if (!registeredEnvelope(envelope.id)) registerEnvelope(envelope);
}

/** The id of the generic post type of a kind */
export const genericPostId = (kind: number): string => `kind-${kind}-generic`;

/** A kind's generic post type: its text (`content`) and its topics (`t` tags), as published */
export function genericPostEnvelope(kind: number): Envelope {
  return {
    $schema: ENVELOPE_SCHEMA_ID,
    id: genericPostId(kind),
    version: '1.0.0',
    metadata: {
      name: `Kind ${kind}`,
      description: `Any event of kind ${kind}: its text and topics, where no post type knows more`,
    },
    body: [
      {
        format: 'json-render@0.24',
        spec: {
          root: 'post',
          elements: {
            post: {
              type: 'StrPost',
              props: {
                publishFormats: [{ id: `kind${kind}`, label: `Kind ${kind}`, kinds: [kind] }],
                linkManifest: false,
              },
              children: ['content', 'topics'],
            },
            content: {
              type: 'StrTextarea',
              props: { label: 'Text', type: 'string', mapTo: [{ kind, target: 'content' }] },
              children: [],
            },
            topics: {
              type: 'StrHashtag',
              props: {
                label: 'Topics',
                type: 'string[]',
                mapTo: [{ kind, target: 'tag', tagName: 't' }],
              },
              children: [],
            },
          },
        },
      },
    ],
  };
}

/**
 * The post type of an event of this kind whose author named none: the one registered for the
 * kind, else the kind's generic one. Either is registered by its id, so it loads by that id
 */
export function kindPostType(kind: number): Envelope {
  const envelope = byKind.get(kind) ?? genericPostEnvelope(kind);
  if (!registeredEnvelope(envelope.id)) registerEnvelope(envelope);
  return envelope;
}
