import { SAMPLE_DOCUMENTS } from './documents.js';
import { SAMPLE_MESSAGES } from './messages.js';
import { SAMPLE_READINGS } from './readings.js';

// Invented on purpose and visibly so: example.com addresses, phone numbers from the range kept for films, VAT numbers whose
// check digits are wrong, and a town and a postcode that do not exist.
const CUSTOMERS = [
  {
    id: 'crooked-mast',
    name: 'Crooked Mast Boatyard',
    person: 'Nell',
    email: 'yard.crookedmast@example.com',
    phone: '01632 960001',
    tax_id: '000000001',
    address: '1 Invented Quay, Madeupton, ZZ0 1ZZ',
  },
  {
    id: 'lopsided-stage',
    name: 'Lopsided Stage Theatre',
    person: 'Priya',
    email: 'lopsided.stage@example.com',
    phone: '01632 960002',
    tax_id: '000000002',
    address: '4 Pretend Green, Madeupton, ZZ0 2ZZ',
  },
  {
    id: 'wobbly-plank',
    name: 'Wobbly Plank Scaffolding',
    person: 'Dispatch',
    email: 'dispatch.wobblyplank@example.com',
    phone: '01632 960003',
    tax_id: '000000003',
    address: '31 Fictional Road, Madeupton, ZZ0 3ZZ',
  },
  {
    id: 'sleepy-hedgehog',
    name: 'Sleepy Hedgehog Garden Centre',
    person: 'Owen',
    email: 'sleepy.hedgehog@example.com',
    phone: '01632 960004',
    tax_id: '000000004',
    address: '12 Imaginary Lane, Madeupton, ZZ0 4ZZ',
  },
];

/** Who has written about what. The moments and what has become of each are in src/domain, the same for every language. */
export const SAMPLES = {
  customers: CUSTOMERS,
  messages: SAMPLE_MESSAGES,
  readings: SAMPLE_READINGS,
  documents: SAMPLE_DOCUMENTS,
  unread: { id: 'winter-covers', customer_id: 'crooked-mast', subject: 'Winter covers for boats' },
  unreadWithDocument: { id: 'sales-tunnel', customer_id: 'sleepy-hedgehog', subject: 'Sales tunnel covers (PDF)' },
  read: [
    { id: 'rain-curtains', customer_id: 'lopsided-stage', subject: 'Rain curtains for the stage' },
    { id: 'flatbed-cover', customer_id: 'wobbly-plank', subject: 'Flatbed cover' },
    { id: 'timber-sheets', customer_id: 'crooked-mast', subject: 'Sheets over timber' },
  ],
  waitingForOwner: { id: 'unloading-bay', customer_id: 'wobbly-plank', subject: 'Unloading bay curtains' },
  ordered: {
    done: { id: 'compost-bays', customer_id: 'sleepy-hedgehog', subject: 'Compost bay sheet' },
    ready: { id: 'side-sheet', customer_id: 'wobbly-plank', subject: 'Side sheet for a truck' },
    inSewing: { id: 'paint-shed', customer_id: 'crooked-mast', subject: 'Paint shed curtains' },
    toSew: { id: 'ticket-tent', customer_id: 'lopsided-stage', subject: 'Ticket tent covers' },
  },
};
