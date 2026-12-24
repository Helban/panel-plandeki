import { COMPARED_FIELDS } from '../domain/differences.js';

const text = { type: 'string' };
const optionalNumber = { type: ['number', 'null'] };
const lengthUnit = { type: 'string', enum: ['mm', 'cm', 'm', 'INNA', 'BRAK'] };

/** Every property is required: a model can skip an optional one even when the message has a value for it. */
const record = (properties) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

/**
 * The shape of a reading. At most 16 properties may allow null, so only the numbers and the installation do;
 * a missing text is an empty string. The API refuses `minimum` and `maximum`: ranges are checked in the domain code.
 */
const schemaWith = (catalogueCodes, addedToItem) => record({
  subject: text,
  customer: record({ company: text, person: text, email: text, phone: text, taxId: text }),
  address: text,
  deadline: text,
  items: {
    type: 'array',
    items: record({
      sourceText: text,
      name: text,
      catalogueCode: { type: 'string', enum: [...catalogueCodes, 'BRAK'] },
      quantity: optionalNumber,
      quantityUnit: text,
      width: optionalNumber,
      widthUnit: lengthUnit,
      height: optionalNumber,
      heightUnit: lengthUnit,
      color: text,
      eyeletSpacing: optionalNumber,
      eyeletUnit: lengthUnit,
      conflict: text,
      installation: { type: ['boolean', 'null'] },
      ...addedToItem,
    }),
  },
});

export const readingSchema = (catalogueCodes) => schemaWith(catalogueCodes, {});

/** The same for a message that came with a document, with what the two say differently. */
export const documentReadingSchema = (catalogueCodes) => schemaWith(catalogueCodes, {
  seenIn: { type: 'string', enum: ['WIADOMOSC', 'DOKUMENT', 'OBA'] },
  differences: {
    type: 'array',
    items: record({ field: { type: 'string', enum: COMPARED_FIELDS }, inMessage: text, inDocument: text }),
  },
});
