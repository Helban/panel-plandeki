import { DurableObject } from 'cloudflare:workers';
import { customerView, panelView } from '../domain/panel-view.js';
import { may } from '../domain/roles.js';
import { sampleRecords } from '../domain/sample-data.js';
import { editionIn } from '../editions/index.js';
import { markSeen } from './bell-changes.js';
import { addLine, correctLine, matchLine, readEnquiry, removeLine } from './enquiry-changes.js';
import { addEnquiry, hasAllOwnEnquiries } from './new-enquiries.js';
import { moveOrder, setOrderDay } from './order-changes.js';
import { answerQuote, approveQuote, numberBehindLink, prepareQuote, sendQuote, withdrawQuote } from './quote-changes.js';
import { countingRows, insertAll, loadPanelRecords } from './records.js';
import { Refusal } from './refusal.js';
import { switchRole } from './role.js';
import { COPY_VERSION, TABLES } from './schema.js';

// Far more than anybody trying the demo out needs. All the copies one address may make in a day stay together below the
// rows a day the free plan of the platform gives to the whole account.
const MAX_ROWS_WRITTEN = 1000;
const FIRST_ROLE = 'office';
const ALARM_RETRY_MS = 60 * 60 * 1000;

const digestOf = (secret) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));

// Outcomes are plain objects because an Error subclass does not survive the call back to the Worker.
const refused = (reason) => ({ ok: false, reason });

/**
 * One visitor's private panel. Only create() may write to an object that has no tables yet: an old
 * cookie or a made-up id must not bring an empty object to life.
 */
