/**
 * @stufftr/manifest/standardsCheck - Warnings where a manifest or an event leaves what the NIPs
 * define (#698, `nostrStandards`): a value whose format doesn't fit where it goes (Markdown into a
 * kind 1's content, text of several lines into a tag), a tag the kind doesn't define, an `i`
 * identifier NIP-73 doesn't list. Never errors: an intended extension (`registerNostrExtension`)
 * doesn't warn, and anything else is still published, "not standard Nostr".
 */

import type { ManifestIssue } from './loader';
import {
  fieldTextFormat,
  isExtendedContent,
  isExtendedIdType,
  isExtendedTag,
  isStandardIdType,
  isStandardTag,
  KIND_STANDARDS,
  type TextFormat,
} from './nostrStandards';
import type { NostrTarget, PostField } from './types';

/** Whether a content of `standard` takes text written as `written` */
const contentTakes = (standard: TextFormat, written: TextFormat): boolean =>
  standard === 'any' || written === 'line' || written === 'plain' || standard === written;

const NIP73 = 'NIP-73';

/** The identifier type of an `i` value or a field's `prefix` (`isbn:…` → `isbn`) */
const idTypeOf = (value: string): string | undefined => {
  if (/^https?:\/\//i.test(value) || value.startsWith('#')) return undefined;
  const last = value.lastIndexOf(':');
  return last > 0 ? value.slice(0, last) : value || undefined;
};

type Warn = (code: string, detail: string, data: Record<string, string>) => ManifestIssue;

/** A content mapping: the field's format against the kind's content */
function contentIssues(written: TextFormat, kind: number, warn: Warn): ManifestIssue[] {
  const standard = KIND_STANDARDS[kind];
  if (!standard || contentTakes(standard.content, written) || isExtendedContent(kind, written)) {
    return [];
  }
  return [
    warn(
      'standard-content',
      `${written} in kind ${kind}’s content (${standard.nip}: ${standard.content})`,
      { kind: String(kind), nip: standard.nip, format: written, content: standard.content }
    ),
  ];
}

/** A tag mapping: the tag, the field's format, and an `i` field's identifier type */
function tagIssues(
  field: PostField,
  written: TextFormat,
  kind: number,
  tag: string,
  warn: Warn
): ManifestIssue[] {
  const nip = KIND_STANDARDS[kind]?.nip ?? '';
  const issues: ManifestIssue[] = [];
  if (!isStandardTag(kind, tag) && !isExtendedTag(kind, tag)) {
    issues.push(
      warn('standard-tag', `the tag “${tag}” in kind ${kind} (${nip})`, {
        kind: String(kind),
        nip,
        tag,
      })
    );
  }
  if (written !== 'line' && !isExtendedContent(kind, written)) {
    const what = written === 'plain' ? 'several lines' : written;
    issues.push(
      warn('standard-tag-value', `${what} in the tag “${tag}”`, {
        kind: String(kind),
        nip,
        tag,
        format: written,
      })
    );
  }
  const prefix = typeof field.input?.prefix === 'string' ? field.input.prefix : undefined;
  const idType = tag === 'i' && prefix ? idTypeOf(`${prefix}:`) : undefined;
  if (idType && !isStandardIdType(idType) && !isExtendedIdType(idType)) {
    issues.push(
      warn('standard-id', `the identifier “${idType}” (${NIP73})`, {
        kind: String(kind),
        nip: NIP73,
        idType,
      })
    );
  }
  return issues;
}

/** The warnings for one mapping of a field (kinds the table doesn't list aren't checked) */
function mappingIssues(field: PostField, target: NostrTarget, path: string): ManifestIssue[] {
  if (!KIND_STANDARDS[target.kind]) return [];
  const written = fieldTextFormat(field.uiPlugin);
  const warn: Warn = (code, detail, data) => ({ severity: 'warning', code, path, detail, data });
  if (target.target === 'content') return contentIssues(written, target.kind, warn);
  if (target.target !== 'tag' || !target.tagName) return [];
  return tagIssues(field, written, target.kind, target.tagName, warn);
}

/**
 * The warnings for a post's fields, each at its path (`paths[i]` for `fields[i]`; default
 * `/fields/<i>`): one per mapping that leaves the standards
 */
export function standardsIssues(
  fields: readonly PostField[],
  paths: readonly string[] = []
): ManifestIssue[] {
  return fields.flatMap((field, i) => {
    const path = paths[i] ?? `/fields/${i}`;
    const own = field.mapTo.flatMap((target) => mappingIssues(field, target, path));
    // A group's fields: their own mapping, else the group's
    const grouped = (field.input?.fields ?? []).flatMap((inner, j) =>
      (inner.mapTo ?? []).flatMap((target) =>
        mappingIssues({ ...inner, mapTo: [] } as PostField, target, `${path}/input/fields/${j}`)
      )
    );
    return [...own, ...grouped];
  });
}

/** A warning about an event before it is published (the composer's) */
export interface EventStandardsIssue {
  code: 'standard-content' | 'standard-tag' | 'standard-tag-value' | 'standard-id';
  /** The tag's name, or `content` */
  at: string;
  /** The NIP that says so */
  nip: string;
}

const looksLikeMarkdown = (text: string): boolean =>
  /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|>\s|\d+\.\s|```)|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)/.test(
    text
  );

/**
 * The warnings for an event about to be published: Markdown in a plain-text content, a tag the
 * kind doesn't define, a tag value of several lines, an `i` identifier NIP-73 doesn't list
 */
export function eventStandardsIssues(event: {
  kind: number;
  content: string;
  tags: readonly (readonly string[])[];
}): EventStandardsIssue[] {
  const standard = KIND_STANDARDS[event.kind];
  if (!standard) return [];
  const issues: EventStandardsIssue[] = [];
  if (
    standard.content === 'plain' &&
    looksLikeMarkdown(event.content) &&
    !isExtendedContent(event.kind, 'markdown')
  ) {
    issues.push({ code: 'standard-content', at: 'content', nip: standard.nip });
  }
  const named = new Set<string>();
  for (const [name = '', value = ''] of event.tags) {
    if (!named.has(name) && !isStandardTag(event.kind, name) && !isExtendedTag(event.kind, name)) {
      issues.push({ code: 'standard-tag', at: name, nip: standard.nip });
    }
    named.add(name);
    if (value.includes('\n'))
      issues.push({ code: 'standard-tag-value', at: name, nip: standard.nip });
    const idType = name === 'i' ? idTypeOf(value) : undefined;
    if (idType && !isStandardIdType(idType) && !isExtendedIdType(idType)) {
      issues.push({ code: 'standard-id', at: value, nip: NIP73 });
    }
  }
  return issues;
}
