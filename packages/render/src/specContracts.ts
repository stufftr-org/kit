/**
 * @stufftr/render - Field contracts and issues in a composer (#697). A composer writes a field's
 * contract inline (in the element's props); with a second `body` entry it moves them all to the
 * envelope's `fields`, under the element's id (#690). Issues are shown at their element.
 */

import { unescapePointer } from '@stufftr/core/helpers/json';
import { decodeUriPart } from '@stufftr/core/helpers/textNormalize';
import {
  type BodyEntry,
  CONTRACT_KEYS,
  type Envelope,
  type FieldContract,
} from '@stufftr/manifest/envelope';
import type { ManifestIssue } from '@stufftr/manifest/loader';

const contractKeys = new Set<string>(CONTRACT_KEYS);

/** The envelope with every inline contract moved to `fields` (merged into an entry with its id) */
export function contractsToFields(envelope: Envelope): Envelope {
  const fields = new Map((envelope.fields ?? []).map((field) => [field.id, { ...field }]));
  const body = envelope.body.map((entry) => {
    const elements = Object.fromEntries(
      Object.entries(entry.spec.elements).map(([id, element]) => {
        const props = element.props ?? {};
        const contract = Object.entries(props).filter(([key]) => contractKeys.has(key));
        if (contract.length === 0) return [id, element];
        fields.set(id, { ...fields.get(id), id, ...Object.fromEntries(contract) } as FieldContract);
        const rest = Object.fromEntries(
          Object.entries(props).filter(([key]) => !contractKeys.has(key))
        );
        return [id, { ...element, props: rest }];
      })
    );
    return { ...entry, spec: { ...entry.spec, elements } };
  });
  return { ...envelope, ...(fields.size > 0 ? { fields: [...fields.values()] } : {}), body };
}

/** Adds a body entry; with two or more, the contracts move to `fields` */
export function addBody(envelope: Envelope, entry: BodyEntry): Envelope {
  const added = { ...envelope, body: [...envelope.body, entry] };
  return added.body.length > 1 ? contractsToFields(added) : added;
}

const ELEMENT = /^\/body\/(\d+)\/spec\/elements\/([^/]+)/;
const FIELD = /^\/fields\/(\d+)/;

/** Issues by the element they're about (a `fields` entry's: its element), and the rest */
export function issuesByElement(
  envelope: Envelope,
  issues: readonly ManifestIssue[],
  body = 0
): { byElement: Map<string, ManifestIssue[]>; rest: ManifestIssue[] } {
  const byElement = new Map<string, ManifestIssue[]>();
  const rest: ManifestIssue[] = [];
  for (const issue of issues) {
    const element = ELEMENT.exec(issue.path ?? '');
    const field = FIELD.exec(issue.path ?? '');
    const id =
      element && Number(element[1]) === body
        ? decodeUriPart(unescapePointer(element[2] ?? ''))
        : field
          ? envelope.fields?.[Number(field[1])]?.id
          : undefined;
    if (id === undefined) rest.push(issue);
    else byElement.set(id, [...(byElement.get(id) ?? []), issue]);
  }
  return { byElement, rest };
}
