let release = null;
let released = Promise.resolve();

document.addEventListener('pointerdown', () => {
  // A second finger, or a release the browser never told about: the ones already waiting go on with the next release.
  if (release) return;
  released = new Promise((resolve) => { release = resolve; });
}, true);

const onRelease = () => {
  // One task later, when the click that follows the release has been delivered.
  if (release) setTimeout(release);
  release = null;
};
document.addEventListener('pointerup', onRelease, true);
document.addEventListener('pointercancel', onRelease, true);

/**
 * Resolves when no button is held down. A redraw between pressing and releasing would swap the pressed
 * control for a new one, and the browser would report no click at all.
 */
export const pointerReleased = () => released;
