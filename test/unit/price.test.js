import assert from 'node:assert/strict';
import { test } from 'node:test';
import { priceLine, priceTotal } from '../../src/domain/price.js';
import { editionIn } from '../../src/editions/index.js';

const TARPAULIN = { unit: 'm2', priceNet: 4500 };
const INSTALLATION = { unit: 'piece', priceNet: 12000 };
const totalOf = (lineNets) => priceTotal(lineNets, editionIn('pl'));
const line = (quantity, widthMm, heightMm, installation = true) => ({ quantity, widthMm, heightMm, installation });
const netOf = (...args) => priceLine(line(...args), { item: TARPAULIN, installation: INSTALLATION });

test('the enquiry from the script costs 4 755,00 net, 1 093,65 VAT, 5 848,65 gross', () => {
  const six = netOf(6, 4000, 3000);
  const one = netOf(1, 5000, 3000);
  assert.deepEqual(six, { materialNet: 324000, installationNet: 72000, net: 396000 });
  assert.deepEqual(one, { materialNet: 67500, installationNet: 12000, net: 79500 });
  assert.deepEqual(totalOf([six.net, one.net]), { net: 475500, vat: 109365, gross: 584865 });
});

test('twelve pieces instead of six cost 8 715,00 net', () => {
  assert.equal(totalOf([netOf(12, 4000, 3000).net, netOf(1, 5000, 3000).net]).net, 871500);
});

test('without installation only the material is charged', () => {
  assert.deepEqual(netOf(1, 1000, 1000, false), { materialNet: 4500, installationNet: 0, net: 4500 });
});

test('half a grosz goes up, less than half goes down', () => {
  const oneGroszPerMetre = { item: { unit: 'm2', priceNet: 1 }, installation: INSTALLATION };
  assert.equal(priceLine(line(1, 1000, 500, false), oneGroszPerMetre).net, 1);
  assert.equal(priceLine(line(1, 1000, 499, false), oneGroszPerMetre).net, 0);
  assert.equal(totalOf([50]).vat, 12);
  assert.equal(totalOf([2]).vat, 0);
});

test('an item sold by the piece ignores sizes', () => {
  const byPiece = { item: { unit: 'piece', priceNet: 1999 }, installation: INSTALLATION };
  assert.equal(priceLine(line(3, null, null, false), byPiece).net, 5997);
});

test('the largest correction allowed is still exact', () => {
  assert.equal(netOf(10_000, 999_999, 999_999, false).materialNet, 44_999_910_000_045);
});
