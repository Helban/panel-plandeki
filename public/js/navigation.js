import { addressOf } from './address.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

const SECTIONS = [
  { name: 'enquiries', address: addressOf.enquiryList },
  { name: 'orders', address: addressOf.orderList },
];

export const navigation = (openSection) =>
  SECTIONS.map(({ name, address }) => {
    const link = element('a', { href: address, id: `section-${name}` }, texts.sections[name]);
    if (name === openSection) link.setAttribute('aria-current', 'true');
    return link;
  });
