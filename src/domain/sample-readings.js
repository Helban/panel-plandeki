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
  pryzma: {
    items: [{
      ...tarpaulin,
      quantity: 1,
      width: 12,
      height: 8,
      color: 'czarny',
      eyeletSpacing: 1,
      eyeletUnit: 'm',
      installation: true,
      sourceText: 'jedną plandekę 12 x 8 m, czarną, oczka co metr',
    }],
  },
  burty: {
    items: [{
      ...tarpaulin,
      quantity: 1,
      width: 8,
      height: 2.6,
      color: 'czerwony',
      eyeletSpacing: 40,
      eyeletUnit: 'cm',
      sourceText: '1 plandekę 8 m na 2,6 m, czerwona, oczka co 40 cm',
    }],
  },
  'brama-hali': {
    items: [{
      ...tarpaulin,
      quantity: 3,
      width: 4,
      height: 4,
      color: 'niebieski',
      eyeletSpacing: 50,
      eyeletUnit: 'cm',
      installation: true,
      sourceText: '3 zasłony 4 x 4 m, niebieskie, oczka co 50 cm',
    }],
  },
  taras: {
    items: [{
      ...tarpaulin,
      quantity: 2,
      width: 5,
      height: 2.5,
      color: 'beżowy',
      eyeletSpacing: 50,
      eyeletUnit: 'cm',
      installation: true,
      sourceText: '2 sztuki 5 x 2,5 m, beżowe, oczka co 50 cm',
    }],
  },
};
