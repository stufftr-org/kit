// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { addFilesToChat, filePlace, filesIn, onStagedFiles, stageFiles } from './stagedFiles';

const ME = 'a'.repeat(64);

describe('files waiting in a chat', () => {
  it('stay with their chat and thread', async () => {
    const told: string[] = [];
    const stop = onStagedFiles((place) => told.push(place));
    const { urls } = await addFilesToChat(ME, 'nip17:x', [new File(['hi'], 'note.txt')]);
    expect(filesIn(filePlace(ME, 'nip17:x'))).toEqual(urls);
    expect(filesIn(filePlace(ME, 'nip17:y'))).toEqual([]);
    expect(filesIn(filePlace(ME, 'nip17:x', 'thread'))).toEqual([]);
    stageFiles(filePlace(ME, 'nip17:x'), []);
    expect(filesIn(filePlace(ME, 'nip17:x'))).toEqual([]);
    expect(told).toHaveLength(2);
    stop();
  });
});
