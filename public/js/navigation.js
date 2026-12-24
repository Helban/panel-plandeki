import { addressOf } from './address.js';
import { element } from './dom.js';
import texts from './texts/pl.js';

const SECTIONS = [
  { name: 'today', address: addressOf.today, roles: ['owner'] },
  { name: 'enquiries', address: addressOf.enquiryList, roles: ['office', 'owner'] },
  { name: 'orders', address: addressOf.orderList, roles: ['office', 'owner', 'crew'] },
];

export const navigation = (role, openSection) => {
  const sections = SECTIONS.filter(({ roles }) => roles.includes(role));
  // One section that is already open is no choice, and on a small phone it takes the place of the big button.
  if (sections.length === 1 && sections[0].name === openSection) return [];
  return sections.map(({ name, address }) => {
    const link = element('a', { href: address, id: `section-${name}` }, texts.sections[name]);
    if (name === openSection) link.setAttribute('aria-current', 'true');
    return link;
  });
};
