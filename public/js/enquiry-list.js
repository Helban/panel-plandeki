import { addressOf } from './address.js';
import { element } from './dom.js';
import { enquiryStatus } from './status.js';

const listEntry = (enquiry, isOpen) => {
  const link = element(
    'a',
    { className: 'list-entry', href: addressOf.enquiry(enquiry.id) },
    element('span', { className: 'subject' }, enquiry.subject),
    enquiry.customer.name,
    enquiryStatus(enquiry),
  );
  if (isOpen) link.setAttribute('aria-current', 'page');
  return link;
};

export const enquiryList = (enquiries, openId) =>
  enquiries.map((enquiry) => listEntry(enquiry, enquiry.id === openId));
