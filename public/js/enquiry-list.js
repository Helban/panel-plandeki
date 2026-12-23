import { element } from './dom.js';
import texts from './texts/pl.js';

const receivedFormat = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'long', timeStyle: 'short' });

const statusSelect = (enquiry, onStatusChange) => {
  const select = element('select', { id: `status-${enquiry.id}` });
  for (const [status, label] of Object.entries(texts.statuses)) {
    select.append(element('option', { value: status, selected: status === enquiry.status }, label));
  }
  select.addEventListener('change', () => onStatusChange(enquiry.id, select.value));
  return select;
};

const enquiryArticle = (enquiry, onStatusChange) =>
  element(
    'article',
    {},
    element('h3', {}, enquiry.subject),
    element('p', {}, `${enquiry.customer.name}, ${receivedFormat.format(enquiry.receivedAt)}`),
    element('p', {}, enquiry.body),
    element('label', { htmlFor: `status-${enquiry.id}` }, `${texts.statusLabel} `),
    statusSelect(enquiry, onStatusChange),
  );

export const enquiryList = (enquiries, onStatusChange) =>
  element(
    'section',
    {},
    element('h2', {}, texts.enquiries),
    ...enquiries.map((enquiry) => enquiryArticle(enquiry, onStatusChange)),
  );
