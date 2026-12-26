import { addressOf, asksForOrders, asksForStart, placeAt, startAddress } from './address.js';
import * as api from './api.js';
import { customerAddress } from './customer-api.js';
import { announce, element, showLoaded } from './dom.js';
import { currentStep, guideContent } from './guide.js';
import { keepFocus } from './keep-focus.js';
import { navigation } from './navigation.js';
import { onReturn } from './on-return.js';
import { keepDocument } from './own-documents.js';
import { stageName } from './order-facts.js';
import { showMoved } from './order-list-page.js';
import { pointerReleased } from './pointer.js';
import { PanelError } from './request.js';
import { roleSwitch } from './role-switch.js';
import { screenAt } from './screen.js';
import { startAgainButton } from './start-again.js';
import texts from './texts.js';
import { showView } from './two-views.js';
import { language, pagesIn } from './language.js';
import { closeGuide, haveRolesAppeared, isGuideClosed, openGuide, rememberOwnerLooked, rememberRoles } from './visit-memory.js';

const noticeArea = document.getElementById('notice');
const ownCopyArea = document.getElementById('own-copy');
const bellCount = document.getElementById('bell-count');
const bellNews = document.getElementById('bell-news');
const roleArea = document.getElementById('roles');
const roleBlock = document.querySelector('.role-area');
const guideArea = document.getElementById('guide');
const guideNews = document.getElementById('guide-news');
const guideOpener = document.getElementById('guide-open');
const sectionArea = document.getElementById('sections');
const listArea = document.getElementById('list');
const pageArea = document.getElementById('page');
const barArea = document.getElementById('bar');
const barText = document.getElementById('bar-text');
const barActions = document.getElementById('bar-actions');

const START_TITLE = document.title;

let panel = null;

/** Three roles mean nothing to somebody who does not know yet what the panel does, so they wait for the step about them. */
const areRolesDue = () =>
  haveRolesAppeared() || isGuideClosed() || panel.role !== 'office' || !['read', 'fill', 'accept'].includes(currentStep(panel, location.hash));

const drawGuide = () => {
  const { copy, role } = panel;
  if (copy && role === 'owner' && placeAt(location.hash).screen === 'today') rememberOwnerLooked(copy);
  if (areRolesDue()) rememberRoles();
  roleBlock.hidden = !haveRolesAppeared();
  const isClosed = isGuideClosed();
  document.body.classList.toggle('has-no-guide', isClosed);
  guideArea.hidden = isClosed;
  guideOpener.hidden = !isClosed;
  guideArea.replaceChildren(...(isClosed ? [] : guideContent(panel, { hash: location.hash, ...actions })));
  guideArea.classList.toggle('is-pressed-here', guideArea.querySelector('.is-current') !== null && !guideArea.querySelector('.is-current :is(a, button)'));
  const step = guideArea.querySelector('.is-current')?.innerText ?? '';
  // Written only when it changes: a screen reader says it again with every write.
  if (guideNews.textContent !== step) guideNews.textContent = step;
};

/** Every screen has a name in the tab and in the history of the browser. The bare address keeps the name of the whole demo. */
const showTitle = () => {
  const heading = location.hash && document.querySelector(document.body.classList.contains('shows-list') ? '.list-title' : '#page-title');
  // The first piece only: the number of things on a list comes after it.
  document.title = heading ? texts.screenTitle(heading.firstChild.textContent) : START_TITLE;
};

