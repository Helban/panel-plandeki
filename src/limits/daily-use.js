import { DurableObject } from 'cloudflare:workers';

const DAY_MS = 24 * 60 * 60 * 1000;
const EVERYBODY = 'everybody';

const TABLES = [
  'CREATE TABLE day (number INTEGER NOT NULL, secret BLOB NOT NULL)',
  'CREATE TABLE uses (kind TEXT NOT NULL, user TEXT NOT NULL, used INTEGER NOT NULL, PRIMARY KEY (kind, user)) WITHOUT ROWID',
];

const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, '0')).join('');

/** The address under a key that is thrown away with the day, so nothing kept here leads back to a person. */
const pseudonym = async (secret, address) => {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(address)));
};

/**
 * What has been used up today (UTC), by one address and by everybody. There is one such object for the whole
 * demo: deleting a visitor's copy does not touch it.
 */
export class DailyUse extends DurableObject {
  /** Takes one use, or returns false and takes nothing when either limit has been reached. */
  async reserve(kind, { address, perAddress, perDay = Infinity }) {
    const user = await pseudonym(await this.#secretOfToday(), address);
    return this.ctx.storage.transactionSync(() => {
      if (this.#used(kind, user) >= perAddress || this.#used(kind, EVERYBODY) >= perDay) return false;
      this.#add(kind, user);
      this.#add(kind, EVERYBODY);
      return true;
    });
  }

  async alarm() {
    await this.ctx.storage.deleteAll();
  }

  async #secretOfToday() {
    const today = Math.floor(Date.now() / DAY_MS);
    const { sql } = this.ctx.storage;
    // The alarm may come late, and then yesterday's numbers must not count for today.
    if (this.#hasTables() && sql.exec('SELECT number FROM day').one().number !== today) await this.ctx.storage.deleteAll();
    if (!this.#hasTables()) {
      for (const table of TABLES) sql.exec(table);
      sql.exec('INSERT INTO day VALUES (?, ?)', today, crypto.getRandomValues(new Uint8Array(32)));
      await this.ctx.storage.setAlarm((today + 1) * DAY_MS);
    }
    return sql.exec('SELECT secret FROM day').one().secret;
  }

  #hasTables() {
    return this.ctx.storage.sql.exec("SELECT COUNT(*) AS found FROM sqlite_master WHERE type = 'table' AND name = 'day'").one().found === 1;
  }

  #used(kind, user) {
    return this.ctx.storage.sql.exec('SELECT used FROM uses WHERE kind = ? AND user = ?', kind, user).toArray()[0]?.used ?? 0;
  }

  #add(kind, user) {
    this.ctx.storage.sql.exec(
      'INSERT INTO uses VALUES (?, ?, 1) ON CONFLICT (kind, user) DO UPDATE SET used = used + 1',
      kind,
      user,
    );
  }
}
