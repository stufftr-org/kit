/**
 * Calls `run` when the page is hidden or unloaded (`visibilitychange` / `pagehide`), so pending
 * local actions (e.g. a delete-for-me past its undo window) are flushed before a tab closes (#548).
 */
export function onPageLeave(run: () => void): () => void {
  const onHide = () => {
    if (document.visibilityState === 'hidden') run();
  };
  document.addEventListener('visibilitychange', onHide);
  window.addEventListener('pagehide', run);
  return () => {
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', run);
  };
}
