/**
 * @stufftr/web/posts-around - The `StrPost`s (`<str-post-form>`) an element is drawn in, across
 * shadow roots: a field, a wiki part or a publish-area part asks the posts around it for their
 * settings (`hideFields`, `readonlyFields`, `uploadLater`, …). No elements: importing it loads none.
 */

/** The `StrPost`s around an element (itself included), innermost first */
export function postsAround<T extends Element = Element>(element: Element): T[] {
  const found: T[] = [];
  let node: Element | null = element;
  while (node) {
    const post = node.closest('str-post-form') as T | null;
    if (post) found.push(post);
    const root = (post ?? node).getRootNode();
    node = root instanceof ShadowRoot ? root.host : null;
  }
  return found;
}
