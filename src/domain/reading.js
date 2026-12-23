import { toMillimetres } from './units.js';

const NO_MATCH = 'BRAK';

const storedFlag = (flag) => (flag === null ? null : Number(flag));

/** Turns a raw reading into rows of enquiry_lines. Codes that are not in our catalogue count as no match. */
export const linesFromReading = (enquiryId, reading, catalogueCodes) =>
  reading.items.map((item, index) => ({
    id: `${enquiryId}-${index + 1}`,
    enquiry_id: enquiryId,
    position: index + 1,
    name: item.name,
    catalogue_code: item.catalogueCode !== NO_MATCH && catalogueCodes.includes(item.catalogueCode)
      ? item.catalogueCode
      : null,
    quantity: item.quantity,
    width_mm: toMillimetres({ value: item.width, unit: item.sizeUnit }),
    height_mm: toMillimetres({ value: item.height, unit: item.sizeUnit }),
    color: item.color,
    eyelet_spacing_mm: toMillimetres({ value: item.eyeletSpacing, unit: item.eyeletUnit }),
    installation: storedFlag(item.installation),
    source_text: item.sourceText,
  }));
