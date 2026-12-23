let redrawing = false;

/** Browsers report a blur when a redraw removes the focused field; the person has not left it. */
export const isRedrawing = () => redrawing;

const textInputs = () => [...document.querySelectorAll('input[type="text"]')];

/** Text that is not saved anywhere: what is being typed right now and what was refused as not a number. */
const unsavedTexts = (focused) =>
  textInputs()
    .filter((input) => (input === focused && input.value !== input.defaultValue)
      || input.getAttribute('aria-invalid') === 'true')
    .map(({ id, value }) => ({ id, value }));

const restoreTexts = (texts) => {
  for (const { id, value } of texts) {
    const input = document.getElementById(id);
    if (!input) continue;
    input.value = value;
    input.dispatchEvent(new CustomEvent('restored'));
  }
};

/**
 * Redraws without taking the keyboard away or losing unsaved text. If the focused control is gone, the
 * focus goes to `fallbackId`.
 */
export const keepFocus = (redraw, fallbackId) => {
  const focused = document.activeElement;
  const caret = focused.type === 'text' ? [focused.selectionStart, focused.selectionEnd] : null;
  const unsaved = unsavedTexts(focused);

  redrawing = true;
  redraw();
  redrawing = false;

  restoreTexts(unsaved);
  if (!focused.id || focused.isConnected) return;
  const successor = document.getElementById(focused.id) ?? document.getElementById(fallbackId);
  successor?.focus({ preventScroll: true });
  if (caret && successor?.id === focused.id) successor.setSelectionRange(...caret);
};
