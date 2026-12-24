import { element } from './dom.js';
import texts from './texts/pl.js';

const VIEWS = ['lines', 'document'];
const shownFor = new Map();
// The control that sent the person to the document: going back leads to it again.
let cameFrom = null;

const apply = (views, shown) => {
  views.dataset.shown = shown;
  for (const button of views.querySelectorAll('.view-switch button')) button.setAttribute('aria-pressed', String(button.id === `show-${shown}`));
};

const returnToSender = () => {
  const sender = document.getElementById(cameFrom);
  cameFrom = null;
  sender?.focus({ preventScroll: true });
  sender?.scrollIntoView({ block: 'center' });
};

/** Brings one of the two on the screen and hands it the keyboard. Where both are visible, only the second part shows. */
export const showView = (name, senderId = null) => {
  cameFrom = senderId;
  const views = document.querySelector('.two-views');
  if (views) {
    shownFor.set(views.dataset.enquiry, name);
    apply(views, name);
  }
  const heading = document.getElementById(name);
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: 'nearest' });
};

/** The lines and the document: side by side where there is room, one at a time where there is not. The style sheet decides. */
export const twoViews = (enquiryId, { lines, document: documentPart }) => {
  const switches = VIEWS.map((name) => {
    const button = element('button', { type: 'button', id: `show-${name}` }, texts.documents.views[name]);
    button.addEventListener('click', () => {
      shownFor.set(enquiryId, name);
      apply(views, name);
      if (name === 'lines' && cameFrom) returnToSender();
    });
    return button;
  });
  const group = element('div', { className: 'view-switch', role: 'group' }, ...switches);
  group.setAttribute('aria-label', texts.documents.whatToShow);
  const views = element('div', { className: 'two-views' }, group, element('div', { className: 'both-views' }, element('div', { className: 'lines-view' }, ...lines), documentPart));
  views.dataset.enquiry = enquiryId;
  apply(views, shownFor.get(enquiryId) ?? 'lines');
  return views;
};
