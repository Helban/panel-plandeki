import { actionButton } from './action.js';
import { element } from './dom.js';
import { formatCalendarDay } from './format.js';
import texts from './texts/pl.js';

export const STAGES = ['toSew', 'inSewing', 'ready', 'done'];

/** An order the customer collects is never "installed". */
export const stageName = (stage, { hasInstallation }) =>
  (stage === 'done' && !hasInstallation ? texts.collected : texts.stages[stage]);

export const dayText = (order) => {
  if (!order.day) return texts.noDay;
  return order.isLate ? texts.lateDay(formatCalendarDay(order.day)) : formatCalendarDay(order.day);
};

/** One button for every other stage: no list to scroll through, and one press is enough. */
export const moveButtons = (order, onMove) =>
  STAGES
    .filter((stage) => stage !== order.stage)
    .map((stage) => {
      const name = stageName(stage, order);
      const button = actionButton({ id: `move-${order.number}-${stage}`, label: name }, () => onMove(order.number, stage));
      button.setAttribute('aria-label', texts.moveTo(name));
      if (STAGES.indexOf(stage) === STAGES.indexOf(order.stage) + 1) button.classList.add('is-next');
      return button;
    });

export const orderStatus = (order) =>
  element('span', { className: `status is-${order.stage}` }, stageName(order.stage, order));

/**
 * The buttons with the present stage among them. Every stage keeps its place, so a second press in the same spot
 * does nothing instead of taking the order back.
 */
export const stageChoices = (order, onMove) => {
  const now = element('span', { id: 'order-stage', className: 'stage-now', tabIndex: -1 }, orderStatus(order));
  now.setAttribute('aria-current', 'true');
  const others = moveButtons(order, onMove);
  others.splice(STAGES.indexOf(order.stage), 0, now);
  return element('div', { className: 'choices stage-choices', role: 'group', ariaLabel: texts.stage }, ...others);
};

/** The day, or what the customer asked for as long as nobody has set one. */
export const plannedDay = (order) =>
  (!order.day && order.deadline ? texts.noDayYet(order.deadline) : dayText(order));
