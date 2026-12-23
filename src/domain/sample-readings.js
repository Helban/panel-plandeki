// Typed in by hand in the shape the model will return. Real, uncorrected model output replaces them
// before the demo is published.
const tarpaulin = {
  name: 'Plandeka',
  catalogueCode: 'PL-650',
  sizeUnit: 'm',
  eyeletSpacing: null,
  eyeletUnit: 'BRAK',
  installation: false,
};

export const SAMPLE_READINGS = {
  wiata: {
    items: [
      {
        ...tarpaulin,
        quantity: 6,
        width: 4,
        height: 3,
        color: 'szary',
        eyeletSpacing: 50,
        eyeletUnit: 'cm',
        installation: true,
        sourceText: '6 sztuk 4 x 3 m, szare, oczka co 50 cm',
      },
      {
        ...tarpaulin,
        quantity: 1,
        width: 5,
        height: null,
        color: 'szary',
        installation: true,
        sourceText: 'jedna większa na wjazd, szerokość 5 m, też szara',
      },
    ],
  },
  ogrodek: {
    items: [{
      ...tarpaulin,
      name: 'Plandeka przezroczysta',
      catalogueCode: 'PL-PRZ',
      quantity: 2,
      width: 3.5,
      height: 2.2,
      color: 'przezroczysty',
      eyeletSpacing: 30,
      eyeletUnit: 'cm',
      sourceText: 'Dwie plandeki przezroczyste 3,5 m na 2,2 m, oczka co 30 cm',
    }],
  },
  naczepa: {
    items: [{
      ...tarpaulin,
      quantity: 1,
      width: 6,
      height: 2.5,
      color: 'granatowy',
      eyeletSpacing: 25,
      eyeletUnit: 'cm',
      sourceText: 'plandeki na przyczepę, 6 m x 2,5 m, granatowa, oczka co 25 cm',
    }],
  },
  'slomiane-bele': {
    items: [{
      ...tarpaulin,
      quantity: 3,
      width: 8,
      height: 6,
      color: 'zielony',
      eyeletSpacing: 1,
      eyeletUnit: 'm',
      sourceText: '3 plandeki 8 na 6 metrów, zielone, oczka co metr',
    }],
  },
};
