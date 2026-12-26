import { soldBySize } from './catalogue.js';
import { bellView } from './bell.js';
import { crewOrder } from './crew-view.js';
import { customerCards } from './customers.js';
import { guideView } from './guide.js';
import { historyView } from './history.js';
import { isFromDocument } from './differences.js';
import { lineIssues } from './line-issues.js';
import { orderView } from './orders.js';
import { priceLine, priceTotal } from './price.js';
import { customerQuoteView } from './quote.js';
import { clip, statedIn } from './reading.js';
import { may } from './roles.js';
import { todayView } from './today.js';

const lineFields = (row) => ({
  id: row.id,
  position: row.position,
  name: row.name,
  catalogueCode: row.catalogue_code,
  quantity: row.quantity,
  quantityUnit: row.quantity_unit,
  widthMm: row.width_mm,
  heightMm: row.height_mm,
  color: row.color,
  eyeletSpacingMm: row.eyelet_spacing_mm,
  installation: row.installation === null ? null : row.installation === 1,
  sourceText: row.source_text,
});

const lineView = (row, { catalogue, enquiryBody, readItems, correctedPositions, edition }) => {
  const line = lineFields(row);
  const item = catalogue.get(line.catalogueCode);
  // A line typed by hand has a position after the last one that was read.
  const readItem = readItems[line.position - 1] ?? null;
  const issues = lineIssues(line, item, { enquiryBody, readItem, isCorrected: correctedPositions.has(line.position), edition });
  const isPriceable = !issues.some((issue) => issue.blocking);
  return {
    ...line,
    item: item ?? null,
    isFromDocument: readItem !== null && isFromDocument(readItem, edition),
    eyeletsStated: readItem && statedIn(readItem, edition).eyeletSpacingMm?.text,
    issues,
    price: isPriceable ? priceLine(line, { item, installation: catalogue.get(edition.codes.installation) }) : null,
  };
};

/** A file of the visitor's own is never here: the page has it as long as it stays open. */
const documentView = ({ id, document }, { samples }) => {
  if (document === 'none') return null;
  return document === 'sample' ? { isOwn: false, ...samples.documents[id] } : { isOwn: true };
};

const enquiryView = (enquiry, { customer, catalogue, lines, reading, events, latestQuote, edition }) => {
  const read = reading?.raw ? JSON.parse(reading.raw) : null;
  const correctedPositions = new Set(events.filter(({ kind }) => kind === 'lineCorrected').map((event) => event.line_position));
  const lineViews = lines
    .toSorted((a, b) => a.position - b.position)
    .map((row) => lineView(row, { catalogue, enquiryBody: enquiry.body, readItems: read?.items ?? [], correctedPositions, edition }));
  const isPriced = lineViews.length > 0 && lineViews.every((line) => line.price);
  return {
    id: enquiry.id,
    subject: enquiry.subject,
    body: enquiry.body,
    document: documentView(enquiry, edition),
    status: enquiry.status,
    receivedAt: enquiry.received_at,
    customer: { id: customer.id, name: customer.name, person: customer.person, email: customer.email },
    readingOrigin: reading?.origin ?? null,
    itemsRead: read?.items.length ?? null,
    readingProblem: reading?.problem ?? null,
    deadline: clip(read?.deadline ?? ''),
    lines: lineViews,
    // One unknown size means no total at all: a partial sum would look like the price.
    total: isPriced ? priceTotal(lineViews.map((line) => line.price.net), edition) : null,
    quote: latestQuote ? { number: latestQuote.number, status: latestQuote.status } : null,
  };
};

const quoteView = (quote, { enquiry, customer, lines }) => ({
  ...customerQuoteView(quote, { customer, lines }),
  customer: { id: customer.id, name: customer.name, person: customer.person, address: customer.address },
  enquiry: { id: enquiry.id, subject: enquiry.subject },
  createdAt: quote.created_at,
  approvedAt: quote.approved_at,
  linkSecret: quote.link_secret,
});

const byId = (records) => new Map(records.map((record) => [record.id, record]));

const quoteViews = (records, { customers, enquiries }) =>
  records.quotes.map((quote) => {
    const enquiry = enquiries.get(quote.enquiry_id);
    return quoteView(quote, {
      enquiry,
      customer: customers.get(enquiry.customer_id),
      lines: records.quote_lines.filter((line) => line.quote_number === quote.number),
    });
  });

const orderViews = (records, { customers, enquiries, enquiriesShown, quotes, now, edition }) =>
  records.orders.map((order) => {
    const quote = quotes.find(({ number }) => number === order.quote_number);
    const enquiry = enquiries.get(quote.enquiry.id);
    return orderView(order, {
      quote,
      enquiry,
      customer: customers.get(enquiry.customer_id),
      deadline: enquiriesShown.find(({ id }) => id === enquiry.id).deadline,
      now,
      edition,
      history: historyView(enquiry, records.events.filter((event) => event.enquiry_id === enquiry.id)),
    });
  });

/** Every enquiry with its lines priced, the newest first. */
export const enquiryViews = (records, edition) => {
  const customers = byId(records.customers);
  const readings = new Map(records.readings.map((reading) => [reading.enquiry_id, reading]));
  const catalogue = new Map(records.catalogue_items.map(({ code, name, unit, price_net: priceNet }) =>
    [code, { name, unit, priceNet }]));
  return records.enquiries
    .toSorted((a, b) => b.received_at - a.received_at)
    .map((enquiry) => enquiryView(enquiry, {
      edition,
      customer: customers.get(enquiry.customer_id),
      catalogue,
      lines: records.enquiry_lines.filter((line) => line.enquiry_id === enquiry.id),
      reading: readings.get(enquiry.id),
      events: records.events.filter((event) => event.enquiry_id === enquiry.id),
      latestQuote: records.quotes
        .filter((quote) => quote.enquiry_id === enquiry.id)
        .toSorted((a, b) => b.number - a.number)[0],
    }));
};

/**
 * Shapes stored records into what the page shows to one role. The sample data and a copy go through the
 * same code. The crew gets no enquiries and no quotes, because both are about money.
 */
export const panelView = (records, { role, now, startedAt, edition }) => {
  const customers = byId(records.customers);
  const enquiries = byId(records.enquiries);
  const quotes = quoteViews(records, { customers, enquiries });
  const enquiriesShown = enquiryViews(records, edition);
  const orders = orderViews(records, { customers, enquiries, enquiriesShown, quotes, now, edition });
  const shared = { role, bell: bellView(records, role), guide: guideView(records, { enquiries: enquiriesShown, startedAt, edition }) };
  if (role === 'crew') return { ...shared, orders: orders.map(crewOrder) };
  const desk = { enquiries: enquiriesShown, quotes, orders };
  return {
    ...shared,
    ...desk,
    catalogue: soldBySize(edition).map(({ code, name }) => ({ code, name })),
    customers: customerCards(records),
    ...(may(role, 'seeToday') && { today: todayView(desk, now, edition) }),
  };
};

/** The one quote a customer opens by link, without anything else from the panel. */
export const customerView = (records, number) => {
  const quote = records.quotes.find((candidate) => candidate.number === number);
  const enquiry = records.enquiries.find(({ id }) => id === quote.enquiry_id);
  return customerQuoteView(quote, {
    customer: records.customers.find(({ id }) => id === enquiry.customer_id),
    lines: records.quote_lines.filter((line) => line.quote_number === number),
  });
};