export class VisitorCopy extends DurableObject {
  /** `language` stays with the copy, so that a customer's link opens the quote in the language it was made in. */
  async create(secret, language) {
    const digest = await digestOf(secret);
    if (this.#hasTables()) throw new Error('This copy already exists');

    const now = Date.now();
    const { sql, rowsWritten } = countingRows(this.ctx.storage.sql);
    for (const table of TABLES) sql.exec(table);
    sql.exec('INSERT INTO meta VALUES (?, ?, ?, ?, 0, ?, 0, ?)', COPY_VERSION, digest, now, now, FIRST_ROLE, language);
    insertAll(sql, sampleRecords(now, editionIn(language)));
    await this.#remember(now, rowsWritten());
  }

  async read(secret) {
    return await this.#refusal({ secret }, 'look') ?? this.#panel();
  }

  readEnquiry(visitor, enquiryId) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => readEnquiry(sql, enquiryId, this.#edition()));
  }

  addEnquiry(visitor, submission) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => addEnquiry(sql, submission, this.#edition()));
  }

  /**
   * For an enquiry whose reading has been paid for. The role and the room in the copy were looked at when the place was taken:
   * what has changed since then must not waste it.
   */
  async addPaidEnquiry(secret, submission) {
    return await this.#refusal({ secret }, 'look') ?? await this.#apply((sql) => addEnquiry(sql, submission, this.#edition())) ?? this.#panel();
  }

  /** Takes one of the live readings a copy may have. Starting over gives a new copy, but not a new day. */
  async reserveReading(visitor, limit) {
    const refusal = await this.#refusal(visitor, 'workOnEnquiries');
    if (refusal) return refusal;
    const { sql } = this.ctx.storage;
    if (this.#isWornOut()) return refused('tooManyChanges');
    if (hasAllOwnEnquiries(sql, this.#edition())) return refused('tooManyEnquiries');
    const isReserved = this.#meta().live_readings < limit;
    if (isReserved) sql.exec('UPDATE meta SET live_readings = live_readings + 1, rows_written = rows_written + 1');
    return { ok: true, isReserved };
  }

  /** For a reading the visitor did not get: the day had none left, or the model did not answer. */
  async returnReading(secret) {
    const digest = await digestOf(secret);
    if (this.#opensWith(digest)) this.ctx.storage.sql.exec('UPDATE meta SET live_readings = live_readings - 1, rows_written = rows_written + 1');
  }

  addLine(visitor, enquiryId) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => addLine(sql, enquiryId, this.#edition()));
  }

  removeLine(visitor, lineId) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => removeLine(sql, lineId));
  }

  matchLine(visitor, lineId, code) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => matchLine(sql, lineId, code));
  }

  correctLine(visitor, lineId, correction) {
    return this.#change(visitor, 'workOnEnquiries', (sql) => correctLine(sql, lineId, correction));
  }

  prepareQuote(visitor, enquiryId) {
    return this.#change(visitor, 'workOnQuotes', (sql) => prepareQuote(sql, enquiryId, this.#edition()));
  }

  approveQuote(visitor, number) {
    return this.#change(visitor, 'approveQuotes', (sql) => approveQuote(sql, number));
  }

  sendQuote(visitor, number, linkSecret) {
    return this.#change(visitor, 'workOnQuotes', (sql) => sendQuote(sql, number, linkSecret));
  }

  withdrawQuote(visitor, number) {
    return this.#change(visitor, 'workOnQuotes', (sql) => withdrawQuote(sql, number));
  }

  moveOrder(visitor, number, stage) {
    return this.#change(visitor, 'moveOrders', (sql) => moveOrder(sql, number, stage));
  }

  setOrderDay(visitor, number, day) {
    return this.#change(visitor, 'planOrders', (sql) => setOrderDay(sql, number, day));
  }

  switchRole(visitor, role) {
    return this.#change(visitor, 'switchRole', (sql) => switchRole(sql, role));
  }

  /** Works in a worn out copy too: looking at the news must not end in a refusal. */
  async markSeen(visitor, upTo) {
    return await this.#refusal(visitor, 'look') ?? await this.#apply((sql) => markSeen(sql, upTo)) ?? this.#panel();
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

  /**
   * Why this visitor may not do this now, or null when they may. The page hides what a role cannot do, but
   * this decides. A tab still showing the role from before a switch must not act with the rights of the new one.
   */
  async #refusal({ secret, shownRole }, action) {
    const digest = await digestOf(secret);
    if (!this.#opensWith(digest)) return refused('no-copy');
    if (this.#isOutdated()) return this.#expire();
    const { role } = this.#meta();
    if (shownRole && shownRole !== role && action !== 'switchRole') return refused('roleChanged');
    return may(role, action) ? null : refused('notYourRole');
  }

  async #change(visitor, action, change) {
    const refusal = await this.#refusal(visitor, action);
    if (refusal) return refusal;
    if (this.#isWornOut()) return refused('tooManyChanges');
    return await this.#apply(change) ?? this.#panel();
  }

  /**
   * `change` runs synchronously and throws a Refusal when nothing may change. When it returns false,
   * everything was already as asked, and that does not make the copy live longer. Returns the refusal, if any.
   */
  async #apply(change) {
    const { sql, rowsWritten } = countingRows(this.ctx.storage.sql);
    try {
      if (this.ctx.storage.transactionSync(() => change(sql)) === false) return null;
    } catch (error) {
      if (error instanceof Refusal) return refused(error.message);
      throw error;
    }

    await this.#remember(Date.now(), rowsWritten());
    return null;
  }

  /** Adds what the change itself has written, one row for this note and one for the alarm. */
  async #remember(now, rowsWritten) {
    this.ctx.storage.sql.exec('UPDATE meta SET updated_at = ?, rows_written = rows_written + ?', now, rowsWritten + 2);
    await this.#scheduleRemoval(now);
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
    return { ok: true, quote: customerView(loadPanelRecords(this.ctx.storage.sql), number), language: this.#meta().language };
  }

  #panel() {
    const { role, created_at: startedAt } = this.#meta();
    return { ok: true, panel: panelView(loadPanelRecords(this.ctx.storage.sql), { role, now: Date.now(), startedAt, edition: this.#edition() }) };
  }

  #hasTables() {
    const query = "SELECT COUNT(*) AS found FROM sqlite_master WHERE type = 'table' AND name = 'meta'";
    return this.ctx.storage.sql.exec(query).one().found === 1;
  }

  #meta() {
    return this.ctx.storage.sql.exec('SELECT * FROM meta').one();
  }

  #edition() {
    return editionIn(this.#meta().language);
  }

  #opensWith(digest) {
    return this.#hasTables() && crypto.subtle.timingSafeEqual(this.#meta().secret_digest, digest);
  }

  /** Checked on every visit too: a long overdue alarm can be dropped by the platform. */
  #isOutdated() {
    const { version, updated_at: updatedAt } = this.#meta();
    return version !== COPY_VERSION || Date.now() >= updatedAt + this.#lifetimeMs();
  }

  /** Nobody trying the demo out writes this much, a script writing without end would. */
  #isWornOut() {
    return this.#meta().rows_written >= MAX_ROWS_WRITTEN;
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
