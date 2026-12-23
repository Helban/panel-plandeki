import { correctLine, fetchPanel, PanelError, readEnquiry, startOver } from './api.js';
import { element } from './dom.js';
import { enquiryList } from './enquiry-list.js';
import { enquiryPage, totalBar } from './enquiry-page.js';
import { keepFocus } from './keep-focus.js';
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

const showError = (code) => {
  noticeArea.replaceChildren(element('p', {}, texts.errors[code] ?? texts.errors.unavailable));
  if (code !== 'copyExpired') return;

  const button = element('button', { type: 'button' }, texts.startOver);
  button.addEventListener('click', () => update(startOver()));
  noticeArea.append(button);
};

const update = async (pendingPanel) => {
  try {
    panel = await pendingPanel;
    noticeArea.replaceChildren();
    keepFocus(draw, 'lines');
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    // Redrawn from what is saved; only the field the person is in keeps its text.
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
});

update(fetchPanel());
