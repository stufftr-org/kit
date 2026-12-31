/** A session graph rooted at the reader or at a curator chosen for a signed-out view.
 * Compatible with nostr-social-graph. The caller loads and verifies the events. */
export interface TrustGraph {
  getRoot(): string;
  isFollowing(follower: string, author: string): boolean;
  getFollowDistance(author: string): number;
  mutedByFriendsCount(author: string): number;
  getUserActivelyReportedBy(author: string): Iterable<string>;
}

export interface TrustContext {
  /** Leave unset until the graph for this view is ready. */
  graph?: TrustGraph;
  postAuthor?: string;
  mode?: 'off' | 'collapse' | 'hide';
  /** Include friends of friends by default. Disable this signal with false. */
  maxDistance?: 1 | 2 | false;
  /** Positive counts of distinct people the root follows. Omit to disable. */
  muteThreshold?: number;
  reportThreshold?: number;
}

export type TrustReason =
  | { kind: 'outside-network'; maxDistance: 1 | 2 }
  | { kind: 'muted-by-follows' | 'reported-by-follows'; count: number };

export interface TrustDecision {
  level: 'show' | 'collapse' | 'hide';
  reasons: TrustReason[];
}

const reportsFromFollows = (graph: TrustGraph, author: string): number => {
  const root = graph.getRoot();
  const reporters = new Set(graph.getUserActivelyReportedBy(author));
  let count = 0;
  for (const reporter of reporters) {
    if (graph.isFollowing(root, reporter)) count++;
  }
  return count;
};

/** Decide how to display a post or reply. Never remove events from the thread.
 * Apply the reader's own mute rules independently of this network policy. */
export const trustOf = (author: string, context: TrustContext): TrustDecision => {
  const {
    graph,
    postAuthor,
    mode = 'collapse',
    maxDistance = 2,
    muteThreshold,
    reportThreshold,
  } = context;
  const show: TrustDecision = { level: 'show', reasons: [] };
  if (!graph || mode === 'off' || author === postAuthor) return show;
  const root = graph.getRoot();
  if (author === root || graph.isFollowing(root, author)) return show;

  const reasons: TrustReason[] = [];
  if (maxDistance && graph.getFollowDistance(author) > maxDistance) {
    reasons.push({ kind: 'outside-network', maxDistance });
  }
  if (muteThreshold && muteThreshold > 0) {
    const count = graph.mutedByFriendsCount(author);
    if (count >= muteThreshold) reasons.push({ kind: 'muted-by-follows', count });
  }
  if (reportThreshold && reportThreshold > 0) {
    const count = reportsFromFollows(graph, author);
    if (count >= reportThreshold) reasons.push({ kind: 'reported-by-follows', count });
  }
  return reasons.length ? { level: mode, reasons } : show;
};
