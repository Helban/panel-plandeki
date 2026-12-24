import { announce, element } from './dom.js';
import texts from './texts/pl.js';

// The Worker refuses anything bigger, see src/domain/documents.js.
const MAX_BYTES = 2 * 1024 * 1024;

/** A place for one PDF. A file that is too big is told about at once, before it is sent anywhere. */
export const documentField = ({ id, label }, onChoose = () => {}) => {
  const input = element('input', { type: 'file', id, accept: 'application/pdf,.pdf' });
  const problem = element('p', { className: 'field-error', id: `${id}-problem` });
  const remove = element('button', { type: 'button', id: `${id}-remove`, hidden: true }, texts.documents.remove);
  input.setAttribute('aria-describedby', problem.id);

  const show = () => {
    const [file] = input.files;
    const isTooBig = file?.size > MAX_BYTES;
    problem.textContent = isTooBig ? texts.errors.documentTooBig : '';
    if (isTooBig) {
      announce(problem.textContent);
      input.value = '';
    }
    remove.hidden = input.files.length === 0;
    if (input.files.length > 0) onChoose(input.files[0]);
  };
  input.addEventListener('change', show);
  remove.addEventListener('click', () => {
    input.value = '';
    show();
    input.focus();
  });
  return {
    area: element('div', { className: 'document-field' }, element('label', { htmlFor: id }, label), element('div', { className: 'choices' }, input, remove), problem),
    chosen: () => input.files[0] ?? null,
  };
};
