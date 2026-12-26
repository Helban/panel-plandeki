import { SAMPLE_DOCUMENTS } from './documents.js';
import { SAMPLE_MESSAGES } from './messages.js';
import { SAMPLE_READINGS } from './readings.js';

// Invented on purpose and visibly so: example.com addresses, zero phone numbers, tax ids whose
// check digit is wrong and a town that does not exist.
const CUSTOMERS = [
  {
    id: 'siedem-sekow',
    name: 'Skład Drewna Siedem Sęków',
    person: 'Marek',
    email: 'plac.siedemsekow@example.com',
    phone: '000 000 001',
    tax_id: '0000000001',
    address: 'ul. Zmyślona 7, 00-000 Zmyślin',
  },
  {
    id: 'cztery-parasole',
    name: 'Kawiarnia Cztery Parasole',
    person: 'Iza',
    email: 'cztery.parasole@example.com',
    phone: '000 000 002',
    tax_id: '0000000002',
    address: 'Rynek Zmyślony 4, 00-000 Zmyślin',
  },
  {
    id: 'trzy-osie',
    name: 'Transport Trzy Osie',
    person: 'Dyspozytor',
    email: 'dyspozytor.trzyosie@example.com',
    phone: '000 000 003',
    tax_id: '0000000003',
    address: 'ul. Wymyślona 31, 00-000 Zmyślin',
  },
  {
    id: 'siedem-stogow',
    name: 'Gospodarstwo Siedem Stogów',
    person: 'Halina',
    email: 'siedem.stogow@example.com',
    phone: '000 000 004',
    tax_id: '0000000004',
    address: 'Zmyślin Dolny 12, 00-000 Zmyślin',
  },
];

/** Who has written about what. The moments and what has become of each are in src/domain, the same for every language. */
export const SAMPLES = {
  customers: CUSTOMERS,
  messages: SAMPLE_MESSAGES,
  readings: SAMPLE_READINGS,
  documents: SAMPLE_DOCUMENTS,
  unread: { id: 'wiata', customer_id: 'siedem-sekow', subject: 'Plandeki na wiatę' },
  unreadWithDocument: { id: 'oslony-stodoly', customer_id: 'siedem-stogow', subject: 'Osłony na stodołę (PDF)' },
  read: [
    { id: 'ogrodek', customer_id: 'cztery-parasole', subject: 'Osłony ogródka na zimę' },
    { id: 'naczepa', customer_id: 'trzy-osie', subject: 'Plandeka na przyczepę' },
    { id: 'slomiane-bele', customer_id: 'siedem-stogow', subject: 'Przykrycie na bele' },
  ],
  waitingForOwner: { id: 'rampa', customer_id: 'trzy-osie', subject: 'Osłony rampy' },
  ordered: {
    done: { id: 'pryzma', customer_id: 'siedem-stogow', subject: 'Plandeka na pryzmę' },
    ready: { id: 'burty', customer_id: 'trzy-osie', subject: 'Plandeka na burty' },
    inSewing: { id: 'brama-hali', customer_id: 'siedem-sekow', subject: 'Zasłony do hali' },
    toSew: { id: 'taras', customer_id: 'cztery-parasole', subject: 'Osłony na taras' },
  },
};
