const columnsOf = (record) => Object.keys(record);

/** Table and column names come from our own sample data, never from a request. */
const insert = (sql, table, record) => {
  const columns = columnsOf(record);
  const placeholders = columns.map(() => '?').join(', ');
  sql.exec(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, ...Object.values(record));
};

export const insertAll = (sql, tables) => {
  for (const [table, records] of Object.entries(tables)) {
    for (const record of records) insert(sql, table, record);
  }
};

/** The same database, with a count of the rows written through it: the platform has a limit on them, not on the changes. */
export const countingRows = (sql) => {
  const cursors = [];
  return {
    sql: {
      exec: (...query) => {
        const cursor = sql.exec(...query);
        cursors.push(cursor);
        return cursor;
      },
    },
    rowsWritten: () => cursors.reduce((sum, cursor) => sum + cursor.rowsWritten, 0),
  };
};

export const loadPanelRecords = (sql) => ({
  customers: sql.exec('SELECT * FROM customers').toArray(),
  enquiries: sql.exec('SELECT * FROM enquiries').toArray(),
  catalogue_items: sql.exec('SELECT * FROM catalogue_items').toArray(),
  readings: sql.exec('SELECT * FROM readings').toArray(),
  enquiry_lines: sql.exec('SELECT * FROM enquiry_lines').toArray(),
  quotes: sql.exec('SELECT * FROM quotes').toArray(),
  quote_lines: sql.exec('SELECT * FROM quote_lines').toArray(),
  orders: sql.exec('SELECT * FROM orders').toArray(),
  events: sql.exec('SELECT * FROM events').toArray(),
  bells: sql.exec('SELECT * FROM bells').toArray(),
});
