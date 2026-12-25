/**
 * Writes tests/browser/results/index.html: every #729 item, per browser, size and theme, as
 * passed, failed or not testable, with its screenshots (#729).
 *
 * Playwright constructs reporters with `new`; a function returning the hooks does (no class).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter';

type Verdict = 'passed' | 'passed (flaky)' | 'failed' | 'not testable';

interface Row {
  item: string;
  file: string;
  project: string;
  verdict: Verdict;
  reason: string;
  shots: { name: string; path: string }[];
}

const RESULTS = join(import.meta.dirname, '../results');

const escapeHtml = (text: string): string =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c
  );

// Terminal colours in error messages
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');
const plain = (text: string): string => text.replace(ANSI, '');

const verdictOf = (result: TestResult): Verdict => {
  if (result.status === 'skipped') return 'not testable';
  if (result.status !== 'passed') return 'failed';
  return result.retry > 0 ? 'passed (flaky)' : 'passed';
};

const reasonOf = (test: TestCase, result: TestResult): string => {
  const note = test.annotations.find((a) => a.type === 'not testable' || a.type === 'skip');
  if (result.status === 'skipped') return note?.description ?? '';
  return plain(result.error?.message ?? '')
    .split('\n')
    .slice(0, 6)
    .join('\n');
};

const summaryOf = (rows: Row[]): string => {
  const failed = rows.filter((row) => row.verdict === 'failed').length;
  if (failed) return `${failed} of ${rows.length} failed`;
  const flaky = rows.filter((row) => row.verdict === 'passed (flaky)').length;
  if (flaky) return `passed (${flaky} on retry)`;
  return rows.every((row) => row.verdict === 'not testable') ? 'not testable' : 'passed';
};

const summaryClass = (summary: string): string =>
  summary.includes('failed') ? 'failed' : summary.startsWith('passed') ? 'passed' : 'not-testable';

const figure = (item: string, row: Row): string => {
  const shots = row.shots
    .map(
      (shot) =>
        `<a href="${escapeHtml(shot.path)}"><img loading="lazy" src="${escapeHtml(shot.path)}" alt="${escapeHtml(`${item}: ${shot.name}, ${row.project}`)}"><span>${escapeHtml(shot.name)}</span></a>`
    )
    .join('\n');
  return `<figure class="${row.verdict.split(' ')[0] === 'not' ? 'not-testable' : row.verdict.split(' ')[0]}">
<figcaption><b>${escapeHtml(row.project)}</b> · ${row.verdict}</figcaption>
${row.reason ? `<pre>${escapeHtml(row.reason)}</pre>` : ''}
${shots}
</figure>`;
};

const STYLE = `body { font: 14px/1.4 system-ui, sans-serif; margin: 1.5rem; color: #1c1b1f; background: #fdfcff; }
h1 { margin: 0 0 .25rem; } h2 { font-size: 1.1rem; margin: 2rem 0 .25rem; }
small { font-weight: 500; padding: .1rem .5rem; border-radius: 1rem; margin-left: .5rem; }
small.passed { background: #d7f5dd; } small.failed { background: #ffdad6; } small.not-testable { background: #e7e0ec; }
.file { color: #666; margin: 0 0 .5rem; font-family: ui-monospace, monospace; font-size: 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: .75rem; }
figure { margin: 0; border: 2px solid #ccc; border-radius: .5rem; padding: .5rem; background: white; }
figure.passed { border-color: #6cc07a; } figure.failed { border-color: #e0574a; } figure.not-testable { border-color: #9a8fa8; }
figure a { display: block; margin-top: .4rem; color: inherit; text-decoration: none; }
figure img { width: 100%; height: 180px; object-fit: cover; object-position: top; border: 1px solid #ddd; border-radius: .25rem; }
figure span { font-size: 12px; color: #555; }
pre { white-space: pre-wrap; font-size: 11px; background: #fff4f2; padding: .4rem; border-radius: .25rem; max-height: 9rem; overflow: auto; }
.not-testable pre { background: #f4f0f7; }`;

const html = (rows: Row[]): string => {
  const items = [...new Set(rows.map((row) => row.item))];
  const summaries = items.map((item) => summaryOf(rows.filter((row) => row.item === item)));
  const tally = (cls: string) => summaries.filter((s) => summaryClass(s) === cls).length;
  const sections = items.map((item, i) => {
    const ofItem = rows
      .filter((row) => row.item === item)
      .sort((a, b) => a.project.localeCompare(b.project));
    const summary = summaries[i] ?? '';
    return `<section><h2>${escapeHtml(item)} <small class="${summaryClass(summary)}">${summary}</small></h2>
<p class="file">${escapeHtml(ofItem[0]?.file ?? '')}</p>
<div class="grid">${ofItem.map((row) => figure(item, row)).join('\n')}</div></section>`;
  });
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>#729 browser tests</title><style>${STYLE}</style></head><body>
<h1>Browser tests of #729</h1>
<p>${items.length} items: ${tally('passed')} passed everywhere, ${tally('failed')} failed somewhere, ${tally('not-testable')} not testable. The built pages served locally; every relay answered by the tests' local relay. ${new Date().toISOString()}</p>
${sections.join('\n')}
</body></html>`;
};

export default function GalleryReporter(): Reporter {
  const rows: Row[] = [];
  return {
    printsToStdio: () => false,
    onTestEnd: (test, result) => {
      // The last try of a retried test counts
      const project = test.parent.project()?.name ?? '';
      const at = rows.findIndex((row) => row.item === test.title && row.project === project);
      if (at >= 0) rows.splice(at, 1);
      rows.push({
        item: test.title,
        file: relative(join(RESULTS, '../../..'), test.location.file),
        project,
        verdict: verdictOf(result),
        reason: reasonOf(test, result),
        shots: result.attachments
          .filter((a) => a.contentType === 'image/png' && a.path)
          .map((a) => ({ name: a.name, path: relative(RESULTS, a.path ?? '') })),
      });
    },
    onEnd: () => {
      const file = join(RESULTS, 'index.html');
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, html(rows));
      console.log(`Screenshots page: ${file}`);
    },
  };
}
