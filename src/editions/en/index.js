import { daysIn } from '../../domain/calendar.js';
import { CATALOGUE } from './catalogue.js';
import { documentInstructions } from './document-instructions.js';
import { isHoliday } from './holidays.js';
import { readingInstructions } from './instructions.js';
import { SAMPLES } from './samples.js';
import { WORDS } from './words.js';

export default {
  language: 'en',
  dayOf: daysIn('Europe/London'),
  isHoliday,
  vatPercent: 20,
  approvalLimitNet: 250_000,
  catalogue: CATALOGUE,
  codes: { usual: 'TARP-650', installation: 'FITTING' },
  own: { enquiryId: 'new-', customerId: 'customer-', copyMark: ' (copy)', unnamedSubject: 'Enquiry from a PDF' },
  words: WORDS,
  readingInstructions,
  documentInstructions,
  samples: SAMPLES,
};
