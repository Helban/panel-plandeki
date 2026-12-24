import { addressOf } from './address.js';
import { documentField } from './document-field.js';
import { announce, element } from './dom.js';
import { passHumanCheck } from './human-check.js';
import { PanelError } from './request.js';
import texts from './texts/pl.js';

// The Worker refuses anything longer, see src/domain/submissions.js.
const MAX_MESSAGE = 6000;

let draft = null;

const counter = (field) => {
  const area = element('p', { className: 'soft', id: 'message-length' });
  const show = () => {
    const { length } = field.value.trim();
    area.textContent = texts.compose.length(length, MAX_MESSAGE);
    area.classList.toggle('late', length > MAX_MESSAGE);
  };
  field.addEventListener('input', show);
  show();
  return area;
};

const messageField = (original) => {
  const field = element('textarea', { id: 'message-text', rows: 9, defaultValue: original?.body ?? '' });
  field.setAttribute('aria-describedby', 'message-privacy message-length');
  return field;
};

/** A sample nobody has changed is answered from its stored reading, and that needs no check. */
const isUntouched = (message, original) => original?.readingOrigin === 'stored' && message === original.body;

/**
 * One way to send at a time. While a message is being read, the buttons stay where they are and say so;
 * `disabled` would throw the keyboard off the pressed one.
 */
const submitter = ({ field, chosenFile, words, original, buttons, progress, checkArea, problem }, onCompose) => {
  let isBusy = false;
  const showBusy = (busy, text = '') => {
    isBusy = busy;
    field.readOnly = busy;
    progress.textContent = text;
    for (const button of buttons) button.setAttribute('aria-disabled', String(busy));
  };
  const submit = async ({ byHand }) => {
    const message = field.value.trim();
    const file = chosenFile();
    const nothing = message === '' && !file ? words.nothingToRead : '';
    problem.textContent = message.length > MAX_MESSAGE ? texts.errors.messageTooLong : nothing;
    if (problem.textContent) {
      field.focus();
      return;
    }
    const [sent, sentFrom] = [draft, location.hash];
    const needsCheck = !byHand && !isUntouched(message, original);
    showBusy(true, needsCheck ? texts.compose.checking : '');
    try {
      const token = needsCheck ? await passHumanCheck(checkArea) : null;
      if (needsCheck) showBusy(true, file ? texts.documents.reading : texts.compose.reading);
      if (await onCompose({ message, basedOn: original?.id ?? null, byHand, token, file }, sentFrom) && draft === sent) draft = null;
    } catch (error) {
      if (!(error instanceof PanelError)) throw error;
      problem.textContent = texts.errors[error.code] ?? texts.errors.unavailable;
      announce(problem.textContent);
    } finally {
      showBusy(false);
    }
  };
  return (choice) => { if (!isBusy) submit(choice); };
};

const formFor = (original, onCompose) => {
  const { compose } = texts;
  const words = original ? compose.variant : compose.own;
  const field = messageField(original);
  const attachment = original ? null : documentField({ id: 'message-document', label: texts.documents.attach });
  const read = element('button', { type: 'submit', id: 'read-message', className: 'primary' }, texts.readEnquiry);
  const byHand = element('button', { type: 'button', id: 'type-by-hand' }, compose.byHand);
  const roleNote = element('p', { id: 'compose-role' }, compose.officeOnly);
  const progress = element('p', { className: 'soft', role: 'status' });
  const checkArea = element('div', { className: 'human-check' });
  const problem = element('p', { className: 'field-error', id: 'message-problem' });
  const form = element(
    'form',
    { className: 'compose', noValidate: true },
    element('label', { htmlFor: field.id }, compose.label),
    field,
    counter(field),
    ...(attachment ? [attachment.area] : []),
    element('p', { id: 'message-privacy' }, compose.privacy),
    roleNote,
    problem,
    checkArea,
    element('div', { className: 'choices' }, read, byHand),
    progress,
  );
  const send = submitter({ field, chosenFile: attachment?.chosen ?? (() => null), words, original, buttons: [read, byHand], progress, checkArea, problem }, onCompose);
  form.addEventListener('submit', (submission) => {
    submission.preventDefault();
    send({ byHand: false });
  });
  byHand.addEventListener('click', () => send({ byHand: true }));
  const page = [
    element('a', { className: 'back-link', href: original ? addressOf.enquiry(original.id) : addressOf.enquiryList }, original ? texts.backToEnquiry(original.subject) : texts.allEnquiries),
    element('h1', { id: 'page-title', tabIndex: -1 }, words.title),
    element('p', { className: 'soft' }, words.hint(original?.body)),
    form,
  ];
  return { page, roleNote };
};

/**
 * The form of a message to read. The same nodes come back at every redraw, so nothing typed is lost,
 * also after a look at another screen.
 */
export const composeScreen = (original, role, { onCompose }) => {
  const key = original?.id ?? null;
  if (draft?.key !== key) draft = { key, ...formFor(original, onCompose) };
  draft.roleNote.hidden = role === 'office';
  return { page: draft.page, bar: { text: [], actions: [] } };
};
