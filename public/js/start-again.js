import { element } from './dom.js';
import texts from './texts/pl.js';

const closingButton = (dialog, properties, label) => {
  const button = element('button', { type: 'button', ...properties }, label);
  button.addEventListener('click', () => dialog.close());
  return button;
};

/**
 * Deleting everything a person has done is the one step here that cannot be taken back, so it asks first.
 * The focus waits on "keep": a key held a moment too long must not answer the question.
 */
const confirmation = (onConfirm) => {
  const question = element('p', { id: 'start-again-question' }, texts.startAgainQuestion);
  const dialog = element('dialog', {}, question);
  const confirm = closingButton(dialog, { id: 'confirm-start-again', className: 'primary' }, texts.confirmStartAgain);
  confirm.addEventListener('click', onConfirm);
  const keep = closingButton(dialog, { id: 'keep-copy', autofocus: true }, texts.keepCopy);
  dialog.setAttribute('aria-labelledby', question.id);
  dialog.append(element('div', { className: 'choices' }, confirm, keep));
  return dialog;
};

/** `startAgain` returns a promise; until it settles the button does nothing. */
export const startAgainButton = (startAgain) => {
  const button = element('button', { type: 'button', id: 'start-again' }, texts.startAgain);
  const dialog = confirmation(async () => {
    button.disabled = true;
    await startAgain();
    button.disabled = false;
  });
  button.addEventListener('click', () => dialog.showModal());
  // Outside the part of the page that is hidden together with the copy.
  document.body.append(dialog);
  return button;
};
