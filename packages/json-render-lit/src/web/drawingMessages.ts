/** What a drawing says is wrong with a page, with English defaults */

export interface DrawingMessages {
  /** An element type without a component */
  unknownType: (type: string) => string;
  /** An element placed inside itself, or too deep */
  tooDeep: (id: string) => string;
  /** An element whose component can't take its props */
  elementFailed: (id: string, reason: string) => string;
  actionFailed: (action: string, reason: string) => string;
  /** Components answered each other's changes without end */
  loopStopped: string;
}

export const DEFAULT_DRAWING_MESSAGES: DrawingMessages = {
  unknownType: (type) => `There is no component “${type}”.`,
  tooDeep: (id) => `“${id}” isn’t shown: it is placed inside itself, or too deep.`,
  elementFailed: (id, reason) => `“${id}” can’t be shown: ${reason}`,
  actionFailed: (action, reason) => `“${action}” failed: ${reason}`,
  loopStopped: 'Some values here change each other without end, so the changes were stopped.',
};
