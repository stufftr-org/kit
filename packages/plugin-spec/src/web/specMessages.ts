/** The texts of the spec field's input and view (English; apps override them) */
export interface SpecMessages {
  /** The view's tree, for screen readers */
  tree: string;
  /** An element in the view's tree */
  element: (id: string, type: string) => string;
  /** The view of a value that isn't a spec */
  noSpec: string;
  /** On a narrow screen, the input's tabs: the tree, the page (#947), the picked element's form */
  treeTab: string;
  pageTab: string;
  elementTab: string;
}

export const DEFAULT_SPEC_MESSAGES: SpecMessages = {
  tree: 'Elements',
  element: (id, type) => `${id} (${type})`,
  noSpec: 'No elements',
  treeTab: 'Tree',
  pageTab: 'Page',
  elementTab: 'Element',
};
