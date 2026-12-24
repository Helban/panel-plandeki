import { element } from './dom.js';
import texts from './texts/pl.js';

const dialogButton = (dialog, { id, label, className = '' }, onPress) => {
  const button = element('button', { type: 'button', id, className }, label);
  button.addEventListener('click', () => {
    dialog.close();
    onPress?.();
  });
  return button;
};

/** Deleting everything a person has done is the one step here that cannot be taken back, so it asks first. */
export const startAgainButton = (onConfirm) => {
  const question = element('p', { id: 'start-again-question' }, texts.startAgainQuestion);
  const dialog = element('dialog', {}, question);
  dialog.setAttribute('aria-labelledby', question.id);
  dialog.append(element(
    'div',
    { className: 'choices' },
    dialogButton(dialog, { id: 'confirm-start-again', label: texts.confirmStartAgain, className: 'primary' }, onConfirm),
    dialogButton(dialog, { id: 'keep-copy', label: texts.keepCopy }),
  ));
  const button = element('button', { type: 'button', id: 'start-again' }, texts.startAgain);
  button.addEventListener('click', () => dialog.showModal());
  return element('div', {}, button, dialog);
};
