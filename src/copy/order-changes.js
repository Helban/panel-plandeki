import { recordEvent } from './events.js';
import { Refusal } from './refusal.js';

const orderNumbered = (sql, number) => {
  const [order] = sql.exec(
    'SELECT orders.*, quotes.enquiry_id FROM orders JOIN quotes ON quotes.number = orders.quote_number WHERE quote_number = ?',
    number,
  ).toArray();
  if (!order) throw new Refusal('badRequest');
  return order;
};

/** Any stage may follow any other: things get sent back for repair, and a wrong click has to be undone. */
export const moveOrder = (sql, number, stage) => {
  const order = orderNumbered(sql, number);
  if (order.stage === stage) return false;
  sql.exec('UPDATE orders SET stage = ? WHERE quote_number = ?', stage, number);
  recordEvent(sql, order.enquiry_id, { actor: 'office', kind: 'stageMoved', from: order.stage, to: stage });
  return true;
};

/** An empty day takes the date off. */
export const setOrderDay = (sql, number, day) => {
  const order = orderNumbered(sql, number);
  if (order.day === day) return false;
  sql.exec('UPDATE orders SET day = ? WHERE quote_number = ?', day, number);
  recordEvent(sql, order.enquiry_id, { actor: 'office', kind: 'daySet', from: order.day, to: day });
  return true;
};
