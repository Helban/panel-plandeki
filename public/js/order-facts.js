import { actionButton } from './action.js';
import { element } from './dom.js';
import { formatCalendarDay, today } from './format.js';
import texts from './texts/pl.js';

export const STAGES = ['toSew', 'inSewing', 'ready', 'done'];

/** An order the customer collects is never "installed". */
export const stageName = (stage, { hasInstallation }) =>
  (stage === 'done' && !hasInstallation ? texts.collected : texts.stages[stage]);

export const isLate = ({ day, stage }) => day !== '' && stage !== 'done' && day < today();

export const dayText = (order) => {
  if (!order.day) return texts.noDay;
  return isLate(order) ? texts.lateDay(formatCalendarDay(order.day)) : formatCalendarDay(order.day);
};

/** One button for every other stage: no list to scroll through, and one press is enough. */
export const moveButtons = (order, onMove) =>
  STAGES
    .filter((stage) => stage !== order.stage)
    .map((stage) => {
      const name = stageName(stage, order);
      const button = actionButton({ id: `move-${order.number}-${stage}`, label: name }, () => onMove(order.number, stage));
      button.setAttribute('aria-label', texts.moveTo(name));
      return button;
    });

export const orderStatus = (order) =>
  element('span', { className: `status is-${order.stage}` }, stageName(order.stage, order));
