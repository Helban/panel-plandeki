/**
 * Raise it with every change of the tables or of the sample data. A copy made by an older version is
 * treated as expired: demo data is not worth migrating.
 */
export const COPY_VERSION = 17;

export const TABLES = [
  `CREATE TABLE meta (
    version INTEGER NOT NULL,
    secret_digest BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    live_readings INTEGER NOT NULL,
    role TEXT NOT NULL,
    rows_written INTEGER NOT NULL,
    language TEXT NOT NULL
  )`,
  `CREATE TABLE bells (
    role TEXT PRIMARY KEY,
    seen_at INTEGER NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    person TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL,
    tax_id TEXT NOT NULL,
    address TEXT NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE enquiries (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES customers (id),
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    document TEXT NOT NULL,
    address TEXT NOT NULL,
    status TEXT NOT NULL,
    received_at INTEGER NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE catalogue_items (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    price_net INTEGER NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE readings (
    enquiry_id TEXT PRIMARY KEY REFERENCES enquiries (id),
    raw TEXT,
    origin TEXT NOT NULL,
    model TEXT,
    problem TEXT,
    read_at INTEGER NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE enquiry_lines (
    id TEXT PRIMARY KEY,
    enquiry_id TEXT NOT NULL REFERENCES enquiries (id),
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    catalogue_code TEXT REFERENCES catalogue_items (code),
    quantity INTEGER,
    quantity_unit TEXT NOT NULL,
    width_mm INTEGER,
    height_mm INTEGER,
    color TEXT NOT NULL,
    eyelet_spacing_mm INTEGER,
    installation INTEGER,
    source_text TEXT NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE quotes (
    number INTEGER PRIMARY KEY,
    enquiry_id TEXT NOT NULL REFERENCES enquiries (id),
    status TEXT NOT NULL,
    link_secret TEXT UNIQUE,
    net INTEGER NOT NULL,
    vat INTEGER NOT NULL,
    gross INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    approved_at INTEGER,
    sent_at INTEGER,
    answered_at INTEGER
  )`,
  `CREATE TABLE quote_lines (
    quote_number INTEGER NOT NULL REFERENCES quotes (number),
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    unit TEXT NOT NULL,
    price_net INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    width_mm INTEGER,
    height_mm INTEGER,
    color TEXT NOT NULL,
    eyelet_spacing_mm INTEGER,
    material_net INTEGER NOT NULL,
    installation_net INTEGER NOT NULL,
    PRIMARY KEY (quote_number, position)
  ) WITHOUT ROWID`,
  // The key is the quote: whatever happens, one accepted quote makes one order.
  `CREATE TABLE orders (
    quote_number INTEGER PRIMARY KEY REFERENCES quotes (number),
    stage TEXT NOT NULL,
    day TEXT NOT NULL,
    address TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  // The values have no type: they are what stood in the field, a number or a word.
  `CREATE TABLE events (
    id INTEGER PRIMARY KEY,
    enquiry_id TEXT NOT NULL REFERENCES enquiries (id),
    happened_at INTEGER NOT NULL,
    actor TEXT NOT NULL,
    kind TEXT NOT NULL,
    line_position INTEGER,
    field TEXT,
    old_value,
    new_value
  )`,
];
