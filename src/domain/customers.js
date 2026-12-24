import { historyView } from './history.js';
import { clip } from './reading.js';

const digitsOf = (text) => text.replace(/\D/g, '');

/** A row of customers made of what the message says about its sender. `read` is null when nobody read it. */
export const customerFrom = (read, id) => {
  const { company = '', person = '', email = '', phone = '', taxId = '' } = read?.customer ?? {};
  return {
    id,
    // The page has its own words for a sender who did not introduce themselves.
    name: clip(company) || clip(person),
    person: clip(company) ? clip(person) : '',
    email: clip(email),
    phone: clip(phone),
    tax_id: digitsOf(taxId),
    address: clip(read?.address ?? ''),
  };
};

/** Matched by code, on the two things that belong to one customer only. */
export const isSameCustomer = (customer, sender) =>
  (sender.email !== '' && customer.email.toLowerCase() === sender.email.toLowerCase())
  || (sender.tax_id !== '' && customer.tax_id === sender.tax_id);

/** Everything that happened with one customer, over all their enquiries, the latest first. */
const customerHistory = (customerId, { enquiries, events }) =>
  enquiries
    .filter((enquiry) => enquiry.customer_id === customerId)
    .flatMap((enquiry) =>
      historyView(enquiry, events.filter((event) => event.enquiry_id === enquiry.id))
        .map((event) => ({ ...event, enquiry: { id: enquiry.id, subject: enquiry.subject } })))
    .toReversed()
    .toSorted((a, b) => b.at - a.at);

/** The card of a customer. The page finds their enquiries, quotes and orders by the id. */
export const customerCards = (records) =>
  records.customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    person: customer.person,
    email: customer.email,
    phone: customer.phone,
    taxId: customer.tax_id,
    address: customer.address,
    history: customerHistory(customer.id, records),
  }));
