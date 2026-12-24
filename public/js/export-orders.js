import { announce, element } from './dom.js';
import { ordersCsv } from './orders-csv.js';
import texts from './texts/pl.js';

const isoDay = new Intl.DateTimeFormat('sv-SE');

const download = (orders) => {
  const address = URL.createObjectURL(new Blob([ordersCsv(orders)], { type: 'text/csv;charset=utf-8' }));
  element('a', { href: address, download: texts.csv.fileName(isoDay.format()) }).click();
  // Safari still reads the file after the click has returned.
  setTimeout(() => URL.revokeObjectURL(address), 60_000);
  announce(texts.ordersExported(orders.length));
};

/** The file is made on the page, out of the orders this role has been given anyway. */
export const exportButton = (orders) => {
  const button = element('button', { type: 'button', id: 'export-orders' }, texts.exportOrders);
  button.addEventListener('click', () => download(orders));
  return button;
};
