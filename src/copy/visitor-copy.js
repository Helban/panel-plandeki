import { DurableObject } from 'cloudflare:workers';
import { customerView, panelView } from '../domain/panel-view.js';
import { sampleRecords } from '../domain/sample-data.js';
import { addLine, correctLine, matchLine, readEnquiry, removeLine } from './enquiry-changes.js';
import { addEnquiry, hasAllOwnEnquiries } from './new-enquiries.js';
import { moveOrder, setOrderDay } from './order-changes.js';
import { answerQuote, numberBehindLink, prepareQuote, sendQuote, withdrawQuote } from './quote-changes.js';
import { insertAll, loadPanelRecords } from './records.js';
import { Refusal } from './refusal.js';
import { COPY_VERSION, TABLES } from './schema.js';

// With 50 copies a day one address then stays below the 100 000 rows the free plan lets the whole account write.
const MAX_EVENTS = 350;
const ALARM_RETRY_MS = 60 * 60 * 1000;

const digestOf = (secret) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));

// Outcomes are plain objects because an Error subclass does not survive the call back to the Worker.
const refused = (reason) => ({ ok: false, reason });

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
    sql.exec('INSERT INTO meta VALUES (?, ?, ?, ?, 0)', COPY_VERSION, digest, now, now);
    insertAll(sql, sampleRecords(now));
    await this.#scheduleRemoval(now);
  }

  async read(secret) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();
    return this.#panel();
  }

  readEnquiry(secret, enquiryId) {
    return this.#change(secret, (sql) => readEnquiry(sql, enquiryId));
  }

  addEnquiry(secret, submission) {
    return this.#change(secret, (sql) => addEnquiry(sql, submission));
  }

  /** Takes one of the live readings a copy may have. Starting over gives a new copy, but not a new day. */
  async reserveReading(secret, limit) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();
    const { sql } = this.ctx.storage;
    if (hasAllOwnEnquiries(sql)) return refused('tooManyEnquiries');
    const isReserved = this.#meta().live_readings < limit;
    if (isReserved) sql.exec('UPDATE meta SET live_readings = live_readings + 1');
    return { ok: true, isReserved };
  }

  /** For a reading that was not made after all, because the day had none left. */
  async returnReading(secret) {
    const digest = await digestOf(secret);
    if (this.#opensWith(digest)) this.ctx.storage.sql.exec('UPDATE meta SET live_readings = live_readings - 1');
  }

  addLine(secret, enquiryId) {
    return this.#change(secret, (sql) => addLine(sql, enquiryId));
  }

  removeLine(secret, lineId) {
    return this.#change(secret, (sql) => removeLine(sql, lineId));
  }

  matchLine(secret, lineId, code) {
    return this.#change(secret, (sql) => matchLine(sql, lineId, code));
  }

  correctLine(secret, lineId, correction) {
    return this.#change(secret, (sql) => correctLine(sql, lineId, correction));
  }

  prepareQuote(secret, enquiryId) {
    return this.#change(secret, (sql) => prepareQuote(sql, enquiryId));
  }

  sendQuote(secret, number, linkSecret) {
    return this.#change(secret, (sql) => sendQuote(sql, number, linkSecret));
  }

  withdrawQuote(secret, number) {
    return this.#change(secret, (sql) => withdrawQuote(sql, number));
  }

  moveOrder(secret, number, stage) {
    return this.#change(secret, (sql) => moveOrder(sql, number, stage));
  }

  setOrderDay(secret, number, day) {
    return this.#change(secret, (sql) => setOrderDay(sql, number, day));
  }

  /** What the customer's link opens: one quote, and nothing else of the panel. */
  async readQuoteByLink(linkSecret) {
    const number = await this.#openLink(linkSecret);
    return number === null ? refused('deadLink') : this.#customerQuote(number);
  }

  async answerQuoteByLink(linkSecret, answer) {
    const number = await this.#openLink(linkSecret);
    if (number === null) return refused('deadLink');
    const refusal = await this.#apply((sql) => answerQuote(sql, number, answer));
    return refusal ?? this.#customerQuote(number);
  }

  /** True when the secret opens the whole panel, not only one quote. */
  async isOwner(secret) {
    const digest = await digestOf(secret);
    return this.#opensWith(digest) && !this.#isOutdated();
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

  async #change(secret, change) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();
    if (this.#isWornOut()) return refused('tooManyChanges');
    return await this.#apply(change) ?? this.#panel();
  }

  /**
   * `change` runs synchronously and throws a Refusal when nothing may change. When it returns false,
   * everything was already as asked, and that does not make the copy live longer. Returns the refusal, if any.
   */
  async #apply(change) {
    const { sql } = this.ctx.storage;
    try {
      if (this.ctx.storage.transactionSync(() => change(sql)) === false) return null;
    } catch (error) {
      if (error instanceof Refusal) return refused(error.message);
      throw error;
    }

    const now = Date.now();
    sql.exec('UPDATE meta SET updated_at = ?', now);
    await this.#scheduleRemoval(now);
    return null;
  }

  async #openLink(linkSecret) {
    if (!this.#hasTables()) return null;
    if (this.#isOutdated()) {
      await this.#expire();
      return null;
    }
    return numberBehindLink(this.ctx.storage.sql, linkSecret);
  }

  #customerQuote(number) {
    return { ok: true, quote: customerView(loadPanelRecords(this.ctx.storage.sql), number) };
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

  /** Every change leaves an event. Nobody trying the demo out makes this many, a script writing without end would. */
  #isWornOut() {
    return this.ctx.storage.sql.exec('SELECT MAX(id) AS last FROM events').one().last >= MAX_EVENTS;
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
