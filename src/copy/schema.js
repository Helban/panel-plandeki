/**
 * Raise it with every change of the tables or of the sample data. A copy made by an older version is
 * treated as expired: demo data is not worth migrating.
 */
export const COPY_VERSION = 2;

export const TABLES = [
  `CREATE TABLE meta (
    version INTEGER NOT NULL,
    secret_digest BLOB NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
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
    raw TEXT NOT NULL,
    origin TEXT NOT NULL,
    model TEXT,
    read_at INTEGER NOT NULL
  ) WITHOUT ROWID`,
  `CREATE TABLE enquiry_lines (
    id TEXT PRIMARY KEY,
    enquiry_id TEXT NOT NULL REFERENCES enquiries (id),
    position INTEGER NOT NULL,
    name TEXT NOT NULL,
    catalogue_code TEXT REFERENCES catalogue_items (code),
    quantity INTEGER,
    width_mm INTEGER,
    height_mm INTEGER,
    color TEXT NOT NULL,
    eyelet_spacing_mm INTEGER,
    installation INTEGER,
    source_text TEXT NOT NULL
  ) WITHOUT ROWID`,
];
