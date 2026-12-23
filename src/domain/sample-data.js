import { panelView } from './panel-view.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// Invented on purpose and visibly so: example.com addresses, zero phone numbers, tax ids whose
// check digit is wrong and a town that does not exist.
const CUSTOMERS = [
  {
    id: 'siedem-sekow',
    name: 'Skład Drewna Siedem Sęków',
    person: 'Marek, plac',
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

const enquiries = (now) => [
  {
    id: 'wiata',
    customer_id: 'siedem-sekow',
    subject: 'Plandeki na wiatę, prośba o cenę',
    body: 'Dzień dobry, potrzebujemy plandek na wiatę magazynową. 6 sztuk 4 x 3 m, szare, oczka co 50 cm, '
      + 'i jedna większa na wjazd, szerokość 5 m, też szara. Montaż u nas na placu, najlepiej w ciągu trzech '
      + 'tygodni. Ile to wyjdzie?',
    status: 'new',
    received_at: now - 2 * HOUR_MS,
  },
  {
    id: 'ogrodek',
    customer_id: 'cztery-parasole',
    subject: 'Osłony ogródka na zimę',
    body: 'Hej, chcemy zasłonić ogródek od wiatru. Dwie plandeki przezroczyste 3,5 m na 2,2 m, oczka co 30 cm. '
      + 'Zawiesimy sami.',
    status: 'read',
    received_at: now - DAY_MS - 3 * HOUR_MS,
  },
  {
    id: 'naczepa',
    customer_id: 'trzy-osie',
    subject: 'Plandeka na przyczepę',
    body: 'Proszę o wycenę plandeki na przyczepę, 6 m x 2,5 m, granatowa, oczka co 25 cm. Jedna sztuka, odbiór '
      + 'własny.',
    status: 'read',
    received_at: now - 3 * DAY_MS,
  },
  {
    id: 'slomiane-bele',
    customer_id: 'siedem-stogow',
    subject: 'Przykrycie na bele',
    body: 'Dzień dobry, trzeba nam przykryć słomę. 3 plandeki 8 na 6 metrów, zielone, oczka co metr. Bez montażu.',
    status: 'read',
    received_at: now - 5 * DAY_MS,
  },
];

/** Every date is counted from `now`, so the panel never looks abandoned. */
export const sampleRecords = (now) => ({ customers: CUSTOMERS, enquiries: enquiries(now) });

export const samplePanel = (now) => panelView(sampleRecords(now));
