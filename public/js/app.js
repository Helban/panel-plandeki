import { correctLine, fetchPanel, PanelError, readEnquiry, startOver } from './api.js';
import { element } from './dom.js';
import { enquiryList } from './enquiry-list.js';
import { enquiryPage, totalBar } from './enquiry-page.js';
import { keepFocus } from './keep-focus.js';
import { pointerReleased } from './pointer.js';
import texts from './texts/pl.js';

const LIST_ADDRESS = '#zapytania';
const ENQUIRY_ADDRESS = /^#zapytanie\/(.+)$/;

const noticeArea = document.getElementById('notice');
const listArea = document.getElementById('enquiry-list');
const enquiryArea = document.getElementById('enquiry');
const totalArea = document.getElementById('total');

let panel = null;

const openEnquiry = () => {
  const [, id] = location.hash.match(ENQUIRY_ADDRESS) ?? [];
  return panel.enquiries.find((enquiry) => enquiry.id === id) ?? panel.enquiries[0];
};

const draw = () => {
  const enquiry = openEnquiry();
  document.body.classList.toggle('shows-list', location.hash === LIST_ADDRESS);
  listArea.replaceChildren(...enquiryList(panel.enquiries, enquiry.id));
  enquiryArea.replaceChildren(...enquiryPage(enquiry, { onRead: saveReading, onCorrect: saveCorrection }));
  totalArea.replaceChildren(...totalBar(enquiry));
};

const clearNotice = () => {
  if (noticeArea.contains(document.activeElement)) enquiryArea.focus({ preventScroll: true });
  noticeArea.replaceChildren();
};

const noticeButton = (label, onPress) => {
  const button = element('button', { type: 'button' }, label);
  button.addEventListener('click', () => {
    clearNotice();
    onPress?.();
  });
  return button;
};

/** Stays until the person closes it: a later change that succeeds says nothing about the one that was lost. */
const showError = (code) => {
  noticeArea.replaceChildren(
    element('p', {}, texts.errors[code] ?? texts.errors.unavailable),
    code === 'copyExpired'
      ? noticeButton(texts.startOver, () => update(startOver()))
      : noticeButton(texts.closeNotice),
  );
};

const update = async (pendingPanel) => {
  try {
    panel = await pendingPanel;
    await pointerReleased();
    keepFocus(draw, 'lines');
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    await pointerReleased();
    // Back to what is saved, so a refused number does not look as if it were kept. Only the field the person
    // is still in keeps its text, next to the notice.
    if (panel) keepFocus(draw, 'lines');
    else enquiryArea.replaceChildren();
    showError(error.code);
  }
};

const saveReading = (enquiryId) => update(readEnquiry(enquiryId));

const saveCorrection = (lineId, field, value) => update(correctLine(lineId, field, value));

window.addEventListener('hashchange', () => {
  if (!panel) return;
  draw();
  window.scrollTo(0, 0);
  const opened = location.hash === LIST_ADDRESS ? listArea : document.getElementById('enquiry-title');
  opened.focus({ preventScroll: true });
});

update(fetchPanel());
