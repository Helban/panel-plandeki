import { actionButton, actionLink } from './action.js';
import { addressOf, placeAt } from './address.js';
import { element } from './dom.js';
import { stageName, STAGES } from './order-facts.js';
import texts from './texts/pl.js';
import { hasOwnerLooked } from './visit-memory.js';

const DESK = ['office', 'owner'];

const quoteOf = ({ enquiries = [], guide }) => enquiries.find(({ id }) => id === guide.enquiryId)?.quote ?? null;

const enquiryPlace = ({ guide }) => addressOf.enquiry(guide.enquiryId);

const quotePlace = (panel) => {
  const quote = quoteOf(panel);
  return quote && !['rejected', 'withdrawn'].includes(quote.status) ? addressOf.quote(quote.number) : enquiryPlace(panel);
};

/** Who takes a step, the first one named when the role has to be switched, and where. */
const STEPS = {
  read: { roles: DESK, place: enquiryPlace },
  fill: { roles: DESK, place: enquiryPlace },
  accept: { roles: DESK, place: quotePlace },
  crew: { roles: ['crew'], place: ({ guide }) => (guide.orderNumber ? addressOf.order(guide.orderNumber) : addressOf.orderList) },
  owner: { roles: ['owner'], place: () => addressOf.today },
};
const NAMES = Object.keys(STEPS);

const isDone = (name, { copy, guide }) => (name === 'owner' ? hasOwnerLooked(copy) : guide.done.includes(name));

/** Returns null when the whole way is behind. */
export const currentStep = (panel) => NAMES.find((name) => !isDone(name, panel)) ?? null;

/** An empty address opens the first enquiry, and a step with a quote may be taken from the enquiry as well. */
const isThere = (name, panel, hash) => {
  const { screen, key } = placeAt(hash);
  const enquiryId = screen === 'enquiry' && (key ?? panel.enquiries?.[0].id);
  if (name === 'accept' && enquiryId === panel.guide.enquiryId) return true;
  return enquiryId ? addressOf.enquiry(enquiryId) === STEPS[name].place(panel) : hash === STEPS[name].place(panel);
};

const hintOf = (name, panel) => {
  const hints = texts.guide.steps[name];
  if (name === 'fill') return panel.guide.enquiryId === 'wiata' ? hints.sample : hints.other;
  if (name === 'accept') return hints[quoteOf(panel)?.status] ?? hints.none;
  if (name !== 'crew' || panel.role !== 'crew') return hints.hint;
  const order = panel.orders.find(({ number }) => number === panel.guide.orderNumber);
  const next = order && STAGES[STAGES.indexOf(order.stage) + 1];
  return next ? hints.press(stageName(next, order)) : hints.anyStage;
};

/** The way to where the step is taken, for somebody who is somewhere else or in another role. */
const wayTo = (name, panel, { hash, onShowStep }) => {
  const { roles, place } = STEPS[name];
  if (!roles.includes(panel.role)) {
    const [role] = roles;
    return [actionButton({ id: `guide-as-${role}`, label: texts.guide.seeAs[role], isPrimary: true }, () => onShowStep(role, place(panel)))];
  }
  return isThere(name, panel, hash) ? [] : [actionLink({ href: place(panel), label: texts.guide.goThere })];
};

const stepItem = (name, panel, context) => {
  const isCurrent = name === currentStep(panel);
  const done = isDone(name, panel);
  const item = element(
    'li',
    { className: `guide-step${done ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}` },
    element('p', { className: 'guide-title' }, texts.guide.steps[name].title, ...(done ? [element('span', { className: 'visually-hidden' }, texts.guide.done)] : [])),
    ...(isCurrent ? [element('p', { className: 'guide-hint' }, hintOf(name, panel)), ...wayTo(name, panel, context)] : []),
  );
  if (isCurrent) item.setAttribute('aria-current', 'step');
  return item;
};

const ending = () => [
  element('p', { id: 'guide-ending' }, texts.guide.ending),
  element('p', {}, texts.guide.invitation),
];

const closeButton = (onClose) => {
  const button = element('button', { type: 'button', id: 'guide-close' }, texts.guide.close);
  button.addEventListener('click', onClose);
  return button;
};

/** Beside the panel on a wide screen, a strip with the current step above it on a narrow one: the style sheet decides. */
export const guideContent = (panel, { hash, onShowStep, onCloseGuide }) => {
  const step = currentStep(panel);
  return [
    element('h2', {}, texts.guide.title),
    element('p', { className: 'guide-intro' }, texts.guide.intro),
    ...(step ? [element('p', { className: 'guide-count' }, texts.guide.count(NAMES.indexOf(step) + 1, NAMES.length))] : []),
    element('ol', { className: step ? 'guide-steps' : 'guide-steps is-finished' }, ...NAMES.map((name) => stepItem(name, panel, { hash, onShowStep }))),
    ...(step ? [] : ending()),
    closeButton(onCloseGuide),
  ];
};
