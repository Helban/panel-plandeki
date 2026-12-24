const APPROVAL_LIMIT_NET = 500_000;

/** Only above the limit: a quote for exactly 5 000 zł goes out without asking the owner. */
export const needsApproval = ({ net }) => net > APPROVAL_LIMIT_NET;

const quoteLine = (line, number) => ({
  quote_number: number,
  position: line.position,
  name: line.item.name,
  unit: line.item.unit,
  price_net: line.item.priceNet,
  quantity: line.quantity,
  width_mm: line.widthMm,
  height_mm: line.heightMm,
  color: line.color,
  eyelet_spacing_mm: line.eyeletSpacingMm,
  material_net: line.price.materialNet,
  installation_net: line.price.installationNet,
});

/**
 * A quote is a copy of the priced lines: a later change of the catalogue or of the enquiry must not
 * reach a quote the customer has already seen.
 */
export const quoteRecords = (enquiry, { number, createdAt, status = 'draft', approvedAt = null }) => ({
  quotes: [{
    number,
    enquiry_id: enquiry.id,
    status,
    link_secret: null,
    ...enquiry.total,
    created_at: createdAt,
    approved_at: approvedAt,
    sent_at: null,
    answered_at: null,
  }],
  quote_lines: enquiry.lines.map((line) => quoteLine(line, number)),
});

const lineView = (row) => ({
  position: row.position,
  quantity: row.quantity,
  widthMm: row.width_mm,
  heightMm: row.height_mm,
  color: row.color,
  eyeletSpacingMm: row.eyelet_spacing_mm,
  item: { name: row.name, unit: row.unit, priceNet: row.price_net },
  price: {
    materialNet: row.material_net,
    installationNet: row.installation_net,
    net: row.material_net + row.installation_net,
  },
});

/** What the customer may see. The office gets the same and more, see panel-view.js. */
export const customerQuoteView = (quote, { customer, lines }) => ({
  number: quote.number,
  status: quote.status,
  sentAt: quote.sent_at,
  answeredAt: quote.answered_at,
  customer: { name: customer.name, person: customer.person, address: customer.address },
  lines: lines.toSorted((a, b) => a.position - b.position).map(lineView),
  total: { net: quote.net, vat: quote.vat, gross: quote.gross },
});
