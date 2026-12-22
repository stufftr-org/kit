/**
 * @stufftr/map/browser - Where the user is, quickly: a rough position (or one from the last
 * minutes) first, and an exact one when that takes longer than two seconds
 */

import type { GeoCoordinates } from '@stufftr/core/helpers/geohash';
import type { Result } from '@stufftr/core/helpers/result';
import { failure } from '../mapSource';

const EXACT_AFTER_MS = 2000;

export function locateUser(
  geolocation: Geolocation | undefined = globalThis.navigator?.geolocation
): Promise<Result<GeoCoordinates>> {
  if (!geolocation) return Promise.resolve(failure('No geolocation'));
  const ask = (exact: boolean): Promise<GeoCoordinates> =>
    new Promise((resolve, reject) => {
      geolocation.getCurrentPosition(
        ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
        (error) => reject(new Error(error.message)),
        {
          enableHighAccuracy: exact,
          timeout: exact ? 15_000 : 8000,
          maximumAge: exact ? 60_000 : 300_000,
        }
      );
    });
  return new Promise((resolve) => {
    let failed = false;
    const done = (at: GeoCoordinates) => {
      clearTimeout(timer);
      resolve({ success: true, data: at });
    };
    // The last of the two to fail says why
    const fail = (error: unknown) => {
      if (failed) resolve(failure(error));
      failed = true;
    };
    const askExact = () => ask(true).then(done, fail);
    const timer = setTimeout(askExact, EXACT_AFTER_MS);
    ask(false).then(done, (error: unknown) => {
      fail(error);
    });
  });
}
