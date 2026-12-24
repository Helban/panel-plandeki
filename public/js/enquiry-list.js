import { addressOf } from './address.js';
import { element } from './dom.js';
import { enquiryStatus } from './status.js';
import texts from './texts/pl.js';

const listEntry = (enquiry, isOpen) => {
  const link = element(
    'a',
    { id: `entry-${enquiry.id}`, className: 'list-entry', href: addressOf.enquiry(enquiry.id) },
    element('span', { className: 'subject' }, enquiry.subject),
    enquiry.customer.name || texts.unnamedCustomer,
    enquiryStatus(enquiry),
  );
  if (isOpen) link.setAttribute('aria-current', 'page');
  return link;
};

/** The title is for screen readers on a phone, where the list is a screen of its own. Elsewhere the style sheet drops it. */
export const enquiryList = (enquiries, openId) => [
  element('h1', { className: 'list-title visually-hidden' }, texts.sections.enquiries),
  element('a', { id: 'new-enquiry', className: 'new-enquiry', href: addressOf.newEnquiry }, texts.compose.own.title),
  ...enquiries.map((enquiry) => listEntry(enquiry, enquiry.id === openId)),
];
