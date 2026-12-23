import { DurableObject } from 'cloudflare:workers';
import { panelView } from '../domain/panel-view.js';
import { sampleRecords, storedReadingOf } from '../domain/sample-data.js';
import { insertAll, loadPanelRecords } from './records.js';
import { COPY_VERSION, TABLES } from './schema.js';

const ALARM_RETRY_MS = 60 * 60 * 1000;

const digestOf = (secret) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));

// Outcomes are plain objects because an Error subclass does not survive the call back to the Worker.
const refused = (reason) => ({ ok: false, reason });

/** Thrown inside a change, so that whatever the change has already written is rolled back. */
class Refusal extends Error {}

/**
 * One visitor's private panel. Only create() may write to an object that has no tables yet: an old
 * cookie or a made-up id must not bring an empty object to life.
 */
export class VisitorCopy extends DurableObject {
  async create(secret) {
    const digest = await digestOf(secret);
    if (this.#hasTables()) throw new Error('This copy already exists');

    const now = Date.now();
    const { sql } = this.ctx.storage;
    for (const table of TABLES) sql.exec(table);
    sql.exec('INSERT INTO meta VALUES (?, ?, ?, ?)', COPY_VERSION, digest, now, now);
    insertAll(sql, sampleRecords(now));
    await this.#scheduleRemoval(now);
  }

  async read(secret) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();
    return this.#panel();
  }

  async readEnquiry(secret, enquiryId) {
    return this.#change(secret, (sql) => {
      const [enquiry] = sql.exec('SELECT status FROM enquiries WHERE id = ?', enquiryId).toArray();
      const stored = storedReadingOf(enquiryId, Date.now());
      if (!enquiry || !stored) throw new Refusal('badRequest');
      // Reading again would throw away the corrections made since.
      if (enquiry.status !== 'new') throw new Refusal('alreadyRead');

      insertAll(sql, stored);
      sql.exec("UPDATE enquiries SET status = 'read' WHERE id = ?", enquiryId);
    });
  }

  /** `correction` comes from parseCorrection, so its column is one of ours. */
  async correctLine(secret, lineId, { column, stored }) {
    return this.#change(secret, (sql) => {
      const { rowsWritten } = sql.exec(`UPDATE enquiry_lines SET ${column} = ? WHERE id = ?`, stored, lineId);
      if (rowsWritten === 0) throw new Refusal('badRequest');
    });
  }

  async remove(secret) {
    const digest = await digestOf(secret);
    if (this.#opensWith(digest)) await this.ctx.storage.deleteAll();
  }

  async alarm() {
    if (!this.#hasTables()) return;
    try {
      if (this.#isOutdated()) await this.ctx.storage.deleteAll();
      else await this.#scheduleRemoval(this.#meta().updated_at);
    } catch (error) {
      // An alarm that keeps throwing is dropped after six retries, and the copy would stay for good.
      console.error(JSON.stringify({ message: 'removing a copy failed', error: String(error) }));
      await this.ctx.storage.setAlarm(Date.now() + ALARM_RETRY_MS);
    }
  }

  /** `apply` runs synchronously and throws a Refusal when nothing may change. */
  async #change(secret, apply) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();

    const { sql } = this.ctx.storage;
    try {
      this.ctx.storage.transactionSync(() => apply(sql));
    } catch (error) {
      if (error instanceof Refusal) return refused(error.message);
      throw error;
    }

    const now = Date.now();
    sql.exec('UPDATE meta SET updated_at = ?', now);
    await this.#scheduleRemoval(now);
    return this.#panel();
  }

  #panel() {
    return { ok: true, panel: panelView(loadPanelRecords(this.ctx.storage.sql)) };
  }

  #hasTables() {
    const query = "SELECT COUNT(*) AS found FROM sqlite_master WHERE type = 'table' AND name = 'meta'";
    return this.ctx.storage.sql.exec(query).one().found === 1;
  }

  #meta() {
    return this.ctx.storage.sql.exec('SELECT * FROM meta').one();
  }

  #opensWith(digest) {
    return this.#hasTables() && crypto.subtle.timingSafeEqual(this.#meta().secret_digest, digest);
  }

  /** Checked on every visit too: a long overdue alarm can be dropped by the platform. */
  #isOutdated() {
    const { version, updated_at: updatedAt } = this.#meta();
    return version !== COPY_VERSION || Date.now() >= updatedAt + this.#lifetimeMs();
  }

  async #expire() {
    await this.ctx.storage.deleteAll();
    return refused('no-copy');
  }

  #scheduleRemoval(changedAt) {
    return this.ctx.storage.setAlarm(changedAt + this.#lifetimeMs());
  }

  #lifetimeMs() {
    return Number(this.env.COPY_LIFETIME_SECONDS) * 1000;
  }
}
