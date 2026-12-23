// @vitest-environment happy-dom
import { render } from 'lit';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AGENDA_MESSAGES } from './agendaMessages';
import { renderAgendaRow } from './agendaRow';

const row = (topics: string[]) => {
  const host = document.createElement('div');
  render(
    renderAgendaRow(
      {
        address: 'a',
        title: 'Jazz night',
        allDay: false,
        time: '20:00',
        continued: false,
        place: 'Cross Club',
        topics,
      },
      { open: false, onToggle: () => {}, messages: DEFAULT_AGENDA_MESSAGES }
    ),
    host
  );
  return host;
};

describe('an agenda row (#691, on a phone)', () => {
  it('puts the topics under the place, not in a row of their own', () => {
    const main = row(['jazz', 'live']).querySelector('.agenda-main');
    expect([...(main?.children ?? [])].map((c) => c.className)).toEqual([
      'agenda-title',
      'agenda-place',
      'agenda-topics',
    ]);
    expect(row([]).querySelector('.agenda-topics')).toBeNull();
  });
});
