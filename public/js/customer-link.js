import { addressOf } from './address.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

/** Every customer's name in the panel leads to their card. `place` tells apart the links of one screen. */
export const customerLink = ({ id, name }, place = 'page') =>
  element('a', { id: `customer-of-${place}`, className: 'customer-name', href: addressOf.customer(id) }, name || texts.unnamedCustomer);
