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
