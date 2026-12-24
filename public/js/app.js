import { addressOf, placeAt, startAddress } from './address.js';
import * as api from './api.js';
import { customerAddress } from './customer-api.js';
import { announce, element } from './dom.js';
import { keepFocus } from './keep-focus.js';
import { navigation } from './navigation.js';
import { onReturn } from './on-return.js';
import { stageName } from './order-facts.js';
import { showMoved } from './order-list-page.js';
import { pointerReleased } from './pointer.js';
import { PanelError } from './request.js';
import { screenAt } from './screen.js';
import { startAgainButton } from './start-again.js';
import texts from './texts/pl.js';

const noticeArea = document.getElementById('notice');
const ownCopyArea = document.getElementById('own-copy');
const sectionArea = document.getElementById('sections');
const listArea = document.getElementById('list');
const pageArea = document.getElementById('page');
const barArea = document.getElementById('bar');
const barText = document.getElementById('bar-text');
const barActions = document.getElementById('bar-actions');

let panel = null;

const draw = () => {
  const { section, isList, list, page, bar } = screenAt(location.hash, panel, actions);
  document.body.classList.toggle('shows-list', isList);
  sectionArea.replaceChildren(...navigation(section));
  ownCopyArea.hidden = !panel.copy;
  listArea.replaceChildren(...list);
  // Taking the form out of the page and putting it back would drop the focus and restart the check inside it.
  const isInPlace = page.length === pageArea.childNodes.length && page.every((node, index) => node === pageArea.childNodes[index]);
  if (!isInPlace) pageArea.replaceChildren(...page);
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
      ? noticeButton(texts.startOver, startAgain)
      : noticeButton(texts.closeNotice),
  );
};

/**
 * Shows the panel that comes back. Returns whether the change went through. `fallbackId` takes the keyboard
 * when the pressed control is gone.
 */
const update = async (pendingPanel, fallbackId = 'lines') => {
  try {
    panel = await pendingPanel;
    await pointerReleased();
    keepFocus(draw, fallbackId);
    return true;
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    await pointerReleased();
    // Back to what is saved, so a refused number does not look as if it were kept. Only the field the person
    // is still in keeps its text, next to the notice.
    if (panel) keepFocus(draw, fallbackId);
    else pageArea.replaceChildren();
    showError(error.code);
    return false;
  }
};

const focusOpened = () => {
  const opened = document.body.classList.contains('shows-list') ? listArea : document.getElementById('page-title');
  opened.focus({ preventScroll: true });
};

const goTo = (address) => {
  if (location.hash === address) focusOpened();
  else location.hash = address;
};

/** Goes to the screen the address asks for with `?start=`, if it still does: an expired copy never got that far. */
const startAgain = async () => {
  if (!await update(api.startOver())) return;
  const address = startAddress(location.search, panel.enquiries) ?? addressOf.enquiry(panel.enquiries[0].id);
  if (location.search) history.replaceState(null, '', `/${location.hash}`);
  goTo(address);
};

const quoteNumbered = (number) => panel.quotes.find((quote) => quote.number === number);

/** What the screens can do. */
const actions = {
  onRead: (enquiryId) => update(api.readEnquiry(enquiryId)),
  onCompose: async (submission) => {
    if (!await update(api.addEnquiry(submission))) return false;
    const [added] = panel.enquiries;
    // Whoever has gone to look at something else while the message was being read stays there.
    if (placeAt(location.hash).screen === 'compose') goTo(addressOf.enquiry(added.id));
    announce(texts.enquiryAdded(added.lines.length));
    return true;
  },
  onAddLine: async (enquiryId) => {
    if (!await update(api.addLine(enquiryId))) return;
    const { lines } = panel.enquiries.find(({ id }) => id === enquiryId);
    document.getElementById(`${lines.at(-1).id}-quantity`)?.focus();
  },
  onRemoveLine: (lineId) => update(api.removeLine(lineId)),
  onMatchLine: (lineId, code) => update(api.matchLine(lineId, code)),
  onCorrect: (lineId, field, value) => update(api.correctLine(lineId, field, value)),
  onPrepare: async (enquiryId) => {
    if (!await update(api.prepareQuote(enquiryId))) return;
    goTo(addressOf.quote(panel.enquiries.find(({ id }) => id === enquiryId).quote.number));
  },
  onSend: async (number) => {
    if (await update(api.sendQuote(number))) location.assign(customerAddress(panel.copy, quoteNumbered(number).linkSecret));
  },
  onWithdraw: async (number) => {
    const { enquiry } = quoteNumbered(number);
    if (await update(api.withdrawQuote(number))) goTo(addressOf.enquiry(enquiry.id));
  },
  onMove: async (number, stage) => {
    // On the list the order keeps its own control, on its page the focus goes to the new stage.
    const isOnList = document.getElementById(`move-${number}`) !== null;
    if (!await update(api.moveOrder(number, stage), isOnList ? `move-${number}` : 'order-stage')) return;
    if (isOnList) showMoved(number);
    announce(texts.orderMoved(number, stageName(stage, panel.orders.find((order) => order.number === number))));
  },
  onSetDay: async (number, day) => {
    if (await update(api.setOrderDay(number, day), 'order-day')) announce(day ? texts.daySaved : texts.dayRemoved);
  },
};

/** `?start=` picks the first screen and then leaves the address, so that a refresh stays where the person is. */
const openStart = (loaded) => {
  const address = startAddress(location.search, loaded.enquiries);
  if (address) history.replaceState(null, '', `/${location.hash || address}`);
  return loaded;
};

window.addEventListener('hashchange', () => {
  if (!panel) return;
  draw();
  window.scrollTo(0, 0);
  focusOpened();
});

// The customer may have answered in the meantime.
onReturn(() => {
  if (panel?.copy) update(api.fetchPanel());
});

ownCopyArea.append(startAgainButton(startAgain));
update(api.fetchPanel().then(openStart));
