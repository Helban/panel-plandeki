import { announce, element } from './dom.js';

/**
 * A number a person can correct. It saves when the person leaves the field or presses Enter, and only
 * if the number changed. `onSave` gets the parsed number.
 */
export const numberField = ({ id, label, unit, saved, format, parse, invalidText, onSave }) => {
  const input = element('input', {
    id,
    type: 'text',
    inputMode: parse('1,5') ? 'decimal' : 'numeric',
    autocomplete: 'off',
    value: saved === null ? '' : format(saved),
  });
  input.setAttribute('aria-invalid', 'false');
  const error = element('span', { id: `${id}-error`, className: 'field-error', hidden: true }, invalidText);
  const field = element(
    'div',
    { className: 'field' },
    element('label', { htmlFor: id }, label),
    element('span', { className: 'with-unit' }, input, element('span', { className: 'unit' }, unit)),
    error,
  );
  field.classList.toggle('is-missing', saved === null);

  let lastSent = saved;
  const save = () => {
    const typed = parse(input.value);
    const isUntouched = input.value.trim() === '' && saved === null;
    const isInvalid = typed === null && !isUntouched;
    if (isInvalid && error.hidden) announce(`${label}: ${invalidText}`);
    field.classList.toggle('is-invalid', isInvalid);
    error.hidden = !isInvalid;
    input.setAttribute('aria-invalid', String(isInvalid));
    if (isInvalid) input.setAttribute('aria-describedby', error.id);
    else input.removeAttribute('aria-describedby');

    if (typed === null || typed === lastSent) return;
    lastSent = typed;
    onSave(typed);
  };
  input.addEventListener('change', save);
  // A redraw puts back what was being typed, and the browser reports no change for that.
  input.addEventListener('blur', save);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') save(); });
  return field;
};