const draw = () => {
  const { section, isList, list, page, bar } = screenAt(location.hash, panel, actions);
  document.body.classList.toggle('shows-list', isList);
  api.rememberShownRole(panel.role);
  document.body.dataset.role = panel.role;
  roleArea.replaceChildren(...roleSwitch(panel.role, actions.onSwitchRole));
  const { unread } = panel.bell;
  drawGuide();
  bellCount.textContent = unread || '';
  bellNews.textContent = unread ? texts.bell.unread(unread) : '';
  sectionArea.replaceChildren(...navigation(panel.role, section));
  ownCopyArea.hidden = !panel.copy;
  listArea.replaceChildren(...list);
  listArea.hidden = list.length === 0;
  // Taking the form out of the page and putting it back would drop the focus and restart the check inside it.
  const isInPlace = page.length === pageArea.childNodes.length && page.every((node, index) => node === pageArea.childNodes[index]);
  if (!isInPlace) pageArea.replaceChildren(...page);
  barText.replaceChildren(...bar.text);
  barActions.replaceChildren(...bar.actions);
  barArea.hidden = bar.text.length === 0;
  showTitle();
  showLoaded();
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

/** After a switch made in another tab the page has to show the role the visitor is really in. */
const showRealRole = async () => {
  try {
    panel = await api.fetchPanel();
  } catch (error) {
    // The notice about the refused change comes anyway, and a second one would say nothing more.
    if (!(error instanceof PanelError)) throw error;
  }
};

/**
 * Shows the panel that comes back. Returns whether the change went through. `fallbackId` takes the keyboard
 * when the pressed control is gone, and `beforeDraw` can move to another address without drawing the old one first.
 */
const update = async (pendingPanel, fallbackId = 'lines', beforeDraw = () => {}) => {
  try {
    panel = await pendingPanel;
    await pointerReleased();
    beforeDraw();
    keepFocus(draw, fallbackId);
    quietBell();
    return true;
  } catch (error) {
    if (!(error instanceof PanelError)) throw error;
    if (error.code === 'roleChanged') await showRealRole();
    await pointerReleased();
    // Back to what is saved, so a refused number does not look as if it were kept. Only the field the person
    // is still in keeps its text, next to the notice.
    if (panel) keepFocus(draw, fallbackId);
    showError(error.code);
    showLoaded();
    return false;
  }
};

/** Somebody who only looked at the news has lost nothing when the role was switched elsewhere: they just see the real one. */
const markSeenOrRefresh = async (at) => {
  try {
    return await api.markSeen(at);
  } catch (error) {
    if (!(error instanceof PanelError) || error.code !== 'roleChanged') throw error;
    return api.fetchPanel();
  }
};

/** Looking at the news makes the bell quiet. Without a copy there is no news: the sample data starts with a quiet bell. */
const quietBell = () => {
  const { bell } = panel;
  if (bell.unread > 0 && placeAt(location.hash).screen === 'bell') update(markSeenOrRefresh(bell.items[0].at), 'page-title');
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
  // A copy started in another tab can come back in the role of the crew.
  const address = panel.role === 'crew'
    ? addressOf.orderList
    : startAddress(location.search, panel.enquiries) ?? addressOf.enquiry(panel.enquiries[0].id);
  if (location.search) history.replaceState(null, '', `${pagesIn(language).panel}${location.hash}`);
  goTo(address);
};

const quoteNumbered = (number) => panel.quotes.find((quote) => quote.number === number);

/** For a control at the bottom of a long page that hands the keyboard over to something at its top. */
const bringFocusIntoView = () => document.activeElement.scrollIntoView({ block: 'nearest' });

/** On a phone the message fills the screen, and what has been read from it would come out below the edge. */
const showWhatWasRead = () => {
  const firstLine = document.querySelector('.lines > li');
  if (firstLine && firstLine.getBoundingClientRect().bottom > barArea.getBoundingClientRect().top) {
    document.getElementById('lines').scrollIntoView({ block: 'start' });
  }
};

/** What the screens can do. */
const actions = {
  onRead: async (enquiryId) => {
    if (await update(api.readEnquiry(enquiryId))) showWhatWasRead();
  },
  onSwitchRole: async (role) => {
    if (!await update(api.switchRole(role), 'page-title')) return;
    // The switch and the name of the screen are at the top, also for whoever pressed the button in the bar.
    window.scrollTo(0, 0);
    announce(texts.roleSwitched(texts.actors[role]));
  },
  onShowStep: async (role, address) => {
    if (!await update(api.switchRole(role), 'page-title', () => history.pushState(null, '', address))) return;
    window.scrollTo(0, 0);
    focusOpened();
    announce(texts.roleSwitched(texts.actors[role]));
  },
  onCloseGuide: () => {
    closeGuide();
    draw();
    // Not on the button that opens them again: a key held a moment too long would do just that.
    focusOpened();
  },
  onCompose: async (submission, sentFrom) => {
    // New enquiries are the office's work: prepared by the owner, a big quote would need nobody's consent.
    if (panel.role !== 'office' && !await update(api.switchRole('office'))) return false;
    if (!await update(api.addEnquiry(submission))) return false;
    const [added] = panel.enquiries;
    if (submission.file) keepDocument({ copy: panel.copy, enquiryId: added.id }, submission.file);
    // Whoever has gone to do something else while the message was being read stays there.
    if (location.hash === sentFrom) goTo(addressOf.enquiry(added.id));
    announce(texts.enquiryAdded(added.lines.length));
    return true;
  },
  onAddLine: async (enquiryId) => {
    if (!await update(api.addLine(enquiryId))) return;
    const { lines } = panel.enquiries.find(({ id }) => id === enquiryId);
    document.getElementById(`${lines.at(-1).id}-quantity`)?.focus();
  },
  onAttachDocument: (place, file) => {
    keepDocument(place, file);
    draw();
    showView('document');
  },
  onRemoveLine: (lineId) => update(api.removeLine(lineId)),
  onMatchLine: (lineId, code) => update(api.matchLine(lineId, code)),
  onCorrect: (lineId, field, value) => update(api.correctLine(lineId, field, value)),
  onPrepare: async (enquiryId) => {
    if (!await update(api.prepareQuote(enquiryId))) return;
    goTo(addressOf.quote(panel.enquiries.find(({ id }) => id === enquiryId).quote.number));
  },
  onApprove: async (number) => {
    if (!await update(api.approveQuote(number), 'quote-state')) return;
    bringFocusIntoView();
    announce(texts.quoteApproved);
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

/** The link promises a screen of the office, and the last visit may have ended as the crew. */
const asDesk = async (loaded) => {
  if (loaded.role !== 'crew') return loaded;
  try {
    return await api.switchRole('office');
  } catch (error) {
    // A copy with too many changes stays with the crew: better their orders than an empty page.
    if (!(error instanceof PanelError)) throw error;
    return loaded;
  }
};

/** `?start=` picks the first screen and then leaves the address, so that a refresh stays where the person is. */
const openStart = async (loaded) => {
  if (!asksForStart(location.search)) return loaded;
  const shown = await asDesk(loaded);
  const address = shown.role === 'crew' ? addressOf.orderList : startAddress(location.search, shown.enquiries);
  history.replaceState(null, '', `${pagesIn(language).panel}${location.hash || address}`);
  return shown;
};

window.addEventListener('hashchange', () => {
  if (!panel) return;
  draw();
  window.scrollTo(0, 0);
  focusOpened();
  quietBell();
});

// The customer may have answered in the meantime.
onReturn(() => {
  if (panel?.copy) update(api.fetchPanel());
});

if (asksForOrders(location.search)) rememberRoles();
guideOpener.addEventListener('click', () => {
  openGuide();
  draw();
  document.getElementById('guide-close').focus();
});
document.getElementById('skip-to-page').addEventListener('click', focusOpened);
ownCopyArea.append(startAgainButton(startAgain));
update(api.fetchPanel().then(openStart));
