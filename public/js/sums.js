import { element } from './dom.js';
import { formatMoney } from './format.js';
import texts from './texts/pl.js';

const sum = (name, amount, className) =>
  element('div', { className }, element('dt', {}, name), element('dd', {}, formatMoney(amount)));

export const sums = ({ net, vat, gross }) =>
  element(
    'dl',
    { className: 'sums' },
    sum(texts.net, net, 'net-sum'),
    sum(texts.vat, vat, 'vat-sum'),
    sum(texts.gross, gross, 'gross'),
  );
