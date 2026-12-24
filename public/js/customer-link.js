import { addressOf } from './address.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

/** Every customer's name in the panel leads to their card. */
export const customerLink = ({ id, name }) =>
  element('a', { className: 'customer-name', href: addressOf.customer(id) }, name || texts.unnamedCustomer);
