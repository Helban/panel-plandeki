import { actionButton, actionLink } from './action.js';
import { addressOf, placeAt } from './address.js';
import { element } from './dom.js';
import { stageName, STAGES } from './order-facts.js';
import texts from './texts.js';
import { hasOwnerLooked } from './visit-memory.js';

const DESK = ['office', 'owner'];
const NO_LIVE_QUOTE = ['rejected', 'withdrawn'];

/** The enquiry on the screen, when it can still be led to an order; the steps speak about what the person is looking at. */
const enquiryInSight = ({ enquiries = [], quotes = [] }, hash) => {
  const { screen, key } = placeAt(hash);
  const quote = screen === 'quote' && quotes.find(({ number }) => String(number) === key);
  const enquiry = screen === 'enquiry' || quote
    ? enquiries.find(({ id }) => id === (quote ? quote.enquiry.id : key ?? enquiries[0].id))
    : null;
  if (!enquiry || enquiry.quote?.status === 'accepted') return null;
  if (enquiry.status !== 'new' && !enquiry.lines.some(({ item }) => item)) return null;
  return { id: enquiry.id, isRead: enquiry.status !== 'new', isComplete: enquiry.total !== null, quote: enquiry.quote };
};

const liveQuote = ({ quote }) => (quote && !NO_LIVE_QUOTE.includes(quote.status) ? quote : null);

/** Who takes a step, the first one named when the role has to be switched, where, and whether it is behind. */
const STEPS = {
  read: { roles: DESK, place: ({ enquiry }) => addressOf.enquiry(enquiry.id), isDone: ({ enquiry, orderNumber }) => orderNumber !== null || enquiry.isRead },
  fill: { roles: DESK, place: ({ enquiry }) => addressOf.enquiry(enquiry.id), isDone: ({ enquiry, orderNumber }) => orderNumber !== null || enquiry.isComplete },
  accept: {
    roles: DESK,
    place: ({ enquiry }) => (liveQuote(enquiry) ? addressOf.quote(liveQuote(enquiry).number) : addressOf.enquiry(enquiry.id)),
    isDone: ({ orderNumber }) => orderNumber !== null,
  },
  crew: {
    roles: ['crew'],
    place: ({ orderNumber }) => (orderNumber ? addressOf.order(orderNumber) : addressOf.orderList),
    isDone: ({ hasCrewMoved }) => hasCrewMoved,
  },
  owner: { roles: ['owner'], place: () => addressOf.today, isDone: ({ copy }) => hasOwnerLooked(copy) },
};
const NAMES = Object.keys(STEPS);

const wayOf = (panel, hash) => ({ ...panel.guide, copy: panel.copy, enquiry: enquiryInSight(panel, hash) ?? panel.guide.enquiry });

/** Returns null when the whole way is behind. */
export const currentStep = (panel, hash) => NAMES.find((name) => !STEPS[name].isDone(wayOf(panel, hash))) ?? null;

/** An empty address opens the first enquiry. */
const isThere = (address, panel, hash) => {
  const { screen, key } = placeAt(hash);
  return address === (screen === 'enquiry' && !key && panel.enquiries ? addressOf.enquiry(panel.enquiries[0].id) : hash);
};

const PRESS = {
  read: ({ hints }) => hints.hint,
  fill: ({ hints, way }) => hints[Object.keys(way.samples).find((kind) => way.samples[kind] === way.enquiry.id) ?? 'other'],
  accept: ({ hints, way, role }) => hints[liveQuote(way.enquiry)?.status === 'waiting' ? `waiting-${role}` : liveQuote(way.enquiry)?.status ?? 'none'],
  crew: ({ hints, way, panel }) => {
    const order = panel.orders.find(({ number }) => number === way.orderNumber);
    if (!order) return hints.fromList;
    const next = STAGES[STAGES.indexOf(order.stage) + 1];
    return next ? hints.press(stageName(next, order)) : hints.anyStage;
  },
  owner: ({ hints }) => hints.hint,
};

/** What to press is said only where it can be pressed. Anywhere else the step tells whose it is and leads there. */
const instruction = (name, panel, { hash, onShowStep }) => {
  const { roles, place } = STEPS[name];
  const way = wayOf(panel, hash);
  const hints = texts.guide.steps[name];
  const address = place(way);
  if (!roles.includes(panel.role)) {
    const [role] = roles;
    return {
      hint: roles === DESK ? texts.guide.officeStep : hints.hint,
      way: [actionButton({ id: `guide-as-${role}`, label: texts.guide.seeAs[role], isPrimary: true }, () => onShowStep(role, address))],
    };
  }
  if (placeAt(hash).screen === 'compose') return { hint: texts.guide.composing, way: [] };
  if (isThere(address, panel, hash)) return { hint: PRESS[name]({ hints, way, panel, role: panel.role }), way: [] };
  const isRejected = name === 'accept' && way.enquiry.quote?.status === 'rejected';
  return { hint: isRejected ? hints.rejected : texts.guide.elsewhere, way: [actionLink({ href: address, label: texts.guide.goThere })] };
};

const stepItem = (name, panel, context) => {
  const isCurrent = name === currentStep(panel, context.hash);
  const isDone = STEPS[name].isDone(wayOf(panel, context.hash));
  const { hint, way } = isCurrent ? instruction(name, panel, context) : {};
  const item = element(
    'li',
    { className: `guide-step${isDone ? ' is-done' : ''}${isCurrent ? ' is-current' : ''}` },
    element('p', { className: 'guide-title' }, texts.guide.steps[name].title, ...(isDone ? [element('span', { className: 'visually-hidden' }, texts.guide.done)] : [])),
    ...(isCurrent ? [element('p', { className: 'guide-hint' }, hint), ...way] : []),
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
  const step = currentStep(panel, hash);
  return [
    element('h2', {}, texts.guide.title),
    element('p', { className: 'guide-intro' }, texts.guide.intro),
    ...(step ? [element('p', { className: 'guide-count' }, texts.guide.count(NAMES.indexOf(step) + 1, NAMES.length))] : []),
    element('ol', { className: step ? 'guide-steps' : 'guide-steps is-finished' }, ...NAMES.map((name) => stepItem(name, panel, { hash, onShowStep }))),
    ...(step ? [] : ending()),
    closeButton(onCloseGuide),
  ];
};
