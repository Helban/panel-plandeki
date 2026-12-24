import { correctLine, fetchPanel, prepareQuote, readEnquiry, sendQuote, startOver, withdrawQuote } from './api.js';
import { customerAddress } from './customer-api.js';
import { element } from './dom.js';
import { enquiryList } from './enquiry-list.js';
import { enquiryScreen } from './enquiry-page.js';
import { keepFocus } from './keep-focus.js';
import { pointerReleased } from './pointer.js';
import { quoteScreen } from './quote-page.js';
import { PanelError } from './request.js';
import texts from './texts/pl.js';

const LIST_ADDRESS = '#zapytania';
const ENQUIRY_ADDRESS = /^#zapytanie\/(.+)$/;
const QUOTE_ADDRESS = /^#oferta\/(\d+)$/;

const noticeArea = document.getElementById('notice');
const listArea = document.getElementById('list');
const pageArea = document.getElementById('page');
const barArea = document.getElementById('bar');
const barText = document.getElementById('bar-text');
const barActions = document.getElementById('bar-actions');

let panel = null;

const quoteNumbered = (number) => panel.quotes.find((quote) => quote.number === number);

const quoteInAddress = () => {
  const [, number] = location.hash.match(QUOTE_ADDRESS) ?? [];
  return quoteNumbered(Number(number));
};

const enquiryInAddress = () => {
  const [, id] = location.hash.match(ENQUIRY_ADDRESS) ?? [];
  return panel.enquiries.find((enquiry) => enquiry.id === id) ?? panel.enquiries[0];
};

const draw = () => {
  const quote = quoteInAddress();
  const enquiry = quote ? null : enquiryInAddress();
  const { page, bar } = quote
    ? quoteScreen(quote, panel.copy, { onSend: send, onWithdraw: withdraw })
    : enquiryScreen(enquiry, { onRead: read, onCorrect: correct, onPrepare: prepare });

  document.body.classList.toggle('shows-list', location.hash === LIST_ADDRESS);
  listArea.replaceChildren(...enquiryList(panel.enquiries, quote?.enquiry.id ?? enquiry.id));
  pageArea.replaceChildren(...page);
  barText.replaceChildren(...bar.text);
  barActions.replaceChildren(...bar.actions);
  barArea.hidden = bar.text.length === 0;
};

const clearNotice = () => {
  if (noticeArea.contains(document.activeElement)) pageArea.focus({ preventScroll: true });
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

/** Shows the panel that comes back. Returns whether the change went through. */
const update = async (pendingPanel) => {
  try {
    panel = await pendingPanel;
    await pointerReleased();
    keepFocus(draw, 'lines');
    return true;
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    await pointerReleased();
    // Back to what is saved, so a refused number does not look as if it were kept. Only the field the person
    // is still in keeps its text, next to the notice.
    if (panel) keepFocus(draw, 'lines');
    else pageArea.replaceChildren();
    showError(error.code);
    return false;
  }
};

const read = (enquiryId) => update(readEnquiry(enquiryId));

const correct = (lineId, field, value) => update(correctLine(lineId, field, value));

const prepare = async (enquiryId) => {
  if (!await update(prepareQuote(enquiryId))) return;
  const { quote } = panel.enquiries.find(({ id }) => id === enquiryId);
  location.hash = `#oferta/${quote.number}`;
};

const send = async (number) => {
  if (await update(sendQuote(number))) location.assign(customerAddress(panel.copy, quoteNumbered(number).linkSecret));
};

const withdraw = async (number) => {
  const enquiryId = quoteNumbered(number).enquiry.id;
  if (await update(withdrawQuote(number))) location.hash = `#zapytanie/${enquiryId}`;
};

window.addEventListener('hashchange', () => {
  if (!panel) return;
  draw();
  window.scrollTo(0, 0);
  const opened = location.hash === LIST_ADDRESS ? listArea : document.getElementById('page-title');
  opened.focus({ preventScroll: true });
});

// The customer may have answered in the meantime, in another tab or right before "back".
document.addEventListener('visibilitychange', () => {
  if (panel?.copy && document.visibilityState === 'visible') update(fetchPanel());
});
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted && panel?.copy) update(fetchPanel());
});

update(fetchPanel());
