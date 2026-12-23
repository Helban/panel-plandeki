/**
 * Raise it with every change of the tables or of the sample data. A copy made by an older version is
 * treated as expired: demo data is not worth migrating.
 */
export const COPY_VERSION = 1;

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
];
