/** Events of a post drawn inside that would reach what is around it, as if they were its own */
const POST_EVENTS = ['str-state-change', 'str-post-published', 'str-post-queued'];

/** For lit's `ref`: the events of the post drawn in `element` stay in it */
export const keptApart = (element?: Element): void => {
  for (const type of POST_EVENTS) {
    element?.addEventListener(type, (event) => event.stopPropagation());
  }
};
