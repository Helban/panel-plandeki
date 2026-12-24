import { addressOf, todayListAt } from './address.js';
import { element } from './dom.js';
import { formatMoney } from './format.js';
import { recordList } from './record-rows.js';
import texts from './texts/pl.js';

const KINDS = { unanswered: 'enquiries', toApprove: 'quotes', thisWeek: 'orders', late: 'orders', accepted: 'quotes' };

/** The Worker names what is on a list, by id or number; the records are already in the panel. */
const recordsOn = (name, panel) =>
  panel[KINDS[name]].filter((record) => panel.today[name].includes(record.id ?? record.number));

const amountOn = (name, panel) => (name === 'accepted' ? formatMoney(panel.today.acceptedNet) : String(recordsOn(name, panel).length));

const numberRow = (name, panel) => {
  const link = element('a', { id: `today-${name}`, href: addressOf.todayList(name) }, amountOn(name, panel));
  const label = element('th', { id: `today-${name}-label`, scope: 'row' }, texts.today.lists[name]);
  link.setAttribute('aria-labelledby', `${label.id} ${link.id}`);
  return element('tr', {}, label, element('td', {}, link));
};

const numbers = (panel) => [
  element('h1', { id: 'page-title', tabIndex: -1 }, texts.sections.today),
  element('p', { className: 'soft' }, texts.today.about),
  element('table', { className: 'today' }, element('tbody', {}, ...Object.keys(KINDS).map((name) => numberRow(name, panel)))),
];

const listBehind = (name, panel) => {
  const records = recordsOn(name, panel);
  return [
    element('a', { className: 'back-link', href: addressOf.today }, texts.sections.today),
    element('h1', { id: 'page-title', tabIndex: -1 }, texts.today.lists[name], element('span', { className: 'count' }, String(records.length))),
    records.length > 0 ? recordList(KINDS[name], records) : element('p', { className: 'soft empty-stage' }, texts.today.empty),
    ...(name === 'accepted' ? [element('p', { className: 'list-total' }, `${texts.today.total} `, element('strong', {}, amountOn(name, panel)))] : []),
  ];
};

/** One table of numbers, and behind every number the list it was counted from. */
export const todayScreen = (panel, key) => {
  const name = todayListAt(key);
  return { page: name ? listBehind(name, panel) : numbers(panel), bar: { text: [], actions: [] } };
};
