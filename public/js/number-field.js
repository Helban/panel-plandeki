import { announce, element } from './dom.js';
import { isRedrawing } from './keep-focus.js';

const numberInput = ({ id, name, describedBy, saved, format, parse }) => {
  const input = element('input', {
    id,
    type: 'text',
    inputMode: parse('1.5') ? 'decimal' : 'numeric',
    autocomplete: 'off',
    // The default value is what is saved, so that unsaved text can be told from it.
    defaultValue: saved === null ? '' : format(saved),
  });
  input.setAttribute('aria-label', name);
  input.setAttribute('aria-invalid', 'false');
  if (describedBy) input.setAttribute('aria-describedby', describedBy);
  return input;
};

/**
 * A number a person can correct. It saves when the person leaves the field or presses Enter, and only
 * if the number changed. `label` is what the eye sees, `name` also says which line it belongs to.
 */
export const numberField = ({ label, unit, invalidText, onSave, ...options }) => {
  const { id, name, describedBy, saved, parse } = options;
  const input = numberInput(options);
  const error = element('span', { id: `${id}-error`, className: 'field-error', hidden: true }, invalidText);
  const field = element(
    'div',
    { className: 'field' },
    element('label', { htmlFor: id }, label),
    element('span', { className: 'with-unit' }, input, ...(unit ? [element('span', { className: 'unit' }, unit)] : [])),
    error,
  );
  field.classList.toggle('is-missing', saved === null);

  const showValidity = () => {
    const isInvalid = input.value !== input.defaultValue && parse(input.value) === null;
    field.classList.toggle('is-invalid', isInvalid);
    error.hidden = !isInvalid;
    input.setAttribute('aria-invalid', String(isInvalid));
    input.setAttribute('aria-describedby', (isInvalid && error.id) || describedBy || '');
    return !isInvalid;
  };

  let lastSent = saved;
  const save = () => {
    if (isRedrawing()) return;
    const wasShown = !error.hidden;
    if (!showValidity()) {
      if (!wasShown) announce(`${name}: ${invalidText}`);
      return;
    }
    const typed = parse(input.value);
    if (typed === null || typed === lastSent) return;
    lastSent = typed;
    onSave(typed);
  };
  input.addEventListener('blur', save);
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') save(); });
  input.addEventListener('restored', showValidity);
  return field;
};
