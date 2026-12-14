import { describe, expect, it, vi } from 'vitest';
import { createPendingDelete } from './pendingDelete';

describe('pending delete-for-me with undo (#548)', () => {
  it('hides immediately, cancels on undo without committing, and commits on flush', () => {
    const commit = vi.fn();
    const pending = createPendingDelete(commit);

    pending.queue('c1', ['m1']);
    expect(pending.pendingIds('c1')).toEqual(['m1']);
    expect(commit).not.toHaveBeenCalled();

    // Undo restores without writing to settings
    expect(pending.undo()).toEqual(['m1']);
    expect(pending.pendingIds('c1')).toEqual([]);
    expect(commit).not.toHaveBeenCalled();

    // Queue again and flush (timeout / chat close / pagehide)
    pending.queue('c1', ['m2', 'm3']);
    pending.flush();
    expect(commit).toHaveBeenCalledWith('c1', ['m2', 'm3']);
    expect(pending.pendingIds('c1')).toEqual([]);
  });

  it('commits an earlier pending delete before starting a new undo window', () => {
    const commit = vi.fn();
    const pending = createPendingDelete(commit);

    pending.queue('c1', ['m1']);
    pending.queue('c1', ['m2']);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(commit).toHaveBeenCalledWith('c1', ['m1']);
    expect(pending.pendingIds('c1')).toEqual(['m2']);

    // Undoing only brings back the latest delete
    expect(pending.undo()).toEqual(['m2']);
    expect(commit).toHaveBeenCalledTimes(1);
  });
});
