/** Invented prices, net, in grosze. `covers` tells the reader what fits the item; without it nothing is matched to it. */
export const CATALOGUE = [
  {
    code: 'PL-650',
    name: 'Plandeka PVC 650 g',
    unit: 'm2',
    priceNet: 4500,
    covers: 'Any opaque tarpaulin, cover or curtain sewn to size, without printing, when the message names no other material.',
  },
  {
    code: 'PL-PRZ',
    name: 'Plandeka przezroczysta',
    unit: 'm2',
    priceNet: 6200,
    covers: 'The same out of clear, see-through film.',
  },
  { code: 'MONTAZ', name: 'Montaż u klienta', unit: 'piece', priceNet: 12000 },
];

/** What a line can be matched to: installation is a property of a line, not a thing to order on its own. */
export const SOLD_BY_SIZE = CATALOGUE.filter(({ covers }) => covers);

/** Returns null for anything a line cannot be matched to. */
export const parseCatalogueCode = (code) => (SOLD_BY_SIZE.some((item) => item.code === code) ? code : null);

export const CATALOGUE_CODES = CATALOGUE.map(({ code }) => code);
