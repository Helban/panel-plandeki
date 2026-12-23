/**
 * Redraws without taking the keyboard away: the focused control keeps the focus and whatever was being
 * typed in it. If the control is gone, the focus goes to `fallbackId`.
 */
export const keepFocus = (redraw, fallbackId) => {
  const focused = document.activeElement;
  const isTextInput = focused instanceof HTMLInputElement && focused.type === 'text';
  const typed = isTextInput && focused.value !== focused.defaultValue ? focused.value : null;
  const caret = isTextInput ? [focused.selectionStart, focused.selectionEnd] : null;

  redraw();
  if (!focused?.id || focused.isConnected) return;

  const successor = document.getElementById(focused.id) ?? document.getElementById(fallbackId);
  successor?.focus({ preventScroll: true });
  if (successor?.id !== focused.id || !isTextInput) return;
  if (typed !== null) successor.value = typed;
  successor.setSelectionRange(...caret);
};
