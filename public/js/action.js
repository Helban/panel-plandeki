import { element } from './dom.js';

/**
 * A button that sends something: it works once, and the redraw after the reply brings a fresh one.
 * Not `disabled`, because that would drop the keyboard focus before the reply.
 */
export const actionButton = ({ id, label, isPrimary = false }, onPress) => {
  const button = element('button', { type: 'button', id, className: isPrimary ? 'primary' : '' }, label);
  button.addEventListener('click', () => {
    button.setAttribute('aria-disabled', 'true');
    onPress();
  }, { once: true });
  return button;
};

export const actionLink = ({ href, label, isPrimary = false }) =>
  element('a', { href, className: isPrimary ? 'button primary' : 'button' }, label);
