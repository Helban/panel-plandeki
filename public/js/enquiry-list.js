import { element } from './dom.js';
import texts from './texts/pl.js';

export const statusLabel = (status) =>
  element('span', { className: `status is-${status}` }, texts.statuses[status]);

const listEntry = (enquiry, isOpen) => {
  const link = element(
    'a',
    { className: 'list-entry', href: `#zapytanie/${enquiry.id}` },
    element('span', { className: 'subject' }, enquiry.subject),
    enquiry.customer.name,
    statusLabel(enquiry.status),
  );
  if (isOpen) link.setAttribute('aria-current', 'page');
  return link;
};

export const enquiryList = (enquiries, openId) =>
  enquiries.map((enquiry) => listEntry(enquiry, enquiry.id === openId));
