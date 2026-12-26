import { daysIn } from '../../domain/calendar.js';
import { CATALOGUE } from './catalogue.js';
import { documentInstructions } from './document-instructions.js';
import { isHoliday } from './holidays.js';
import { readingInstructions } from './instructions.js';
import { SAMPLES } from './samples.js';
import { WORDS } from './words.js';

export default {
  language: 'pl',
  dayOf: daysIn('Europe/Warsaw'),
  isHoliday,
  vatPercent: 23,
  approvalLimitNet: 500_000,
  catalogue: CATALOGUE,
  codes: { usual: 'PL-650', installation: 'MONTAZ' },
  own: { enquiryId: 'nowe-', customerId: 'klient-', copyMark: ' (kopia)', unnamedSubject: 'Zapytanie z pliku PDF' },
  words: WORDS,
  readingInstructions,
  documentInstructions,
  samples: SAMPLES,
};
