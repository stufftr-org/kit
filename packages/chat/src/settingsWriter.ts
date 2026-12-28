/**
 * Writes of this device's settings: while one runs, a change heard from the store (maybe of
 * another device) waits, and is read once the write ends.
 */

export interface SettingsWriter {
  write<T>(run: () => Promise<T>): Promise<T>;
  /** The store says that something changed */
  heard(): void;
}

export function settingsWriter(changed: () => void): SettingsWriter {
  let writing = 0;
  let waits = false;
  return {
    heard: () => {
      if (writing === 0) changed();
      else waits = true;
    },
    write: async (run) => {
      writing += 1;
      try {
        return await run();
      } finally {
        writing -= 1;
        if (writing === 0 && waits) {
          waits = false;
          changed();
        }
      }
    },
  };
}
