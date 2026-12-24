/**
 * Calls back when the person comes back to a page left open: another tab may have changed what it shows,
 * and "back" can bring the page from memory without loading it.
 */
export const onReturn = (refresh) => {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
  window.addEventListener('pageshow', ({ persisted }) => {
    if (persisted) refresh();
  });
};
