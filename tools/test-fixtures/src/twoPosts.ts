/** @stufftr/test-fixtures/twoPosts - A dashboard with two posts side by side: each has its own `/post` */
export const twoPostsSpec = {
  root: 'page',
  elements: {
    page: { type: 'StrSplit', props: {}, slots: { start: ['first'], end: ['second'] } },
    first: { type: 'StrPost', props: {}, children: ['title'] },
    second: { type: 'StrPost', props: {}, children: ['title'] },
    title: { type: 'StrText', props: { label: 'Title' } },
  },
  state: {},
};
