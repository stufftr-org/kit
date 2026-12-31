/** What <str-waiting-note> says of the posts that wait in the outbox */

import type { WaitingPosts } from '@stufftr/local/browser';

const posts = (n: number): string => (n === 1 ? '1 post' : `${n} posts`);

export const DEFAULT_WAITING_NOTE = ({ waiting, nextAt, failed }: WaitingPosts): string => {
  const { time = 0, wifi = 0, space = 0 } = waiting;
  const at = nextAt === undefined ? '' : new Date(nextAt * 1000).toLocaleString();
  const parts = [
    ...(wifi ? [`${posts(wifi)} for Wi-Fi`] : []),
    ...(time ? [`${posts(time)} for ${time === 1 ? '' : 'their time, the next '}${at}`] : []),
    ...(space ? [`${posts(space)} for a private space that isn’t open here`] : []),
  ];
  return [
    ...(parts.length > 0 ? [`Waiting: ${parts.join(', ')}`] : []),
    ...(failed ? [`${posts(failed)} not sent`] : []),
  ].join(' · ');
};
